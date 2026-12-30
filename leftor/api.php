<?php
/* Adrese /api/*: Instagram objave, poruke s obrasca i panel /admin. */
require __DIR__ . '/_jezgro.php';
const VRSTE = ['snimanje', 'event', 'sastanak', 'montaza', 'licno'];

function tekst($v, $max, $ime, $obavezno = true) {
  $s = is_string($v) ? trim($v) : '';
  if ($obavezno && $s === '') throw new Greska(400, "Nedostaje: $ime");
  if (duzina($s) > $max) throw new Greska(400, "Predugo: $ime");
  return $s;
}
function datum($v, $obavezno) {
  if (!$v && !$obavezno) return '';
  if (!is_string($v) || !preg_match('/^(\d{4})-(\d\d)-(\d\d)$/D', $v, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) throw new Greska(400, 'Datum nije ispravan');
  return $v;
}
function sat($v) { if (!$v) return ''; if (!is_string($v) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/D', $v)) throw new Greska(400, 'Vrijeme nije ispravno'); return $v; }
function tijelo() {
  $t = file_get_contents('php://input', false, null, 0, 24001);
  if (strlen($t) > 24000) throw new Greska(413, 'Predugo');
  $d = json_decode($t, true);
  if (!is_array($d)) throw new Greska(400, 'Neispravan zahtjev');
  return $d;
}
function termin($d) {
  $t = [datum($d['datum'] ?? '', true), sat($d['od'] ?? ''), sat($d['do'] ?? ''), tekst($d['naslov'] ?? '', 120, 'naslov'),
    in_array($d['vrsta'] ?? '', VRSTE, true) ? $d['vrsta'] : VRSTE[0], tekst($d['biljeska'] ?? '', 3000, 'bilješka', false)];
  if ($t[2] && (!$t[1] || $t[2] <= $t[1])) throw new Greska(400, 'Kraj mora biti poslije početka');
  return $t;
}
function kolacic($v, $s) {
  $lokalno = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $_SERVER['HTTP_HOST'] ?? '');
  header("Set-Cookie: ured=$v; Path=/api/ured; HttpOnly; " . ($lokalno ? '' : 'Secure; ') . "SameSite=Strict; Max-Age=$s");
}
// promjena lozinke odjavi sve uređaje
function sesija($s) { return hash('sha256', $s . ' ' . uzmi('lozinka')); }

function instagram() {
  if (!uzmi('token') && !REZERVA) return odgovor(['username' => '', 'posts' => []], 200, 'public, max-age=60');
  $f = feed(); $starost = $f ? sad() - $f['kad'] : PHP_INT_MAX;
  $smije = sad() - (int) uzmi('zadnji_pokusaj') > 60000;
  $kasnije = function_exists('fastcgi_finish_request') || function_exists('litespeed_finish_request');
  // čeka se samo kad objava nema, kad su predugo stajale ili kad hosting ne može raditi poslije odgovora
  if ($smije && ($starost > USTAJALO || ($starost > SVJEZE && !$kasnije))) {
    try { $f = zakljucano(function () { return osvjezi(8); }) ?: $f; } catch (Exception $e) { error_log('BASALT: ' . $e->getMessage()); }
  }
  if (!$f) return odgovor(['error' => 'Instagram trenutno nije dostupan'], 503);
  odgovor(javno($f), 200, 'public, max-age=60');
  if (!$kasnije) return;
  pustiPosjetioca(); @set_time_limit(180);
  try {
    zakljucano(function () use ($f, $smije) {
      if ($smije && sad() - $f['kad'] > SVJEZE) $f = osvjezi();
      if (uzmi('videi_za') !== (string) $f['kad'] && skini($f, true, 90)) { pocisti($f); stavi('videi_za', $f['kad']); }
    });
  } catch (Exception $e) { error_log('BASALT: ' . $e->getMessage()); }
}

/* Služi samo medije iz našeg feeda, pa ovo nije otvoreni proxy. */
function medijPosalji($id, $thumb) {
  if ($p = fajl($id, $thumb)) { header('Cache-Control: no-store'); header("Location: $p", true, 302); return; }
  $url = null;
  foreach (($f = feed()) ? svi($f) : [] as $m) if ((string) $m['id'] === $id) { $url = $m[$thumb ? 'thumbnail_url' : 'media_url'] ?? null; $v = ($m['media_type'] ?? '') === 'VIDEO'; }
  if (!$url || !dozvoljen($url)) return odgovor(['error' => 'nema'], 404);
  if ($thumb || !$v) {
    if (!$p = preuzmi($id, $thumb, $url, 20)) return odgovor(['error' => 'izvor'], 502);
    header('Cache-Control: no-store'); header("Location: $p", true, 302); return;
  }
  // video koji još nije skinut ide direktno kroz nas
  while (ob_get_level()) ob_end_clean();
  @set_time_limit(300); $status = 0; $h = [];
  $c = curl_init($url);
  $opc = [CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 280, CURLOPT_FOLLOWLOCATION => false,
    CURLOPT_HEADERFUNCTION => function ($c, $l) use (&$status, &$h) {
      if (preg_match('~^HTTP/\S+ (\d+)~', $l, $m)) { $status = (int) $m[1]; $h = []; }
      elseif (preg_match('/^(content-type|content-length|content-range):\s*(.+?)\s*$/i', $l, $m)) $h[strtolower($m[1])] = $m[2];
      return strlen($l);
    },
    CURLOPT_WRITEFUNCTION => function ($c, $b) use (&$status, &$h) {
      if ($status !== 200 && $status !== 206) return 0;
      if (!headers_sent()) {
        http_response_code($status); foreach ($h as $k => $v) header("$k: $v");
        header('Accept-Ranges: bytes'); header('Cache-Control: public, max-age=3600'); header('X-Content-Type-Options: nosniff');
      }
      echo $b; flush();
      return connection_aborted() ? 0 : strlen($b);
    }];
  if (preg_match('/^bytes=\d*-\d*$/D', $_SERVER['HTTP_RANGE'] ?? '')) $opc[CURLOPT_RANGE] = substr($_SERVER['HTTP_RANGE'], 6);
  curl_setopt_array($c, $opc); curl_exec($c);
  if (!headers_sent()) odgovor(['error' => 'izvor'], 502);
}

function ruta() {
  $put = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH); $m = $_SERVER['REQUEST_METHOD'];

  if ($put === '/api/poruka') {
    if ($m !== 'POST') throw new Greska(405, 'metoda');
    samoNas(); $d = tijelo();
    if (!empty($d['web'])) return odgovor(['ok' => true]); // skriveno polje: popune ga samo roboti
    $p = [($d['vrsta'] ?? '') === 'termin' ? 'termin' : 'pitanje', datum($d['datum'] ?? '', false), tekst($d['ime'] ?? '', 100, 'ime i prezime'), tekst($d['kontakt'] ?? '', 120, 'telefon ili email'), tekst($d['poruka'] ?? '', 3000, 'poruka')];
    if (broj('p' . ko(), sad() - 3600000) >= 5 || broj('p', sad() - DAN) >= 300) throw new Greska(429, 'Previše poruka. Probaj kasnije ili nas nazovi.');
    zapisi('p' . ko()); zapisi('p');
    q('INSERT INTO poruke (kad, vrsta, datum, ime, kontakt, poruka) VALUES (?, ?, ?, ?, ?, ?)', sad(), ...$p);
    return odgovor(['ok' => true]);
  }

  if (preg_match('~^/api/ured(/|$)~', $put)) {
    if ($m !== 'GET') samoNas();
    $lozinka = uzmi('lozinka');
    if ($put === '/api/ured/prijava' && $m === 'POST') {
      if (!$lozinka) throw new Greska(503, 'Lozinka još nije postavljena. Otvori adresu /postavke.');
      if (broj('l' . ko(), sad() - 900000) >= 8) throw new Greska(429, 'Previše pokušaja. Sačekaj 15 minuta.');
      $u = tijelo()['lozinka'] ?? '';
      if (!is_string($u) || !password_verify($u, $lozinka)) { zapisi('l' . ko()); throw new Greska(401, 'Pogrešna lozinka'); }
      $s = bin2hex(random_bytes(36));
      q('DELETE FROM sesije WHERE istice < ?', sad());
      q('INSERT INTO sesije VALUES (?, ?)', sesija($s), sad() + SESIJA);
      kolacic($s, SESIJA / 1000);
      return odgovor(['ok' => true]);
    }
    $s = $_COOKIE['ured'] ?? '';
    $id = $lozinka && is_string($s) && preg_match('/^[0-9a-f]{72}$/D', $s) ? sesija($s) : null;
    if (!$id || !q('SELECT id FROM sesije WHERE id = ? AND istice > ?', $id, sad())) throw new Greska(401, 'Prijavi se');

    if ($put === '/api/ured/odjava' && $m === 'POST') { q('DELETE FROM sesije WHERE id = ?', $id); kolacic('', 0); return odgovor(['ok' => true]); }
    if ($put === '/api/ured' && $m === 'GET') return odgovor(['poruke' => q('SELECT * FROM poruke ORDER BY id DESC LIMIT 500'), 'termini' => q('SELECT * FROM termini ORDER BY datum, od')]);
    preg_match('~^/api/ured/(poruke|termini)(?:/(\d{1,15}))?$~D', $put, $x);
    $tabela = $x[1] ?? ''; $red = (int) ($x[2] ?? 0);
    if ($red && $m === 'DELETE') { q("DELETE FROM $tabela WHERE id = ?", $red); return odgovor(['ok' => true]); }
    if ($tabela === 'poruke' && $red && $m === 'PUT') { q('UPDATE poruke SET procitano = ? WHERE id = ?', empty(tijelo()['procitano']) ? 0 : 1, $red); return odgovor(['ok' => true]); }
    if ($tabela === 'termini' && (!$red && $m === 'POST' || $red && $m === 'PUT')) {
      $t = termin(tijelo());
      if ($red) q('UPDATE termini SET datum = ?, od = ?, "do" = ?, naslov = ?, vrsta = ?, biljeska = ? WHERE id = ?', ...array_merge($t, [$red]));
      else { q('INSERT INTO termini (datum, od, "do", naslov, vrsta, biljeska) VALUES (?, ?, ?, ?, ?, ?)', ...$t); $red = (int) baza()->lastInsertId(); }
      if ($r = q('SELECT * FROM termini WHERE id = ?', $red)) return odgovor($r[0]);
    }
    throw new Greska(404, 'nema');
  }

  if ($m !== 'GET' && $m !== 'HEAD') throw new Greska(405, 'metoda');
  if ($put === '/api/instagram') return instagram();
  if (preg_match('~^/api/media/(\d+)(/thumb)?$~D', $put, $x)) return medijPosalji($x[1], !empty($x[2]));
  throw new Greska(404, 'nema');
}

try { ruta(); }
catch (Greska $e) { odgovor(['error' => $e->getMessage()], $e->status); }
catch (Throwable $e) { error_log('BASALT: ' . $e->getMessage()); if (!headers_sent()) odgovor(['error' => 'Greška na serveru'], 500); }
