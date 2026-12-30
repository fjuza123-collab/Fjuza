<?php
/* /postavke: prvi put traži šifru za postavljanje (njen hash je u _sifra.php), poslije samo trenutnu lozinku. */
require __DIR__ . '/_jezgro.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
$h = function ($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); };
$lokalno = preg_match('/^(localhost|127\.0\.0\.1)(:\d+)?$/', $_SERVER['HTTP_HOST'] ?? '');
$https = $lokalno || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
$fali = []; foreach (['pdo_sqlite', 'curl', 'json'] as $x) if (!extension_loaded($x)) $fali[] = $x;
$greska = ''; $uspjeh = []; $prvi = true; $ig = '';

try {
  if ($fali) throw new Greska(503, 'Na hostingu treba uključiti PHP dodatke: ' . implode(', ', $fali) . '. Javi to Leftoru.');
  $lozinka = uzmi('lozinka'); $reset = is_file(PODACI . '/reset.txt'); $prvi = !$lozinka || $reset;
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!$https) throw new Greska(403, 'Otvori ovu stranicu preko https://');
    samoNas();
    $p = function ($k) { return is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : ''; };
    if (broj('s' . ko(), sad() - 900000) >= 8) throw new Greska(429, 'Previše pokušaja. Sačekaj 15 minuta.');
    $sifra = is_file(__DIR__ . '/_sifra.php') ? (string) (require __DIR__ . '/_sifra.php') : '';
    $moze = $prvi ? $sifra !== '' && hash_equals($sifra, hash('sha256', strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $p('ulaz')))))
                  : password_verify(is_string($_POST['ulaz'] ?? null) ? $_POST['ulaz'] : '', $lozinka);
    if (!$moze) { zapisi('s' . ko()); throw new Greska(401, $prvi ? 'Šifra za postavljanje nije tačna.' : 'Trenutna lozinka nije tačna.'); }
    $nova = is_string($_POST['nova'] ?? null) ? $_POST['nova'] : ''; $token = preg_replace('/\s+/', '', $p('token'));
    if ($prvi && $nova === '') throw new Greska(400, 'Upiši novu lozinku za /admin.');
    if ($nova !== '' && (duzina($nova) < 10 || strlen($nova) > 72)) throw new Greska(400, 'Lozinka mora imati najmanje 10 znakova (najviše 72).');
    if ($nova !== '' && $nova !== ($_POST['nova2'] ?? '')) throw new Greska(400, 'Lozinke se ne poklapaju.');
    if ($nova === '' && $token === '') throw new Greska(400, 'Nisi upisao ništa novo.');
    if ($nova !== '') {
      stavi('lozinka', password_hash($nova, PASSWORD_DEFAULT)); q('DELETE FROM sesije');
      if ($reset) @unlink(PODACI . '/reset.txt');
      $uspjeh[] = 'Lozinka za /admin je sačuvana.'; $prvi = false;
    }
    if ($token !== '') {
      try {
        $ja = api('/me', ['fields' => 'username', 'access_token' => $token]);
      } catch (Exception $e) { error_log('BASALT: ' . $e->getMessage()); throw new Greska(400, 'Instagram ne prihvata taj token. Napravi novi i zalijepi ga cijelog.'); }
      stavi('token', $token); stavi('token_kad', sad()); stavi('preskoci', '[]');
      @set_time_limit(90);
      try { zakljucano(function () { return osvjezi(40); }); } catch (Exception $e) { error_log('BASALT: ' . $e->getMessage()); }
      $uspjeh[] = 'Instagram je povezan: @' . ($ja['username'] ?? '') . '.';
    }
  }
  $f = feed(); $ig = uzmi('token') || $f ? ($f ? '@' . $f['username'] . ', objava: ' . count($f['posts']) . (uzmi('token') ? '' : ' (preko Cloudflare sajta)') : 'token je upisan, objave još nisu stigle') : 'nije povezan';
} catch (Greska $e) { http_response_code($e->status); $greska = $e->getMessage(); }
catch (Throwable $e) { http_response_code(500); error_log('BASALT: ' . $e->getMessage()); $greska = $e instanceof RuntimeException && !($e instanceof PDOException) ? $e->getMessage() . '.' : 'Greška na serveru.'; }
?><!DOCTYPE html>
<html lang="bs"><head><meta charset="utf-8"><title>Postavke | BASALT Media</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
@font-face{font-family:Naslov;src:url(/fonts/special-gothic-expanded-one-latin-400-normal.woff2) format("woff2")}
@font-face{font-family:Naslov;src:url(/fonts/special-gothic-expanded-one-latin-ext-400-normal.woff2) format("woff2");unicode-range:U+0100-02BA}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 18px;background:#fff;color:#17171A;font:17px/1.5 Arial,sans-serif}
main{width:min(440px,100%)}h1{font:400 32px/1.15 Naslov,Arial,sans-serif;margin:0 0 8px}form{display:grid;gap:18px;margin-top:22px}label{display:grid;gap:6px}small{color:#5c5a58;font-size:15px}
input{width:100%;min-height:50px;padding:11px 14px;border:1.5px solid #8b8782;border-radius:12px;font:inherit}button{min-height:52px;border:0;border-radius:99px;background:#17171A;color:#fff;font:400 16px Naslov,Arial,sans-serif;cursor:pointer}
:focus-visible{outline:3px solid #C8401A;outline-offset:3px}.p{padding:14px 16px;border-radius:12px;margin:18px 0 0}.ok{background:#E4F3E6}.ne{background:#FBE5DE}a{color:inherit}
</style></head><body><main>
<h1>Postavke</h1>
<p style="margin:0">Instagram: <strong><?= $h($ig ?: 'nepoznato') ?></strong></p>
<?php if ($greska): ?><p class="p ne" role="alert"><?= $h($greska) ?></p><?php endif ?>
<?php foreach ($uspjeh as $u): ?><p class="p ok" role="status"><?= $h($u) ?></p><?php endforeach ?>
<?php if ($uspjeh && !$greska): ?><p><a href="/">Otvori sajt</a> ili <a href="/admin">otvori panel</a></p><?php endif ?>
<?php if (!$fali): ?><form method="post" action="/postavke" autocomplete="off">
<label><?= $prvi ? 'Šifra za postavljanje' : 'Trenutna lozinka' ?><input name="ulaz" required <?= $prvi ? 'type="text" autocapitalize="characters" autocomplete="off" spellcheck="false"' : 'type="password" autocomplete="current-password"' ?>></label>
<label>Nova lozinka za /admin<input type="password" name="nova" minlength="10" maxlength="72" autocomplete="new-password" <?= $prvi ? 'required' : '' ?>><small><?= $prvi ? 'Najmanje 10 znakova.' : 'Ostavi prazno ako je ne mijenjaš.' ?></small></label>
<label>Ponovi novu lozinku<input type="password" name="nova2" maxlength="72" autocomplete="new-password" <?= $prvi ? 'required' : '' ?>></label>
<label>Instagram token<input type="password" name="token" autocomplete="off"><small>Može i kasnije. Ostavi prazno ako ga ne mijenjaš.</small></label>
<button>Sačuvaj</button></form><?php endif ?>
</main></body></html>
