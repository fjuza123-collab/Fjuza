/* ── Podesi ovdje ─────────────────────────────────────────────── */
const SAJT = {
  profil: 'focustuzla',   // rezerva; kad je Instagram povezan, ime se uzima s profila (i poslije promjene imena)
  email: 'basaltmedia.ba@gmail.com',
  telefon: '060 303 7741',
};
/* Kolona dobija najnoviju objavu koja u opisu ima neki od ovih hashtagova.
   Dok takve nema, stoji objava iz trećeg polja: to je oznaka iz linka, instagram.com/p/OZNAKA/. */
const VIDEI = [
  ['Promo video', ['promovideo', 'promo', 'marketing', 'reklama'], 'DeE968dqmnJ'],
  ['Eventi', ['vagfest', 'event', 'eventi', 'aftermovie'], 'DcGaDOqq4SS'],
  ['Iz zraka', ['dron', 'drone', 'dji', 'izzraka'], 'DhGEsVjIgB-'],
  ['Muzički spotovi', ['muzickispot', 'spot', 'musicvideo'], 'DgiL9TRMJgf'],
];
const FOTKE = [
  ['Automobili', ['carphotography', 'auta', 'automobili', 'cars']],
  ['Portreti i maturanti', ['portret', 'portreti', 'portrait', 'matura', 'maturanti'], 'DYuxAeWCrtW'],
  ['Eventi', ['vagfest', 'event', 'eventi'], 'DcuAA8EkSsi'],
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
const otvori = da => {
  nav.classList.toggle('otvoren', da); meni.setAttribute('aria-expanded', da);
  meni.setAttribute('aria-label', da ? 'Zatvori meni' : 'Meni');
  document.body.style.overflow = da ? 'hidden' : '';
  for (const n of document.querySelectorAll('main,footer')) n.inert = da;
};
const vrh = () => $('nav').classList.toggle('puno', scrollY > 40);
meni.onclick = () => otvori(!nav.classList.contains('otvoren'));
nav.onclick = e => e.target.closest('a') && otvori(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('otvoren')) { otvori(false); meni.focus() } });
matchMedia('(max-width:900px)').addEventListener('change', () => otvori(false));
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
  const tel = href.startsWith('tel');
  $('veliki')?.append(el('a', { className: 'kart ' + (tel ? 'b1' : 'b3'), href }, el('span', { textContent: tel ? 'Zovi' : 'Piši' }), textContent));
  for (const id of ['podnozje', 'brzo']) $(id).append(el('a', { href, textContent }));
}

/* obrazac: dugme otvara prozor, a na stranici Kontakt je obrazac već tu */
const pisi = $('pisi');
if (pisi) {
  document.addEventListener('click', e => { if (e.target.closest('[data-poruka]')) { e.preventDefault(); pisi.showModal() } });
  pisi.querySelector('.x').onclick = () => pisi.close();
  let dolje; pisi.onpointerdown = e => dolje = e.target; pisi.onclick = e => { if (e.target === pisi && dolje === pisi) pisi.close() };
}
const o = document.querySelector('[data-obrazac]');
if (o) {
  const stanje = o.querySelector('[role=status]'), dugme = o.querySelector('button'), dat = o.querySelector('[data-datum]');
  const danas = new Date(); danas.setMinutes(danas.getMinutes() - danas.getTimezoneOffset());
  o.elements.datum.min = danas.toISOString().slice(0, 10);
  (o.onchange = () => { dat.hidden = o.elements.vrsta.value !== 'termin' })();
  o.onsubmit = async e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(o)); if (d.vrsta !== 'termin') d.datum = '';
    dugme.disabled = true; stanje.textContent = 'Šaljem…';
    try {
      const r = await fetch('/api/poruka', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(r.status < 500 && r.status !== 404 && r.status !== 405 && j.error || '');
      const hvala = el('div', { className: 'hvala', tabIndex: -1 }, el('h3', { textContent: 'Stiglo je. Hvala!' }), el('p', { textContent: `Javljamo ti se na ${d.kontakt}.` }));
      o.replaceWith(hvala); hvala.focus();
    } catch (x) {
      stanje.textContent = x.message && !(x instanceof TypeError) ? x.message : `Poruka nije poslana. Probaj opet ili nas nazovi na ${SAJT.telefon}.`;
      dugme.disabled = false;
    }
  };
}

/* hero video: uspravni kadar za telefon i tablet, položeni za ostalo. Slika je odmah tu,
   a video se učitava čim ona stigne, miruje kad nije na ekranu i ne ide ako je uključena ušteda ili smanjeno kretanje */
const hero = $('hero');
if (hero && !mirno && !navigator.connection?.saveData) {
  const uspravno = matchMedia('(max-width:1100px) and (orientation:portrait)');
  let vidi = true;
  const pusti = () => vidi && hero.src && hero.play().catch(() => {});
  const ucitaj = () => { hero.classList.remove('ide'); hero.src = uspravno.matches ? 'media/hero-mobile.mp4' : 'media/hero.mp4'; pusti() };
  hero.onplaying = () => hero.classList.add('ide');
  const kreni = () => {
    ucitaj();
    uspravno.addEventListener('change', ucitaj);
    new IntersectionObserver(([x]) => { vidi = x.isIntersecting; vidi ? pusti() : hero.pause() }).observe(hero);
    /* iPhone u štednji baterije pušta video tek na dodir */
    addEventListener('touchend', pusti, { once: true, passive: true });
  };
  const s = document.querySelector('.okvir img');
  if (s.complete) kreni(); else s.onload = s.onerror = () => { s.onload = s.onerror = null; kreni() };
}

/* zid objava na vrhu: prvo boje, a slike s Instagrama ulaze preko njih.
   Najradije sličice videa: male su, dok su fotografije i po 4096 px pa bi kočile telefon. */
const zid = document.querySelector('[data-zid]');
const puniZid = objave => {
  const n = +zid.dataset.zid, videi = objave.filter(x => x.type === 'VIDEO'),
    slike = (videi.length > 4 ? videi : objave).map(x => x.thumb).slice(0, 10), po = n > 1 ? 4 : 5;
  zid.replaceChildren(...Array.from({ length: n }, (_, s) => {
    const red = Array.from({ length: po }, (_, i) => { const p = el('i', { className: 'b' + ((s * 2 + i) % 5 + 1) }); const src = slike[(s * po + i) % slike.length]; if (src) p.append(el('img', { src, alt: '', decoding: 'async' })); return p });
    return el('div', {}, ...red, ...red.map(x => x.cloneNode(true)));
  }));
};
if (zid) puniZid([]);

/* ulazak na stranicu, jednom po elementu; ono što je već na ekranu ili iznad njega ne diramo */
if (!mirno && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(l => {
    let red = 0;
    for (const x of l) {
      const e = x.target, iznad = x.boundingClientRect.bottom < 0;
      if (!x.isIntersecting && !iznad) continue;
      io.unobserve(e);
      if (iznad) { e.classList.remove('ulaz'); continue }
      e.style.setProperty('--cek', red++ * .06 + 's'); e.classList.add('tu');
      setTimeout(() => { e.classList.remove('ulaz', 'tu'); e.style.removeProperty('--cek') }, 1000 + red * 80);
    }
  }, { rootMargin: '0px 0px 6% 0px' });
  for (const e of document.querySelectorAll('.glava,.par>*,.stubovi,.fotke,.tri>*,.grupa>div,.put>*,.film,.redovi>*,.plohe>*,.bento>*,.ljudi>*,.poziv'))
    if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('ulaz'); io.observe(e) }
}

/* animacije rade samo u dijelu koji se vidi */
if (!mirno && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(l => l.forEach(x => x.target.classList.toggle('mir', !x.isIntersecting)), { rootMargin: '80px 0px' });
  document.querySelectorAll('main>*,footer').forEach(e => io.observe(e));
  /* crteži na karticama zastanu dok prst vuče stranicu */
  let t = 0; const html = document.documentElement;
  if (document.querySelector('.scena')) addEventListener('scroll', () => { if (!t) html.classList.add('skrola'); clearTimeout(t); t = setTimeout(() => { t = 0; html.classList.remove('skrola') }, 160) }, { passive: true });
}

/* odsjaj na glavnim dugmadima i svjetlo koje prati miš po karticama */
document.querySelectorAll('.btn:not(.linija)').forEach(b => b.append(el('span', { className: 'odsjaj' })));
if (matchMedia('(hover:hover)').matches) document.addEventListener('pointermove', e => {
  const k = e.target.closest?.('.kart'); if (!k) return;
  const r = k.getBoundingClientRect();
  k.style.setProperty('--x', e.clientX - r.left + 'px'); k.style.setProperty('--y', e.clientY - r.top + 'px');
}, { passive: true });

/* ── Instagram ─────────────────────────────────────────────── */
const datum = iso => { const d = new Date(iso); return isNaN(d) ? '' : `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.` };
const naziv = o => (o.caption || '').split('\n')[0].slice(0, 110) || 'Objava s Instagrama';
const tagovi = o => new Set(((o.caption || '').toLowerCase().match(/#[\p{L}\p{N}_]+/gu) || []).map(t => t.slice(1).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')));

const prikaz = $('prikaz'), radovi = $('videi');
if (radovi || zid) {
function prikazi(o) {
  const dijelovi = o.children?.length ? o.children : [o];
  $('traka').replaceChildren(...dijelovi.map(d => d.type === 'VIDEO' && d.src
    ? el('video', { src: d.src, poster: d.thumb || '', controls: true, playsInline: true, loop: true, preload: 'metadata' })
    : el('img', { src: d.src || d.thumb || '', alt: naziv(o) })));
  $('listaj').hidden = dijelovi.length < 2;
  $('tekst').textContent = o.caption || '';
  $('original').href = o.permalink;
  $('original').textContent = o.type === 'VIDEO' && !o.src ? 'Pogledaj video na Instagramu' : 'Otvori na Instagramu';
  prikaz.showModal(); prikaz.focus(); $('traka').scrollLeft = 0; document.querySelector('.opis').scrollTop = 0;
  // u samom kliku, jer iPhone inače ne da zvuk
  if (dijelovi.length === 1) $('traka').querySelector('video')?.play().catch(() => {});
}
if (prikaz) {
const zatvori = () => prikaz.close();
$('zatvori').onclick = zatvori;
prikaz.onclick = e => { if (e.target === prikaz) zatvori() };
prikaz.onclose = () => $('traka').replaceChildren();
const listaj = s => $('traka').scrollBy({ left: s * $('traka').clientWidth, behavior: mirno ? 'auto' : 'smooth' });
$('listaj').onclick = e => e.target.dataset.k && listaj(+e.target.dataset.k);
prikaz.onkeydown = e => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s && e.target.tagName !== 'VIDEO') listaj(s) };
}

function slika(o) {
  const img = el('img', { src: o.thumb, alt: '', loading: 'lazy', decoding: 'async' });
  img.onerror = () => img.replaceWith(znak('znak'));
  if (!mirno) img.onload = () => img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease-out' });
  return img;
}
/* dok nema objave: kadar iz naše reklame ili znak */
let red = 0;
const kadar = klasa => klasa === 'stub' ? el('img', { src: `media/kadar${red++ % 4 + 1}.webp`, alt: '', decoding: 'async', width: 520, height: 924 }) : znak('znak');
/* jedna kolona ili fotografija; bez objave vodi na profil */
function polje(klasa, ime, o) {
  if (!o) { const a = el('a', { className: klasa + ' btn' }, kadar(klasa), el('span', { textContent: ime })); a.href = document.querySelector('[data-ig]').href; return a }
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
  const nadji = (lista, uslov) => lista.map(([ime, trazi, izbor]) => {
    const o = objave.find(o => !uzeto.has(o.id) && uslov(o) && trazi.some(t => tagovi(o).has(t)))
      || izbor && objave.find(o => !uzeto.has(o.id) && o.permalink.split('/').includes(izbor));
    if (o) uzeto.add(o.id);
    return [ime, o];
  });
  $('videi')?.replaceChildren(...nadji(VIDEI, o => o.type === 'VIDEO').map(([i, o]) => polje('stub', i, o)));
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
if (radovi) { rasporedi([]); rezerva() }
const slozi = d => {
  if (/^[\w.]+$/.test(d.username || '')) linkovi(d.username);
  if (zid && d.posts.length) puniZid(d.posts);
  if (!radovi) return;
  rasporedi(d.posts); if (d.posts.length) mreza(d.posts); else rezerva();
};
/* zapamćene objave se crtaju odmah: kad se vratiš nazad, stranica je iste visine i ostaneš gdje si bio */
let staro = null;
try { staro = sessionStorage.getItem('objave'); if (staro) slozi(JSON.parse(staro)) } catch { staro = null }
fetch('api/instagram').then(r => r.ok ? r.text() : Promise.reject(r.status)).then(t => {
  if (t === staro) return;
  slozi(JSON.parse(t));
  try { sessionStorage.setItem('objave', t) } catch {}
}).catch(() => {}); // ostaju pločice, sajt radi i bez Instagrama
}
}
