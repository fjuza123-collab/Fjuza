/* ── Podesi ovdje ─────────────────────────────────────────────── */
const SAJT = {
  profil: 'focustuzla',   // rezerva; kad je Instagram povezan, ime se uzima s profila (i poslije promjene imena)
  email: 'basaltmedia.ba@gmail.com',
  telefon: '060 303 7741',
};
/* Kolona dobija najnoviju objavu koja u opisu ima neki od ovih hashtagova. */
const VIDEI = [
  ['Promo video', ['promovideo', 'promo', 'marketing', 'reklama']],
  ['VAG Fest i eventi', ['vagfest', 'event', 'eventi', 'aftermovie']],
  ['Iz zraka', ['dron', 'drone', 'dji', 'izzraka']],
  ['Muzički spotovi', ['muzickispot', 'spot', 'musicvideo']],
];
const FOTKE = [
  ['Automobili', ['carphotography', 'auta', 'automobili', 'cars']],
  ['Portreti i maturanti', ['portret', 'portreti', 'portrait', 'matura', 'maturanti']],
  ['Eventi', ['vagfest', 'event', 'eventi']],
  ['Proizvodi', ['proizvod', 'proizvodi', 'productphotography', 'sat', 'satovi']],
];
/* Pločice koje stoje dok Instagram nije povezan ili ne odgovara. */
const NATPISI = [['Novo ime. Isti ljudi.', ''], ['Dobar video se gradi', 's'], ['Snimamo dok je vrelo', 'l'], ['Montiramo da traje', '']];
const PO_STRANI = 12;
{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n };
const znak = klasa => { const t = document.createElement('template'); t.innerHTML = `<svg class="${klasa}" aria-hidden="true"><use href="#zig"/></svg>`; return t.content.firstChild };
const mirno = matchMedia('(prefers-reduced-motion:reduce)').matches;
document.documentElement.classList.add('js');
$('god').textContent = Math.max(2026, new Date().getFullYear());

/* traka s klijentima: znak između imena i kopija za petlju */
const klijenti = $('klijenti');
if (klijenti) {
const imena = klijenti.querySelector('ul');
for (const li of imena.children) li.append(znak(''));
const kopija = imena.cloneNode(true); kopija.setAttribute('aria-hidden', 'true');
imena.after(kopija);
klijenti.onclick = () => klijenti.classList.toggle('stoji');
}

/* navigacija */
const nav = $('linkovi'), meni = $('meni');
const otvori = da => { nav.classList.toggle('otvoren', da); meni.setAttribute('aria-expanded', da); vrh() };
const vrh = () => $('nav').classList.toggle('puno', scrollY > 40 || nav.classList.contains('otvoren'));
meni.onclick = () => otvori(!nav.classList.contains('otvoren'));
nav.onclick = e => e.target.closest('a') && otvori(false);
addEventListener('keydown', e => e.key === 'Escape' && otvori(false));
addEventListener('scroll', vrh, { passive: true }); vrh();

/* linkovi i kontakt */
const linkovi = ime => {
  document.querySelectorAll('[data-ig]').forEach(a => a.href = `https://www.instagram.com/${ime}/`);
  document.querySelectorAll('[data-dm]').forEach(a => a.href = `https://ig.me/m/${ime}`);
};
linkovi(SAJT.profil);
const veze = [
  SAJT.telefon && ['tel:' + SAJT.telefon.replace(/\D/g, '').replace(/^0/, '+387'), SAJT.telefon],
  SAJT.email && ['mailto:' + SAJT.email, SAJT.email],
].filter(Boolean);
for (const [href, textContent] of veze) {
  $('veliki')?.append(el('span', { textContent: href.startsWith('tel') ? 'Zovi' : 'Piši' }), el('a', { href, textContent }));
  $('podnozje').append(el('a', { href, textContent }));
}

/* hero video: na telefonu uspravni kadar */
const hero = $('hero'), pauza = $('pauza');
if (hero) {
const uspravno = matchMedia('(max-width:900px) and (orientation:portrait)').matches ? 'media/hero-mobile' : 'media/hero';
const stanje = () => pauza.textContent = hero.paused ? 'Pusti video' : 'Pauziraj video';
hero.onplay = hero.onpause = stanje;
pauza.onclick = () => { klijenti.classList.toggle('stoji', !hero.paused); hero.paused ? hero.play() : hero.pause() };
hero.poster = uspravno + '.jpg';
hero.oncanplay = () => { hero.oncanplay = null; pauza.hidden = false; if (mirno) stanje(); else hero.play().catch(stanje) };
hero.src = uspravno + '.mp4';
}

/* portreti: dok nema fotografije, stoji inicijal */
document.querySelectorAll('.portret img').forEach(img => {
  const nema = () => img.replaceWith(el('b', { textContent: img.alt[0], ariaHidden: 'true' }));
  if (img.complete && !img.naturalWidth) nema(); else img.onerror = nema;
});

/* ── Instagram ─────────────────────────────────────────────── */
const datum = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.` };
const naziv = o => (o.caption || '').split('\n')[0].slice(0, 110) || 'Objava s Instagrama';
const tagovi = o => new Set(((o.caption || '').toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || []).map(t => t.slice(1).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')));

const prikaz = $('prikaz'), radovi = $('videi');
if (radovi) {
function prikazi(o) {
  const dijelovi = o.children?.length ? o.children : [o];
  $('traka').replaceChildren(...dijelovi.map(d => d.type === 'VIDEO' && d.src
    ? el('video', { src: d.src, poster: d.thumb || '', controls: true, playsInline: true, loop: true, autoplay: dijelovi.length === 1 })
    : el('img', { src: d.thumb || d.src || '', alt: naziv(o) })));
  $('listaj').hidden = dijelovi.length < 2;
  $('tekst').textContent = o.caption || '';
  $('original').href = o.permalink;
  prikaz.showModal();
}
const zatvori = () => prikaz.close();
$('zatvori').onclick = zatvori;
prikaz.onclick = e => e.target === prikaz && zatvori();
prikaz.onclose = () => $('traka').replaceChildren();
const listaj = s => $('traka').scrollBy({ left: s * $('traka').clientWidth, behavior: mirno ? 'auto' : 'smooth' });
$('listaj').onclick = e => e.target.dataset.k && listaj(+e.target.dataset.k);
prikaz.onkeydown = e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s && e.target.tagName !== 'VIDEO') listaj(s) };

function slika(o) {
  const img = el('img', { src: o.thumb, alt: '', loading: 'lazy', decoding: 'async' });
  img.onerror = () => img.replaceWith(znak('znak'));
  return img;
}
/* jedna kolona ili fotografija; bez objave vodi na profil */
function polje(klasa, ime, o) {
  if (!o) { const a = el('a', { className: klasa }, znak('znak'), el('span', { textContent: ime })); a.href = document.querySelector('[data-ig]').href; return a }
  const b = el('button', { className: klasa, type: 'button', ariaLabel: `${ime}: ${naziv(o)}` }, slika(o), el('span', { textContent: ime }));
  b.onclick = () => prikazi(o);
  if (o.type === 'VIDEO' && o.src && !mirno && matchMedia('(hover:hover)').matches) {
    let v;
    b.onmouseenter = () => { v = el('video', { src: o.src, muted: true, loop: true, playsInline: true }); b.children[0].after(v); v.play().catch(() => {}) };
    b.onmouseleave = () => { v?.remove(); v = null };
  }
  return b;
}
function rasporedi(objave) {
  const uzeto = new Set();
  const nadji = (lista, uslov) => lista.map(([ime, trazi]) => {
    const o = objave.find(o => !uzeto.has(o.id) && uslov(o) && trazi.some(t => tagovi(o).has(t)));
    if (o) uzeto.add(o.id);
    return [ime, o];
  });
  $('videi').replaceChildren(...nadji(VIDEI, o => o.type === 'VIDEO').map(([i, o]) => polje('stub', i, o)));
  $('fotke')?.replaceChildren(...nadji(FOTKE, o => o.type !== 'VIDEO').map(([i, o]) => polje('foto', i, o)));
}
function mreza(objave) {
  if (!$('mreza')) return;
  let n = PO_STRANI;
  const crtaj = () => {
    $('mreza').replaceChildren(...objave.slice(0, n).map(o => {
      const vrsta = o.type === 'VIDEO' ? 'Video' : o.type === 'CAROUSEL_ALBUM' ? 'Album' : 'Foto';
      const b = el('button', { className: 'plocica', type: 'button', ariaLabel: `${vrsta}, ${datum(o.time)}: ${naziv(o)}` }, slika(o));
      if (vrsta !== 'Foto') b.append(el('i', { textContent: vrsta }));
      b.onclick = () => prikazi(o);
      return b;
    }));
    $('jos').hidden = n >= objave.length;
  };
  $('jos').onclick = () => { const od = n; n += PO_STRANI; crtaj(); $('mreza').children[od]?.focus() };
  crtaj();
}
function rezerva() {
  $('mreza')?.replaceChildren(...NATPISI.map(([t, k]) => {
    const a = el('a', { className: 'plocica natpis ' + k }, znak(''), t);
    a.href = document.querySelector('[data-ig]').href; return a;
  }));
}
rasporedi([]); rezerva();
fetch('api/instagram').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => {
  if (/^[\w.]+$/.test(d.username || '')) linkovi(d.username);
  rasporedi(d.posts); if (d.posts.length) mreza(d.posts); else rezerva();
}).catch(() => {}); // ostaju pločice, sajt radi i bez Instagrama
}
}
