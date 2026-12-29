/* BASALT Media: Cloudflare Worker.
   Svakih 15 minuta povuče objave s Instagrama u KV, a sajt ih čita odavde.
   Token nikad ne ide u browser. Poruke i kalendar su u ured.js. Slike i video idu kroz /api/media, pa posjetilac ne komunicira s Metom. */
export { Ured } from './ured.js';

const POLJA = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{id,media_type,media_url,thumbnail_url}';
const OBNOVI_TOKEN = 7 * 864e5;

const json = (data, status = 200, age = 60) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': status === 200 ? `public, max-age=${age}` : 'no-store' },
});

async function api(env, put, params) {
  const url = new URL(env.IG_API + put);
  for (const k in params) url.searchParams.set(k, params[k]);
  const r = await fetch(url);
  const d = await r.json().catch(() => ({}));
  // poruka namjerno bez URL-a: u njemu je token
  if (!r.ok || d.error) throw new Error(`Instagram ${put}: ${r.status} ${d.error?.message || ''}`);
  return d;
}

const otisak = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).join('-');

/* Token iz tajne IG_TOKEN je početni. Produženi se čuva u KV; ako uneseš novu tajnu, ona ima prednost. */
async function token(env) {
  if (!env.IG_TOKEN) throw new Error('IG_TOKEN nije postavljen');
  const izvor = await otisak(env.IG_TOKEN);
  const t = await env.IG.get('token', 'json');
  if (t?.izvor !== izvor) {
    const novi = { izvor, token: env.IG_TOKEN, kad: Date.now() };
    await env.IG.put('token', JSON.stringify(novi));
    return novi.token;
  }
  if (Date.now() - t.kad > OBNOVI_TOKEN) {
    try {
      const d = await api(env, '/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: t.token });
      await env.IG.put('token', JSON.stringify({ izvor, token: d.access_token, kad: Date.now() }));
      return d.access_token;
    } catch (e) { console.error('Token nije produžen, pokušavam opet za 15 min:', e.message) }
  }
  return t.token;
}

async function osvjezi(env) {
  const access_token = await token(env);
  const [ja, lista] = await Promise.all([
    api(env, '/me', { fields: 'username', access_token }),
    api(env, '/me/media', { fields: POLJA, limit: '50', access_token }),
  ]);
  const feed = { kad: Date.now(), username: ja.username, posts: lista.data || [] };
  await env.IG.put('feed', JSON.stringify(feed));
  return feed;
}

let zadnji = 0; // kad KV još nema objava, ne zovi Instagram na svaki zahtjev
async function feed(env) {
  const f = await env.IG.get('feed', 'json');
  if (f) return f;
  if (Date.now() - zadnji < 30e3) throw new Error('Čekam prije novog pokušaja');
  zadnji = Date.now();
  return osvjezi(env);
}

/* Meta može izostaviti media_url (zaštićena muzika i slično): tada ostaju sličica i link. */
const medij = m => ({
  id: m.id, type: m.media_type,
  src: m.media_url ? `/api/media/${m.id}` : null,
  thumb: m.media_type === 'VIDEO' ? (m.thumbnail_url ? `/api/media/${m.id}/thumb` : null) : m.media_url ? `/api/media/${m.id}` : null,
});
function javno(f) {
  const posts = f.posts.map(p => {
    const children = (p.children?.data || []).map(medij).filter(c => c.src || c.thumb);
    const m = medij(p);
    return { ...m, thumb: m.thumb || children[0]?.thumb || null, caption: p.caption || '', permalink: p.permalink, time: p.timestamp, children };
  }).filter(p => p.thumb);
  return { username: f.username, posts };
}

/* Služi samo medije iz našeg feeda, pa ovo nije otvoreni proxy. */
async function posalji(req, env, id, thumb) {
  const f = await feed(env);
  const m = f.posts.flatMap(p => [p, ...(p.children?.data || [])]).find(m => m.id === id);
  const url = m && (thumb ? m.thumbnail_url : m.media_url);
  if (!url) return json({ error: 'nema' }, 404);
  const host = new URL(url).hostname;
  if (!/\.(cdninstagram\.com|fbcdn\.net)$/.test(host) && host !== new URL(env.IG_API).hostname) return json({ error: 'nema' }, 404);
  const range = req.headers.get('range');
  const r = await fetch(url, { headers: range ? { range } : {} });
  if (!r.ok) { await r.body?.cancel(); return json({ error: 'izvor' }, 502) }
  const h = new Headers({ 'cache-control': 'public, max-age=86400', 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff' });
  for (const k of ['content-type', 'content-length', 'content-range']) if (r.headers.has(k)) h.set(k, r.headers.get(k));
  return new Response(r.body, { status: r.status, headers: h });
}

/* Safari (iPhone) pušta video samo ako server odgovara na Range, a statični fajlovi to ne rade uvijek. */
async function video(req, env) {
  const m = req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/);
  const h = new Headers(req.headers); h.delete('range');
  const r = await env.ASSETS.fetch(new Request(req, { headers: h }));
  if (!m || (!m[1] && !m[2]) || r.status !== 200 || !r.headers.get('content-type')?.startsWith('video/')) return r;
  const b = await r.arrayBuffer(), n = b.byteLength;
  const od = m[1] ? +m[1] : Math.max(0, n - m[2]), kraj = m[1] && m[2] ? Math.min(+m[2], n - 1) : n - 1;
  const out = new Headers(r.headers); out.set('accept-ranges', 'bytes'); out.delete('content-length');
  if (od > kraj) { out.set('content-range', `bytes */${n}`); return new Response(null, { status: 416, headers: out }) }
  out.set('content-range', `bytes ${od}-${kraj}/${n}`);
  return new Response(b.slice(od, kraj + 1), { status: 206, headers: out });
}

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) return video(req, env);
    if (pathname === '/api/poruka' || /^\/api\/ured(\/|$)/.test(pathname)) return env.URED.get(env.URED.idFromName('basalt')).fetch(req);
    if (req.method !== 'GET') return json({ error: 'metoda' }, 405);
    try {
      if (pathname === '/api/instagram') return env.IG_TOKEN ? json(javno(await feed(env))) : json({ username: '', posts: [] });
      const m = pathname.match(/^\/api\/media\/(\d+)(\/thumb)?$/);
      if (m) return await posalji(req, env, m[1], !!m[2]);
      return json({ error: 'nema' }, 404);
    } catch (e) {
      console.error(e.message);
      return json({ error: 'Instagram trenutno nije dostupan' }, 503);
    }
  },
  async scheduled(_, env) { await osvjezi(env) },
};
