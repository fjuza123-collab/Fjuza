/* Ured: poruke s obrasca i kalendar. Jedna mala baza (Durable Object sa SQLite), čita se samo uz lozinku ADMIN_LOZINKA. */
const DAN = 864e5, SESIJA = 30 * DAN;
const VRSTE = ['snimanje', 'event', 'sastanak', 'montaza', 'licno'];

const odgovor = (data, status = 200, h = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...h } });
class Greska extends Error { constructor(status, poruka) { super(poruka); this.status = status } }
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
const kolacic = (v, s) => ({ 'set-cookie': `ured=${v}; Path=/api/ured; HttpOnly; Secure; SameSite=Strict; Max-Age=${s}` });

const tekst = (v, max, ime, obavezno = true) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (obavezno && !s) throw new Greska(400, `Nedostaje: ${ime}`);
  if (s.length > max) throw new Greska(400, `Predugo: ${ime}`);
  return s;
};
const datum = (v, obavezno) => {
  if (!v && !obavezno) return '';
  const d = new Date(v + 'T00:00:00Z');
  if (!/^\d{4}-\d\d-\d\d$/.test(v) || isNaN(d) || d.toISOString().slice(0, 10) !== v) throw new Greska(400, 'Datum nije ispravan');
  return v;
};
const sat = v => { if (!v) return ''; if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Greska(400, 'Vrijeme nije ispravno'); return v };
async function tijelo(req) {
  const t = await req.text();
  if (t.length > 12000) throw new Greska(413, 'Predugo');
  try { const d = JSON.parse(t); if (d && typeof d === 'object') return d } catch {}
  throw new Greska(400, 'Neispravan zahtjev');
}
const termin = d => {
  const t = [datum(d.datum, true), sat(d.od), sat(d.do), tekst(d.naslov, 120, 'naslov'), VRSTE.includes(d.vrsta) ? d.vrsta : VRSTE[0], tekst(d.biljeska, 3000, 'bilješka', false)];
  if (t[2] && (!t[1] || t[2] <= t[1])) throw new Greska(400, 'Kraj mora biti poslije početka');
  return t;
};

export class Ured {
  constructor(ctx, env) {
    this.env = env; this.sql = ctx.storage.sql;
    for (const q of [
      'CREATE TABLE IF NOT EXISTS poruke (id INTEGER PRIMARY KEY AUTOINCREMENT, kad INTEGER NOT NULL, vrsta TEXT, datum TEXT, ime TEXT, kontakt TEXT, poruka TEXT, procitano INTEGER DEFAULT 0)',
      'CREATE TABLE IF NOT EXISTS termini (id INTEGER PRIMARY KEY AUTOINCREMENT, datum TEXT NOT NULL, od TEXT, do TEXT, naslov TEXT, vrsta TEXT, biljeska TEXT)',
      'CREATE INDEX IF NOT EXISTS po_datumu ON termini (datum)',
      'CREATE TABLE IF NOT EXISTS sesije (id TEXT PRIMARY KEY, istice INTEGER)',
      'CREATE TABLE IF NOT EXISTS pokusaji (k TEXT, kad INTEGER)',
    ]) this.sql.exec(q);
  }
  q(sql, ...a) { return this.sql.exec(sql, ...a).toArray() }
  broj(k, od) { return this.q('SELECT count(*) AS n FROM pokusaji WHERE k = ? AND kad > ?', k, od)[0].n }
  zapisi(k) { this.q('DELETE FROM pokusaji WHERE kad < ?', Date.now() - DAN); this.q('INSERT INTO pokusaji VALUES (?, ?)', k, Date.now()) }

  async fetch(req) {
    try { return await this.ruta(req) } catch (e) {
      if (e instanceof Greska) return odgovor({ error: e.message }, e.status);
      console.error('Ured:', e.message);
      return odgovor({ error: 'Greška na serveru' }, 500);
    }
  }

  async ruta(req) {
    const url = new URL(req.url), put = url.pathname, m = req.method;
    // promjene primamo samo s našeg sajta
    if (m !== 'GET' && req.headers.get('origin') !== url.origin) throw new Greska(403, 'Nije dozvoljeno');
    const ko = (await hash('ip ' + (req.headers.get('cf-connecting-ip') || ''))).slice(0, 24);

    if (put === '/api/poruka') {
      if (m !== 'POST') throw new Greska(405, 'metoda');
      const d = await tijelo(req);
      if (d.web) return odgovor({ ok: true }); // skriveno polje: popune ga samo roboti
      const p = [d.vrsta === 'termin' ? 'termin' : 'pitanje', datum(d.datum, false), tekst(d.ime, 100, 'ime i prezime'), tekst(d.kontakt, 120, 'telefon ili email'), tekst(d.poruka, 3000, 'poruka')];
      if (this.broj('p' + ko, Date.now() - 36e5) >= 5 || this.broj('p', Date.now() - DAN) >= 300) throw new Greska(429, 'Previše poruka. Probaj kasnije ili nas nazovi.');
      this.zapisi('p' + ko); this.zapisi('p');
      this.q('INSERT INTO poruke (kad, vrsta, datum, ime, kontakt, poruka) VALUES (?, ?, ?, ?, ?, ?)', Date.now(), ...p);
      return odgovor({ ok: true });
    }

    if (put === '/api/ured/prijava' && m === 'POST') {
      if (!this.env.ADMIN_LOZINKA) throw new Greska(503, 'Lozinka još nije postavljena na Cloudflareu (ADMIN_LOZINKA).');
      if (this.broj('l' + ko, Date.now() - 9e5) >= 8) throw new Greska(429, 'Previše pokušaja. Sačekaj 15 minuta.');
      const { lozinka } = await tijelo(req);
      if (await hash('l ' + lozinka) !== await hash('l ' + this.env.ADMIN_LOZINKA)) { this.zapisi('l' + ko); throw new Greska(401, 'Pogrešna lozinka') }
      const s = crypto.randomUUID() + crypto.randomUUID();
      this.q('DELETE FROM sesije WHERE istice < ?', Date.now());
      this.q('INSERT INTO sesije VALUES (?, ?)', await this.sesija(s), Date.now() + SESIJA);
      return odgovor({ ok: true }, 200, kolacic(s, SESIJA / 1000));
    }

    const s = req.headers.get('cookie')?.match(/(?:^|;\s*)ured=([\w-]{72})(?:;|$)/)?.[1];
    const id = s && this.env.ADMIN_LOZINKA && await this.sesija(s);
    if (!id || !this.q('SELECT 1 FROM sesije WHERE id = ? AND istice > ?', id, Date.now()).length) throw new Greska(401, 'Prijavi se');

    if (put === '/api/ured/odjava' && m === 'POST') { this.q('DELETE FROM sesije WHERE id = ?', id); return odgovor({ ok: true }, 200, kolacic('', 0)) }
    if (put === '/api/ured' && m === 'GET') return odgovor({
      poruke: this.q('SELECT * FROM poruke ORDER BY id DESC LIMIT 500'),
      termini: this.q('SELECT * FROM termini ORDER BY datum, od'),
    });
    const [, tabela, red] = put.match(/^\/api\/ured\/(poruke|termini)(?:\/(\d{1,15}))?$/) || [];
    if (red && m === 'DELETE') { this.q(`DELETE FROM ${tabela} WHERE id = ?`, +red); return odgovor({ ok: true }) }
    if (tabela === 'poruke' && red && m === 'PUT') { this.q('UPDATE poruke SET procitano = ? WHERE id = ?', (await tijelo(req)).procitano ? 1 : 0, +red); return odgovor({ ok: true }) }
    if (tabela === 'termini' && !red && m === 'POST') return odgovor(this.q('INSERT INTO termini (datum, od, do, naslov, vrsta, biljeska) VALUES (?, ?, ?, ?, ?, ?) RETURNING *', ...termin(await tijelo(req)))[0]);
    if (tabela === 'termini' && red && m === 'PUT') {
      const [t] = this.q('UPDATE termini SET datum = ?, od = ?, do = ?, naslov = ?, vrsta = ?, biljeska = ? WHERE id = ? RETURNING *', ...termin(await tijelo(req)), +red);
      if (t) return odgovor(t);
    }
    throw new Greska(404, 'nema');
  }
  // promjena lozinke odjavi sve uređaje
  sesija(s) { return hash(`${s} ${this.env.ADMIN_LOZINKA}`) }
}
