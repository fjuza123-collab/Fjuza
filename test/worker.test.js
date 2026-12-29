import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const kv = () => { const m = new Map(); return { m, get: async k => m.has(k) ? JSON.parse(m.get(k)) : null, put: async (k, v) => void m.set(k, v) } };
const CDN = 'https://scontent.cdninstagram.com/';
const objave = [
  { id: '1', caption: 'VAG #vagfest', media_type: 'VIDEO', media_url: CDN + 'v', thumbnail_url: CDN + 't', permalink: 'https://www.instagram.com/p/1/', timestamp: '2026-12-01T10:00:00+0000' },
  { id: '2', media_type: 'VIDEO', thumbnail_url: CDN + 't2', permalink: 'p2', timestamp: 'x' }, // bez media_url
  { id: '3', media_type: 'CAROUSEL_ALBUM', permalink: 'p3', timestamp: 'x', children: { data: [{ id: '31', media_type: 'IMAGE', media_url: CDN + 'c' }] } },
  { id: '4', media_type: 'IMAGE', media_url: 'https://evil.example/x', permalink: 'p4', timestamp: 'x' },
];
function setup({ fail } = {}) {
  const pozivi = [];
  globalThis.fetch = async (u, o) => {
    const url = new URL(u); pozivi.push({ url, o });
    if (fail?.(url)) return new Response('{"error":{"message":"ne"}}', { status: 400 });
    if (url.pathname === '/me') return Response.json({ username: 'basaltmedia.ba' });
    if (url.pathname === '/me/media') return Response.json({ data: objave });
    if (url.pathname === '/refresh_access_token') return Response.json({ access_token: 'produzen' });
    return new Response('bajtovi', { status: o?.headers?.range ? 206 : 200, headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-6/7' } });
  };
  return { pozivi, env: { IG: kv(), IG_TOKEN: 'tajna', IG_API: 'https://graph.instagram.com', ASSETS: { fetch: async () => new Response('sajt') } } };
}
const get = (env, p, headers) => worker.fetch(new Request('https://x.ba' + p, { headers }), env);

test('feed: oblik podataka, bez tokena i bez CDN adresa', async () => {
  const { env } = setup(); await worker.scheduled({}, env);
  const t = await (await get(env, '/api/instagram')).text(), d = JSON.parse(t);
  assert.equal(d.username, 'basaltmedia.ba');
  assert.deepEqual(d.posts.map(p => [p.id, p.src, p.thumb]), [['1', '/api/media/1', '/api/media/1/thumb'], ['2', null, '/api/media/2/thumb'], ['3', null, '/api/media/31'], ['4', '/api/media/4', '/api/media/4']]);
  assert.ok(!t.includes('tajna') && !t.includes('cdninstagram'));
});
test('medij: range prolazi, nepoznat id i strani host ne', async () => {
  const { env } = setup(); await worker.scheduled({}, env);
  const r = await get(env, '/api/media/1', { range: 'bytes=0-6' });
  assert.equal(r.status, 206); assert.equal(r.headers.get('content-range'), 'bytes 0-6/7');
  assert.equal((await get(env, '/api/media/999')).status, 404);
  assert.equal((await get(env, '/api/media/4')).status, 404);
});
test('token se produžava nakon 7 dana, nova tajna ima prednost', async () => {
  const { env, pozivi } = setup(); await worker.scheduled({}, env);
  const t = await env.IG.get('token'); t.kad -= 8 * 864e5; await env.IG.put('token', JSON.stringify(t));
  await worker.scheduled({}, env);
  assert.equal((await env.IG.get('token')).token, 'produzen');
  assert.equal(pozivi.at(-1).url.searchParams.get('access_token'), 'produzen');
  env.IG_TOKEN = 'nova'; await worker.scheduled({}, env);
  assert.equal(pozivi.at(-1).url.searchParams.get('access_token'), 'nova');
});
test('hero video odgovara na Range', async () => {
  const { env } = setup(); env.ASSETS.fetch = async () => new Response('0123456789', { headers: { 'content-type': 'video/mp4' } });
  const uzmi = async range => { const r = await get(env, '/media/hero.mp4', range ? { range } : {}); return [r.status, r.headers.get('content-range'), await r.text()] };
  assert.deepEqual(await uzmi('bytes=0-1'), [206, 'bytes 0-1/10', '01']);
  assert.deepEqual(await uzmi('bytes=7-'), [206, 'bytes 7-9/10', '789']);
  assert.deepEqual(await uzmi('bytes=-2'), [206, 'bytes 8-9/10', '89']);
  assert.deepEqual(await uzmi('bytes=50-'), [416, 'bytes */10', '']);
  assert.equal((await uzmi())[0], 200);
});
test('kad Instagram padne, ostaju stare objave; bez tokena je prazno', async () => {
  const { env } = setup(); await worker.scheduled({}, env);
  setup({ fail: () => true });
  await assert.rejects(worker.scheduled({}, env));
  assert.equal((await get(env, '/api/instagram')).status, 200);
  const prazan = setup().env; delete prazan.IG_TOKEN;
  assert.deepEqual((await (await get(prazan, '/api/instagram')).json()).posts, []);
});
