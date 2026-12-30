<?php
/* BASALT Media za običan hosting (cPanel, PHP 7.2+). Isto što i src/worker.js i src/ured.js, samo bez Cloudflarea.
   Baza, token i lozinka (hash) stoje u folderu basalt-podaci PORED public_html, pa se ne mogu otvoriti s interneta. */
error_reporting(E_ALL); ini_set('display_errors', '0'); ini_set('log_errors', '1');

define('KORIJEN', __DIR__);
define('PODACI', getenv('BASALT_PODACI') ?: dirname(__DIR__) . '/basalt-podaci');
define('IG_API', getenv('BASALT_IG_API') ?: 'https://graph.instagram.com');
/* Dok ovdje nema tokena, objave dolaze s naše Cloudflare verzije sajta, koja je već povezana s Instagramom. */
define('REZERVA', getenv('BASALT_REZERVA') !== false ? getenv('BASALT_REZERVA') : 'https://basalt-media.basaltmedia.workers.dev');
const DAN = 86400000, SESIJA = 30 * DAN, SVJEZE = 900000, USTAJALO = 43200000, OBNOVI_TOKEN = 7 * DAN, NAJVECI_FAJL = 104857600;
const POLJA = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}';
const EKST = ['image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/png' => 'png', 'video/mp4' => 'mp4'];

class Greska extends Exception { public $status; function __construct($status, $poruka) { parent::__construct($poruka); $this->status = $status; } }

function sad() { return (int) floor(microtime(true) * 1000); }
function odgovor($data, $status = 200, $cache = 'no-store') {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: ' . $cache); header('X-Content-Type-Options: nosniff');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

/* ---------- baza ---------- */
function baza() {
  static $db = null;
  if ($db) return $db;
  if (!extension_loaded('pdo_sqlite')) throw new RuntimeException('Na hostingu nije uključen PHP dodatak pdo_sqlite');
  if (!is_dir(PODACI) && !@mkdir(PODACI, 0700, true) && !is_dir(PODACI)) throw new RuntimeException('Ne mogu napraviti folder basalt-podaci');
  $f = PODACI . '/ured.sqlite'; $nova = !file_exists($f);
  $db = new PDO('sqlite:' . $f, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_TIMEOUT => 10]);
  if ($nova) @chmod($f, 0600);
  foreach ([
    'CREATE TABLE IF NOT EXISTS postavke (k TEXT PRIMARY KEY, v TEXT)',
    'CREATE TABLE IF NOT EXISTS poruke (id INTEGER PRIMARY KEY AUTOINCREMENT, kad INTEGER NOT NULL, vrsta TEXT, datum TEXT, ime TEXT, kontakt TEXT, poruka TEXT, procitano INTEGER DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS termini (id INTEGER PRIMARY KEY AUTOINCREMENT, datum TEXT NOT NULL, od TEXT, "do" TEXT, naslov TEXT, vrsta TEXT, biljeska TEXT)',
    'CREATE INDEX IF NOT EXISTS po_datumu ON termini (datum)',
    'CREATE TABLE IF NOT EXISTS sesije (id TEXT PRIMARY KEY, istice INTEGER)',
    'CREATE TABLE IF NOT EXISTS pokusaji (k TEXT, kad INTEGER)',
  ] as $q) $db->exec($q);
  return $db;
}
function q($sql, ...$a) {
  $s = baza()->prepare($sql);
  foreach ($a as $i => $v) $s->bindValue($i + 1, $v, is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR);
  $s->execute();
  $r = $s->columnCount() ? $s->fetchAll() : [];
  // stariji PHP vraća brojeve kao tekst, a panel očekuje brojeve
  foreach ($r as &$red) foreach (['id', 'kad', 'procitano', 'n'] as $k) if (isset($red[$k]) && ctype_digit((string) $red[$k])) $red[$k] = (int) $red[$k];
  return $r;
}
function uzmi($k) { $r = q('SELECT v FROM postavke WHERE k = ?', $k); return $r ? $r[0]['v'] : null; }
function stavi($k, $v) { q('INSERT OR REPLACE INTO postavke (k, v) VALUES (?, ?)', $k, (string) $v); }

/* ---------- zaštita ---------- */
function ko() { return substr(hash('sha256', 'ip ' . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 24); }
function broj($k, $od) { return q('SELECT count(*) AS n FROM pokusaji WHERE k = ? AND kad > ?', $k, $od)[0]['n']; }
function zapisi($k) { q('DELETE FROM pokusaji WHERE kad < ?', sad() - DAN); q('INSERT INTO pokusaji VALUES (?, ?)', $k, sad()); }
/* promjene primamo samo s našeg sajta */
function samoNas() {
  $o = parse_url($_SERVER['HTTP_ORIGIN'] ?? '');
  $nas = is_array($o) && isset($o['host']) ? strtolower($o['host'] . (isset($o['port']) ? ':' . $o['port'] : '')) : '';
  if ($nas === '' || $nas !== strtolower($_SERVER['HTTP_HOST'] ?? '')) throw new Greska(403, 'Nije dozvoljeno');
}
function duzina($s) { return strlen(preg_replace('/[\x80-\xBF]/', '', $s)); }

/* ---------- Instagram ---------- */
function api($put, $params) {
  $c = curl_init(IG_API . $put . '?' . http_build_query($params));
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 15, CURLOPT_FOLLOWLOCATION => false]);
  $t = curl_exec($c); $status = curl_getinfo($c, CURLINFO_HTTP_CODE); unset($c);
  $d = is_string($t) ? json_decode($t, true) : null;
  // poruka namjerno bez URL-a: u njemu je token
  if ($status !== 200 || !is_array($d) || isset($d['error'])) throw new RuntimeException("Instagram $put: $status " . (is_string($d['error']['message'] ?? null) ? $d['error']['message'] : ''));
  return $d;
}
function token() {
  $t = uzmi('token');
  if (!$t) return null;
  if (sad() - (int) uzmi('token_kad') > OBNOVI_TOKEN) {
    try {
      $d = api('/refresh_access_token', ['grant_type' => 'ig_refresh_token', 'access_token' => $t]);
      if (!empty($d['access_token'])) { $t = $d['access_token']; stavi('token', $t); stavi('token_kad', sad()); }
    } catch (Exception $e) { error_log('BASALT: token nije produžen, pokušavam opet: ' . $e->getMessage()); }
  }
  return $t;
}
function feed() { $f = uzmi('feed'); return $f ? json_decode($f, true) : null; }

function izRezerve() {
  if (!REZERVA) throw new RuntimeException('Token nije postavljen');
  $c = curl_init(REZERVA . '/api/instagram');
  curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 15, CURLOPT_FOLLOWLOCATION => false]);
  $d = json_decode((string) curl_exec($c), true); $status = curl_getinfo($c, CURLINFO_HTTP_CODE); unset($c);
  if ($status !== 200 || empty($d['posts']) || !is_array($d['posts'])) throw new RuntimeException("Rezerva: $status");
  $m = function ($x) {
    $v = ($x['type'] ?? '') === 'VIDEO'; $u = function ($p) { return is_string($p) && preg_match('~^/api/media/\d+(/thumb)?$~D', $p) ? REZERVA . $p : null; };
    return ['id' => (string) ($x['id'] ?? ''), 'media_type' => $x['type'] ?? '', 'media_url' => $u($x['src'] ?? null), 'thumbnail_url' => $v ? $u($x['thumb'] ?? null) : null];
  };
  return ['kad' => sad(), 'username' => (string) ($d['username'] ?? ''), 'posts' => array_map(function ($p) use ($m) {
    return $m($p) + ['caption' => $p['caption'] ?? '', 'permalink' => $p['permalink'] ?? '', 'timestamp' => $p['time'] ?? '', 'children' => ['data' => array_map($m, $p['children'] ?? [])]];
  }, $d['posts'])];
}

/* Povuče objave. Nove sličice skine prije nego što objave postanu vidljive, pa ih posjetilac ne čeka. */
function osvjezi($rok = 25) {
  stavi('zadnji_pokusaj', sad());
  $t = token();
  if ($t) {
    $ja = api('/me', ['fields' => 'username', 'access_token' => $t]);
    $lista = api('/me/media', ['fields' => POLJA, 'limit' => '50', 'access_token' => $t]);
    $f = ['kad' => sad(), 'username' => $ja['username'] ?? '', 'posts' => $lista['data'] ?? []];
  } else $f = izRezerve();
  skini($f, false, $rok);
  stavi('feed', json_encode($f));
  return $f;
}
/* Jedan posao u isto vrijeme, da se posjetioci ne gomilaju na Instagramu. */
function zakljucano($posao) {
  baza(); $l = fopen(PODACI . '/posao.lock', 'c');
  if (!$l || !flock($l, LOCK_EX | LOCK_NB)) return null;
  try { return $posao(); } finally { flock($l, LOCK_UN); fclose($l); }
}

/* ---------- slike i video ---------- */
function svi($f) {
  $m = [];
  foreach ($f['posts'] as $p) { $m[] = $p; foreach ($p['children']['data'] ?? [] as $c) $m[] = $c; }
  return $m;
}
function dozvoljen($url) {
  $h = parse_url($url, PHP_URL_HOST); $s = parse_url($url, PHP_URL_SCHEME);
  return ($s === 'https' && preg_match('/\.(cdninstagram\.com|fbcdn\.net)$/', (string) $h)) || $h === parse_url(IG_API, PHP_URL_HOST) || (REZERVA && $h === parse_url(REZERVA, PHP_URL_HOST));
}
function fajl($id, $thumb) {
  if (!ctype_digit((string) $id)) return null;
  foreach (EKST as $e) { $p = "/media/ig/$id" . ($thumb ? '-t' : '') . ".$e"; if (is_file(KORIJEN . $p)) return $p; }
  return null;
}
/* Skine jedan fajl u media/ig. Od tada ga hosting šalje sam, kao običnu sliku. */
function preuzmi($id, $thumb, $url, $vrijeme = 60) {
  if (!ctype_digit((string) $id) || !dozvoljen($url)) return null;
  $dir = KORIJEN . '/media/ig';
  if (!is_dir($dir) && !@mkdir($dir, 0755, true) && !is_dir($dir)) return null;
  $tmp = tempnam(PODACI, 'dl'); $h = fopen($tmp, 'wb');
  $c = curl_init($url);
  curl_setopt_array($c, [CURLOPT_FILE => $h, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => max(1, $vrijeme), CURLOPT_FOLLOWLOCATION => false, CURLOPT_NOPROGRESS => false,
    CURLOPT_PROGRESSFUNCTION => function ($c, $ukupno, $sada) { return $ukupno > NAJVECI_FAJL || $sada > NAJVECI_FAJL ? 1 : 0; }]);
  $ok = curl_exec($c); $status = curl_getinfo($c, CURLINFO_HTTP_CODE); $tip = strtolower(trim(explode(';', (string) curl_getinfo($c, CURLINFO_CONTENT_TYPE))[0]));
  unset($c); fclose($h);
  if (!$ok || $status !== 200 || !isset(EKST[$tip]) || !filesize($tmp)) { @unlink($tmp); return null; }
  $p = "/media/ig/$id" . ($thumb ? '-t' : '') . '.' . EKST[$tip];
  chmod($tmp, 0644);
  if (!@rename($tmp, KORIJEN . $p)) { @unlink($tmp); return null; }
  return $p;
}
/* Fotografije s Instagrama znaju imati i 4096 px: za pločice pravimo manju (-m), a u otvorenoj objavi ostaje original. */
function manja($id) { return ctype_digit((string) $id) && is_file(KORIJEN . "/media/ig/$id-m.jpg") ? "/media/ig/$id-m.jpg" : null; }
function smanji($id, $p) {
  if (!function_exists('imagecreatefromstring') || manja($id) || !($v = @getimagesize(KORIJEN . $p)) || $v[0] <= 900) return;
  $ima = trim((string) ini_get('memory_limit')); @ini_set('memory_limit', '384M');
  $l = trim((string) ini_get('memory_limit')); $b = (int) $l * (stripos($l, 'g') ? 1073741824 : (stripos($l, 'm') ? 1048576 : (stripos($l, 'k') ? 1024 : 1)));
  if ($b <= 0 || $v[0] * $v[1] * 5 + 20971520 < $b - memory_get_usage()) {
    $s = @imagecreatefromstring(file_get_contents(KORIJEN . $p));
    if ($s && ($n = imagescale($s, 720, -1, IMG_BICUBIC))) {
      $tmp = tempnam(PODACI, 'dl');
      if (imagejpeg($n, $tmp, 80)) { chmod($tmp, 0644); if (!@rename($tmp, KORIJEN . "/media/ig/$id-m.jpg")) @unlink($tmp); } else @unlink($tmp);
    }
    unset($s, $n);
  }
  @ini_set('memory_limit', $ima);
}
/* $video: i video fajlovi, a ne samo slike. Vraća true ako je sve skinuto. */
function skini($f, $video, $rok) {
  $kraj = time() + $rok; $preskoci = json_decode(uzmi('preskoci') ?: '[]', true); $sve = true;
  foreach (svi($f) as $m) {
    $jeVideo = ($m['media_type'] ?? '') === 'VIDEO';
    foreach ([[true, $jeVideo ? ($m['thumbnail_url'] ?? null) : null], [false, !$jeVideo || $video ? ($m['media_url'] ?? null) : null]] as $x) {
      list($thumb, $url) = $x;
      if (!$url) continue;
      $k = $m['id'] . ($thumb ? '-t' : '');
      if ($ima = fajl($m['id'], $thumb)) { if (!$jeVideo) smanji($m['id'], $ima); continue; }
      if (($preskoci[$k] ?? 0) >= 3) continue;
      if (time() >= $kraj) { $sve = false; break 2; }
      if ($p = preuzmi($m['id'], $thumb, $url, $kraj - time() + 5)) { if (!$jeVideo) smanji($m['id'], $p); }
      else { $preskoci[$k] = ($preskoci[$k] ?? 0) + 1; stavi('preskoci', json_encode($preskoci)); }
    }
  }
  return $sve;
}
/* Obriše fajlove objava kojih više nema među zadnjih 50. */
function pocisti($f) {
  $ima = array_flip(array_map('strval', array_column(svi($f), 'id')));
  if (!$ima) return;
  foreach (glob(KORIJEN . '/media/ig/*') ?: [] as $p) if (preg_match('~/(\d+)(-t|-m)?\.(jpg|webp|png|mp4)$~', $p, $m) && !isset($ima[$m[1]])) @unlink($p);
  foreach (glob(PODACI . '/dl*') ?: [] as $p) if (filemtime($p) < time() - 3600) @unlink($p);
}

/* Meta može izostaviti media_url (zaštićena muzika i slično): tada ostaju sličica i link. */
function medij($m) {
  $v = ($m['media_type'] ?? '') === 'VIDEO'; $id = $m['id'];
  $a = function ($thumb) use ($id) { return fajl($id, $thumb) ?: "/api/media/$id" . ($thumb ? '/thumb' : ''); };
  $src = !empty($m['media_url']) ? $a(false) : null;
  return ['id' => $id, 'type' => $m['media_type'] ?? '', 'src' => $src, 'thumb' => $v ? (!empty($m['thumbnail_url']) ? $a(true) : null) : ($src ? (manja($id) ?: $src) : null)];
}
function javno($f) {
  $posts = [];
  foreach ($f['posts'] as $p) {
    $djeca = array_values(array_filter(array_map('medij', $p['children']['data'] ?? []), function ($c) { return $c['src'] || $c['thumb']; }));
    $m = medij($p); $m['thumb'] = $m['thumb'] ?: ($djeca[0]['thumb'] ?? null);
    if ($m['thumb']) $posts[] = $m + ['caption' => $p['caption'] ?? '', 'permalink' => $p['permalink'] ?? '', 'time' => $p['timestamp'] ?? '', 'children' => $djeca];
  }
  return ['username' => $f['username'], 'posts' => $posts];
}

/* Pusti posjetioca, pa nastavi raditi. Vraća false ako hosting to ne može. */
function pustiPosjetioca() {
  if (function_exists('fastcgi_finish_request')) return fastcgi_finish_request();
  if (function_exists('litespeed_finish_request')) return litespeed_finish_request();
  return false;
}
