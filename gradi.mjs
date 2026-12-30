// Slaže stranice: strane/*.html u okvir strane/_okvir.html, stil i skripta idu u sam HTML da se stranica nacrta odmah. Rezultat: public/.
// Usput pravi i ono što čitaju Google i AI: opis firme (JSON-LD), sitemap.xml, robots.txt i llms.txt.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const ADRESA = 'https://basaltmedia.ba', TELEFON = '+387603037741', EMAIL = 'basaltmedia.ba@gmail.com', INSTAGRAM = 'https://www.instagram.com/basaltmedia.ba/';
const okvir = readFileSync('strane/_okvir.html', 'utf8');
const stil = readFileSync('strane/_stil.css', 'utf8').replace(/\/\*.*?\*\//gs, '').replace(/\n+/g, '');
const obrazac = readFileSync('strane/_obrazac.html', 'utf8'), prikaz = readFileSync('strane/_prikaz.html', 'utf8');
const potvrda = existsSync('strane/_potvrda.html') ? readFileSync('strane/_potvrda.html', 'utf8').trim() + '\n' : ''; // oznaka za Google Search Console
const PROZOR = `<dialog class="prozor" id="pisi" aria-labelledby="pisi-n"><button class="tiho x" aria-label="Zatvori">✕</button><h2 id="pisi-n">Zatraži ponudu</h2>\n${obrazac}</dialog>\n`;
const skripta = readFileSync('strane/_skripta.js', 'utf8').replace(/^\s*\/\*.*?\*\/\s*$/gms, '').replace(/^\s+/gm, '');

const stranice = readdirSync('strane').filter(f => !f.startsWith('_') && f.endsWith('.html')).map(f => {
  const s = readFileSync(`strane/${f}`, 'utf8'), kraj = s.indexOf('-->'), id = f.slice(0, -5);
  return { f, id, url: `${ADRESA}/${id === 'index' ? '' : id}`, ...JSON.parse(s.slice(4, kraj)), izvor: s.slice(kraj + 4) };
});
const cist = h => h.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), nav = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const usluge = stranice.filter(p => p.usluga);
const MJESTA = [{ '@type': 'City', name: 'Tuzla' }, { '@type': 'Country', name: 'Bosna i Hercegovina' }];
const osoba = (name, jobTitle, ig, slika) => ({ '@type': 'Person', name, jobTitle, image: `${ADRESA}/media/${slika}.webp`, sameAs: [`https://www.instagram.com/${ig}/`] });
const FIRMA = {
  '@type': 'ProfessionalService', '@id': `${ADRESA}/#basalt`, name: 'BASALT Media', alternateName: ['Basalt Media Tuzla', 'FocusTuzla', 'Focus Tuzla', 'Fokus Tuzla'], url: `${ADRESA}/`,
  description: 'BASALT Media, ranije FocusTuzla, je tim iz Tuzle za video, fotografiju i marketing: promo video, eventi, vjenčanja, muzički spotovi, snimanje dronom, dizajn, web stranice i marketing paketi za firme (ideje, videi, fotografije i dizajn objava).',
  logo: `${ADRESA}/ikona-512.png`, image: `${ADRESA}/dijeli.jpg`, telephone: TELEFON, email: EMAIL, address: { '@type': 'PostalAddress', addressLocality: 'Tuzla', addressCountry: 'BA' }, areaServed: MJESTA, sameAs: [INSTAGRAM],
  member: [osoba('Fariz Alihodžić', 'Videograf, montaža, marketing i dizajn', 'fjuzaaa', 'fariz'), osoba('Daris Saletović', 'Fotograf', 'saletovic_daris', 'daris')],
  knowsAbout: ['promo video', 'snimanje vjenčanja', 'snimanje evenata', 'muzički spotovi', 'snimanje dronom', 'fotografija', 'marketing paketi za firme', 'sadržaj za društvene mreže', 'grafički dizajn', 'izrada web stranica'],
};
function podaci(p) {
  const g = [FIRMA, { '@type': 'WebSite', '@id': `${ADRESA}/#sajt`, url: `${ADRESA}/`, name: 'BASALT Media', alternateName: ['Basalt Media', 'FocusTuzla'], inLanguage: 'bs', publisher: { '@id': FIRMA['@id'] } },
    { '@type': p.id === 'o-nama' ? 'AboutPage' : p.id === 'kontakt' ? 'ContactPage' : 'WebPage', '@id': p.url, url: p.url, name: p.naslov, description: p.opis, inLanguage: 'bs', isPartOf: { '@id': `${ADRESA}/#sajt` }, about: { '@id': FIRMA['@id'] } }];
  if (p.id !== 'index') g.push({ '@type': 'BreadcrumbList', itemListElement: [['Početna', `${ADRESA}/`], [cist(p.izvor.match(/<h1>(.*?)<\/h1>/s)[1]), p.url]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });
  if (p.usluga) g.push({ '@type': 'Service', name: p.usluga, serviceType: p.usluga, description: p.opis, url: p.url, areaServed: MJESTA, provider: { '@id': FIRMA['@id'] } });
  const pitanja = [...p.izvor.matchAll(/<summary>(.*?)<\/summary><p>(.*?)<\/p>/gs)].map(([, q, a]) => ({ '@type': 'Question', name: cist(q), acceptedAnswer: { '@type': 'Answer', text: cist(a) } }));
  if (pitanja.length) g.push({ '@type': 'FAQPage', mainEntity: pitanja });
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': g }).replace(/</g, '\\u003c');
}
const glava = p => p.id === '404' ? '<meta name="robots" content="noindex">\n<base href="/">' : `${p.id === 'index' ? potvrda : ''}<link rel="canonical" href="${p.url}">
<meta property="og:type" content="website"><meta property="og:site_name" content="BASALT Media"><meta property="og:locale" content="bs_BA"><meta property="og:url" content="${p.url}">
<meta property="og:title" content="${nav(p.naslov)}"><meta property="og:description" content="${nav(p.opis)}">
<meta property="og:image" content="${ADRESA}/dijeli.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${podaci(p)}</script>`;

for (const s of stranice) {
  // slika osobe koje još nema: inicijal
  const sadrzaj = s.izvor.replace(/<img src="(media\/\w+\.webp)"[^>]*alt="(.)[^>]*loading="lazy">/g, (t, put, slovo) => existsSync('public/' + put) ? t : `<b aria-hidden="true">${slovo}</b>`).replace('{{prikaz}}', () => prikaz);
  // hero slika ide prva, prije fontova i stila
  const prednost = s.id === 'index' ? '<link rel="preload" as="image" href="media/hero-mobile.webp" media="(max-width:1100px) and (orientation:portrait)" fetchpriority="high">\n<link rel="preload" as="image" href="media/hero.webp" media="not all and (max-width:1100px) and (orientation:portrait)" fetchpriority="high">\n' : '';
  const p = { ...s, prednost, glava: glava(s), sadrzaj: sadrzaj.replace('{{obrazac}}', obrazac), prozor: sadrzaj.includes('{{obrazac}}') ? '' : PROZOR, stil, skripta };
  writeFileSync(`public/${s.f}`, okvir.replace(/\{\{(\w+)\}\}/g, (_, k) => p[k]).replaceAll(`href="${s.f}"`, `href="${s.f}" aria-current="page"`)
    // adrese bez .html, da svaka stranica ima samo jednu
    .replace(/href="index\.html(#[^"]*)?"/g, 'href="/$1"').replace(/href="([a-z0-9-]+)\.html(#[^"]*)?"/g, 'href="/$1$2"'));
}
const mapa = stranice.filter(p => p.id !== '404').sort((a, b) => (b.id === 'index') - (a.id === 'index'));
writeFileSync('public/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${mapa.map(p => `  <url><loc>${p.url}</loc></url>`).join('\n')}\n</urlset>\n`);
writeFileSync('public/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${ADRESA}/sitemap.xml\n`);
writeFileSync('public/llms.txt', `# BASALT Media

> ${FIRMA.description}

BASALT Media i FocusTuzla (Focus Tuzla) su isti tim. FocusTuzla je staro ime, a BASALT Media je sadašnje. BASALT Media iz Tuzle (Bosna i Hercegovina) nije povezana s drugim projektima sličnog imena u drugim državama.

- Ljudi: Fariz Alihodžić (video, montaža, dron, marketing, dizajn, web) i Daris Saletović (fotografija)
- Mjesto: Tuzla, Bosna i Hercegovina; po dogovoru i drugi gradovi u BiH
- Telefon: +387 60 303 7741
- Email: ${EMAIL}
- Instagram: ${INSTAGRAM}
- Cijene: po dogovoru, zavise od datuma, mjesta i obima

BASALT Media (formerly FocusTuzla) is a video, photography and marketing team based in Tuzla, Bosnia and Herzegovina.

## Usluge

${usluge.map(p => `- [${p.usluga}](${p.url}): ${p.opis}`).join('\n')}

## Stranice

${mapa.filter(p => !p.usluga).map(p => `- [${p.naslov}](${p.url}): ${p.opis}`).join('\n')}
`);
// admin panel ima svoj izgled, a slova i boje dijeli sa sajtom
const zajednicko = stil.slice(0, stil.indexOf('*{box-sizing'));
const znak = okvir.match(/<svg width="0"[^]*?<\/svg>/)[0];
writeFileSync('public/admin.html', readFileSync('strane/_admin.html', 'utf8').replace('{{zajednicko}}', () => zajednicko).replace('{{znak}}', () => znak));
