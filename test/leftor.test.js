// Verzija za hosting (PHP). Treba php s pdo_sqlite i curl; bez njega se preskače.
// LEFTOR_URL=http://localhost:PORT (uz IG_PORT i LEFTOR_SIFRA) tjera iste testove na pravom Apacheu.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const vani = process.env.LEFTOR_URL, ima = vani || spawnSync('php', ['-r', 'exit(extension_loaded("pdo_sqlite")&&extension_loaded("curl")?0:1);']).status === 0;
const o = { skip: !ima && 'nema PHP-a' }, IG_PORT = +(process.env.IG_PORT || 18901), PORT = 18902, URLB = vani || `http://127.0.0.1:${PORT}`;
const LOZ = 'duga-lozinka-1'; let dir, php, ig, sifra = process.env.LEFTOR_SIFRA, padni = false, zahtjevi = [];
const CDN = `http://127.0.0.1:${IG_PORT}/cdn/`;
const objave = [
  { id: '1', caption: 'VAG #vagfest', media_type: 'VIDEO', media_url: CDN + 'v.mp4', thumbnail_url: CDN + 't.jpg', permalink: 'https://www.instagram.com/p/1/', timestamp: '2026-12-01T10:00:00+0000' },
  { id: '2', media_type: 'VIDEO', thumbnail_url: CDN + 't2.jpg', permalink: 'p2', timestamp: 'x' },
  { id: '3', media_type: 'CAROUSEL_ALBUM', permalink: 'p3', timestamp: 'x', children: { data: [{ id: '31', media_type: 'IMAGE', media_url: CDN + 'c.jpg' }] } },
  { id: '4', media_type: 'IMAGE', media_url: 'https://evil.example/x.jpg', permalink: 'p4', timestamp: 'x' },
  { id: '5', media_type: 'IMAGE', media_url: CDN + 'skripta.php', permalink: 'p5', timestamp: 'x' },
];
before(async () => {
  if (!ima) return;
  ig = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'); zahtjevi.push(u);
    const j = (d, s = 200) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(d)) };
    if (u.pathname.startsWith('/cdn/')) { r.writeHead(200, { 'content-type': u.pathname.endsWith('mp4') ? 'video/mp4' : u.pathname.endsWith('jpg') ? 'image/jpeg' : 'text/html' }); return r.end('0123456789') }
    if (padni || u.searchParams.get('access_token') === 'los') return j({ error: { message: 'ne' } }, 400);
    if (u.pathname === '/me') return j({ username: 'basaltmedia.ba' });
    if (u.pathname === '/me/media') return j({ data: objave });
    if (u.pathname === '/refresh_access_token') return j({ access_token: 'produzen' });
    j({}, 404);
  });
  await new Promise(r => ig.listen(IG_PORT, r));
  if (vani) return;
  dir = mkdtempSync(join(tmpdir(), 'leftor-'));
  sifra = execFileSync('node', ['spakuj-leftor.mjs', join(dir, 'www')]).toString().trim().split(' ').at(-1);
  writeFileSync(join(dir, 'ruter.php'), `<?php $p = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (strpos($p, '/api/') === 0) { require '${dir}/www/api.php'; return; } if ($p === '/postavke') { require '${dir}/www/postavke.php'; return; } return false;`);
  php = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', join(dir, 'www'), join(dir, 'ruter.php')], { env: { ...process.env, BASALT_IG_API: `http://127.0.0.1:${IG_PORT}`, BASALT_REZERVA: '', PHP_CLI_SERVER_WORKERS: '4' }, stdio: 'ignore', detached: true });
  for (let i = 0; i < 50; i++) try { await fetch(URLB); break } catch { await new Promise(r => setTimeout(r, 100)) }
});
after(() => { ig?.close(); ig?.closeAllConnections(); if (php) try { process.kill(-php.pid) } catch {} if (dir) rmSync(dir, { recursive: true, force: true }) });

const z = (put, method = 'GET', data, h = {}) => fetch(URLB + put, { method, redirect: 'manual', headers: { origin: URLB, ...h }, body: data && JSON.stringify(data) });
const postavke = (d, h = {}) => fetch(URLB + '/postavke', { method: 'POST', headers: { origin: URLB, ...h }, body: new URLSearchParams(d) });
const P = { vrsta: 'termin', datum: '2027-05-01', ime: 'Ana Anić', kontakt: '061 111 222', poruka: 'Vjenčanje <b>' };
const prijava = async () => { const r = await z('/api/ured/prijava', 'POST', { lozinka: LOZ }); assert.equal(r.status, 200); return { cookie: r.headers.get('set-cookie').split(';')[0] } };

test('prije postavljanja: prazan Instagram i zatvoren panel', o, async () => {
  assert.deepEqual(await (await z('/api/instagram')).json(), { username: '', posts: [] });
  assert.equal((await z('/api/ured/prijava', 'POST', { lozinka: '' })).status, 503);
});
test('postavke: samo uz šifru, pa samo uz trenutnu lozinku', o, async () => {
  const d = { ulaz: sifra, nova: LOZ, nova2: LOZ, token: 'tajni-token' };
  assert.equal((await postavke({ ...d, ulaz: 'POGRESNA' })).status, 401);
  assert.equal((await postavke(d, { origin: 'https://zao.example' })).status, 403);
  assert.equal((await postavke({ ...d, nova: 'kratka', nova2: 'kratka' })).status, 400);
  assert.equal((await postavke({ ...d, nova2: 'drugacije-1' })).status, 400);
  const r = await postavke({ ...d, ulaz: sifra.toLowerCase().replaceAll('-', '') }), t = await r.text();
  assert.equal(r.status, 200); assert.match(t, /Instagram je povezan: @basaltmedia\.ba/);
  assert.ok(!t.includes('tajni-token') && !t.includes(LOZ));
  assert.equal((await postavke(d)).status, 401); // šifra za postavljanje više ne vrijedi
  const los = await postavke({ ulaz: LOZ, token: 'los' });
  assert.equal(los.status, 400); assert.match(await los.text(), /ne prihvata/);
});
test('objave: oblik podataka, bez tokena i bez CDN adresa', o, async () => {
  const t = await (await z('/api/instagram')).text(), d = JSON.parse(t);
  assert.equal(d.username, 'basaltmedia.ba');
  assert.deepEqual(d.posts.map(p => [p.id, p.thumb]), [['1', '/media/ig/1-t.jpg'], ['2', '/media/ig/2-t.jpg'], ['3', '/media/ig/31.jpg'], ['4', '/api/media/4'], ['5', '/api/media/5']]);
  assert.match(d.posts[0].src, /^\/(api\/media\/1|media\/ig\/1\.mp4)$/); assert.equal(d.posts[1].src, null);
  assert.ok(!t.includes('tajni') && !t.includes('/cdn/'));
  assert.equal(await (await z('/media/ig/1-t.jpg')).text(), '0123456789');
});
test('mediji: video radi, nepoznat id, strani host i pogrešan tip ne', o, async () => {
  let r = await z('/api/media/1', 'GET', undefined, { range: 'bytes=0-6' });
  if (r.status === 302) r = await z(r.headers.get('location'));
  assert.ok([200, 206].includes(r.status)); assert.equal(r.headers.get('content-type'), 'video/mp4');
  assert.equal((await z('/api/media/999')).status, 404);
  assert.equal((await z('/api/media/4')).status, 404);
  assert.equal((await z('/api/media/5')).status, 502);
});
test('kad Instagram padne, ostaju stare objave', o, async () => {
  padni = true; assert.equal((await (await z('/api/instagram')).json()).posts.length, 5); padni = false;
});
test('poruka stigne u ured, a bez lozinke se ne vidi', o, async () => {
  assert.equal((await z('/api/poruka', 'POST', P)).status, 200);
  for (const [p, m] of [['/api/ured', 'GET'], ['/api/ured/poruke/1', 'DELETE'], ['/api/ured/termini', 'POST'], ['/api/ured/poruke/1', 'PUT']]) assert.equal((await z(p, m, m === 'GET' ? undefined : {}, { cookie: 'ured=' + 'a'.repeat(72) })).status, 401);
  const h = await prijava(); let d = await (await z('/api/ured', 'GET', undefined, h)).json();
  assert.equal(d.poruke[0].poruka, 'Vjenčanje <b>'); assert.strictEqual(d.poruke[0].procitano, 0); assert.equal(typeof d.poruke[0].kad, 'number');
  await z('/api/ured/poruke/' + d.poruke[0].id, 'PUT', { procitano: true }, h);
  d = await (await z('/api/ured', 'GET', undefined, h)).json(); assert.strictEqual(d.poruke[0].procitano, 1);
  await z('/api/ured/poruke/' + d.poruke[0].id, 'DELETE', undefined, h);
  assert.equal((await (await z('/api/ured', 'GET', undefined, h)).json()).poruke.length, 0);
});
test('kalendar: dodaj, izmijeni, obriši i odbij neispravno', o, async () => {
  const h = await prijava(), T = { datum: '2027-01-05', od: '10:00', do: '12:00', naslov: 'Mozaik', vrsta: 'snimanje' };
  const t = await (await z('/api/ured/termini', 'POST', T, h)).json(); assert.equal(t.naslov, 'Mozaik'); assert.equal(t.do, '12:00');
  assert.equal((await z('/api/ured/termini', 'POST', { ...T, do: '09:00' }, h)).status, 400);
  assert.equal((await z('/api/ured/termini', 'POST', { ...T, datum: 'sutra' }, h)).status, 400);
  assert.equal((await (await z('/api/ured/termini/' + t.id, 'PUT', { ...T, naslov: 'Wizard' }, h)).json()).naslov, 'Wizard');
  assert.equal((await z('/api/ured/termini/99', 'PUT', T, h)).status, 404);
  await z('/api/ured/termini/' + t.id, 'DELETE', undefined, h);
  assert.equal((await (await z('/api/ured', 'GET', undefined, h)).json()).termini.length, 0);
  await z('/api/ured/odjava', 'POST', {}, h); assert.equal((await z('/api/ured', 'GET', undefined, h)).status, 401);
});
test('obrazac: provjera polja, zamka za robote, ograničenje i tuđi sajt', o, async () => {
  for (const x of [{ ime: ' ' }, { kontakt: '' }, { poruka: 'a'.repeat(3001) }, { datum: '2027-02-31' }, { ime: 5 }]) assert.equal((await z('/api/poruka', 'POST', { ...P, ...x })).status, 400);
  assert.equal((await z('/api/poruka', 'POST', P, { origin: 'https://zao.example' })).status, 403);
  assert.equal((await z('/api/poruka', 'POST', { ...P, web: 'spam' })).status, 200);
  assert.equal((await z('/api/poruka', 'POST', { ...P, poruka: 'š'.repeat(3000) })).status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await z('/api/poruka', 'POST', P)).status, 200);
  assert.equal((await z('/api/poruka', 'POST', P)).status, 429);
});
test('previše pogrešnih lozinki zaključa prijavu', o, async () => {
  for (let i = 0; i < 8; i++) assert.equal((await z('/api/ured/prijava', 'POST', { lozinka: 'x' })).status, 401);
  assert.equal((await z('/api/ured/prijava', 'POST', { lozinka: LOZ })).status, 429);
});
test('token se produžava nakon 7 dana, a stari feed se osvježi', { skip: o.skip || vani && 'samo lokalno' }, async () => {
  const baza = join(dir, 'basalt-podaci/ured.sqlite'); assert.ok(existsSync(baza));
  const { DatabaseSync } = await import('node:sqlite'); const db = new DatabaseSync(baza); db.exec('PRAGMA busy_timeout = 5000');
  const v = k => db.prepare('SELECT v FROM postavke WHERE k = ?').get(k)?.v;
  assert.ok(!v('lozinka').includes(LOZ));
  const f = JSON.parse(v('feed')); f.kad -= 864e5; db.prepare('UPDATE postavke SET v = ? WHERE k = ?').run(JSON.stringify(f), 'feed');
  db.exec(`UPDATE postavke SET v = '1' WHERE k IN ('token_kad', 'zadnji_pokusaj')`);
  await z('/api/instagram'); assert.equal(v('token'), 'produzen');
  assert.equal(zahtjevi.filter(u => u.pathname === '/me/media').at(-1).searchParams.get('access_token'), 'produzen');
  assert.ok(!readFileSync(join(dir, 'www/api.php'), 'utf8').includes('produzen'));
});
test('bez tokena objave dolaze s Cloudflare verzije', { skip: o.skip || vani && 'samo lokalno' }, async () => {
  const cf = http.createServer((q, r) => {
    if (q.url === '/api/instagram') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ username: 'basaltmedia.ba', posts: [
      { id: '1', type: 'VIDEO', src: '/api/media/1', thumb: '/api/media/1/thumb', caption: 'c', permalink: 'p', time: 't', children: [] },
      { id: '3', type: 'CAROUSEL_ALBUM', src: null, thumb: '/api/media/31', caption: '', permalink: 'p3', time: 't', children: [{ id: '31', type: 'IMAGE', src: '/api/media/31', thumb: '/api/media/31' }] },
      { id: '9', type: 'IMAGE', src: 'https://evil.example/x', thumb: 'https://evil.example/x', children: [] }] })) }
    r.writeHead(200, { 'content-type': q.url.endsWith('/1') ? 'video/mp4' : 'image/jpeg' }); r.end('0123456789');
  });
  await new Promise(r => cf.listen(18904, r));
  const www = join(dir, 'www2'); execFileSync('node', ['spakuj-leftor.mjs', www]);
  const kod = `require '${www}/_jezgro.php'; $f = osvjezi(); skini($f, true, 20); echo json_encode(javno($f));`;
  const izlaz = await new Promise((ok, ne) => { let s = ''; const p = spawn('php', ['-r', kod], { env: { ...process.env, BASALT_PODACI: join(dir, 'pod2'), BASALT_REZERVA: 'http://127.0.0.1:18904' } }); p.stdout.on('data', x => s += x); p.on('close', () => ok(s)); p.on('error', ne) });
  cf.close(); cf.closeAllConnections();
  const d = JSON.parse(izlaz);
  assert.deepEqual(d.posts.map(p => [p.id, p.src, p.thumb]), [['1', '/media/ig/1.mp4', '/media/ig/1-t.jpg'], ['3', null, '/media/ig/31.jpg']]);
});
