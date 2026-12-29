import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { Ured } from '../src/worker.js';

function setup(env = { ADMIN_LOZINKA: 'duga-lozinka' }) {
  const db = new DatabaseSync(':memory:');
  const u = new Ured({ storage: { sql: { exec: (q, ...a) => { const r = db.prepare(q).all(...a); return { toArray: () => r } } } } }, env);
  const e = { ...env, URED: { idFromName: x => x, get: () => u } };
  return (put, method = 'GET', data, h = {}) => worker.fetch(new Request('https://x.ba' + put, { method, headers: { origin: 'https://x.ba', 'cf-connecting-ip': '1.1.1.1', ...h }, body: data && JSON.stringify(data) }), e);
}
const P = { vrsta: 'termin', datum: '2027-05-01', ime: 'Ana Anić', kontakt: '061 111 222', poruka: 'Vjenčanje <b>' };
const prijava = async z => ({ cookie: (await z('/api/ured/prijava', 'POST', { lozinka: 'duga-lozinka' })).headers.get('set-cookie').split(';')[0] });

test('poruka stigne u ured, a bez lozinke se ne vidi', async () => {
  const z = setup();
  assert.equal((await z('/api/poruka', 'POST', P)).status, 200);
  assert.equal((await z('/api/ured')).status, 401);
  assert.equal((await z('/api/ured', 'GET', undefined, { cookie: 'ured=' + 'a'.repeat(72) })).status, 401);
  for (const [p, m] of [['/api/ured/poruke/1', 'DELETE'], ['/api/ured/termini', 'POST'], ['/api/ured/poruke/1', 'PUT']]) assert.equal((await z(p, m, {})).status, 401);
  const h = await prijava(z), d = await (await z('/api/ured', 'GET', undefined, h)).json();
  assert.equal(d.poruke[0].poruka, 'Vjenčanje <b>');
  await z('/api/ured/poruke/1', 'PUT', { procitano: true }, h);
  assert.equal((await (await z('/api/ured', 'GET', undefined, h)).json()).poruke[0].procitano, 1);
  await z('/api/ured/poruke/1', 'DELETE', undefined, h);
  assert.equal((await (await z('/api/ured', 'GET', undefined, h)).json()).poruke.length, 0);
});

test('obrazac: provjera polja, zamka za robote, ograničenje i tuđi sajt', async () => {
  const z = setup();
  for (const x of [{ ime: ' ' }, { kontakt: '' }, { poruka: 'a'.repeat(3001) }, { datum: '2027-02-31' }, { ime: 5 }]) assert.equal((await z('/api/poruka', 'POST', { ...P, ...x })).status, 400);
  assert.equal((await z('/api/poruka', 'POST', P, { origin: 'https://zao.example' })).status, 403);
  assert.equal((await z('/api/poruka', 'POST', { ...P, web: 'spam' })).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await z('/api/poruka', 'POST', P)).status, 200);
  assert.equal((await z('/api/poruka', 'POST', P)).status, 429);
  assert.equal((await z('/api/poruka', 'POST', P, { 'cf-connecting-ip': '2.2.2.2' })).status, 200);
  assert.equal((await (await z('/api/ured', 'GET', undefined, await prijava(z))).json()).poruke.length, 6);
});

test('lozinka: pogrešna, previše pokušaja, nepostavljena i odjava', async () => {
  const z = setup();
  const h = await prijava(z);
  for (let i = 0; i < 8; i++) assert.equal((await z('/api/ured/prijava', 'POST', { lozinka: 'x' })).status, 401);
  assert.equal((await z('/api/ured/prijava', 'POST', { lozinka: 'duga-lozinka' })).status, 429);
  await z('/api/ured/odjava', 'POST', {}, h);
  assert.equal((await z('/api/ured', 'GET', undefined, h)).status, 401);
  assert.equal((await setup({})('/api/ured/prijava', 'POST', { lozinka: undefined })).status, 503);
});

test('kalendar: dodaj, izmijeni, obriši i odbij neispravno', async () => {
  const z = setup(), h = await prijava(z), T = { datum: '2027-01-05', od: '10:00', do: '12:00', naslov: 'Mozaik', vrsta: 'snimanje' };
  const t = await (await z('/api/ured/termini', 'POST', T, h)).json();
  assert.equal(t.naslov, 'Mozaik');
  assert.equal((await z('/api/ured/termini', 'POST', { ...T, do: '09:00' }, h)).status, 400);
  assert.equal((await z('/api/ured/termini', 'POST', { ...T, datum: 'sutra' }, h)).status, 400);
  assert.equal((await (await z('/api/ured/termini/' + t.id, 'PUT', { ...T, naslov: 'Wizard' }, h)).json()).naslov, 'Wizard');
  assert.equal((await z('/api/ured/termini/99', 'PUT', T, h)).status, 404);
  await z('/api/ured/termini/' + t.id, 'DELETE', undefined, h);
  assert.equal((await (await z('/api/ured', 'GET', undefined, h)).json()).termini.length, 0);
});
