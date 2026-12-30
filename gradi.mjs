// Slaže stranice: strane/*.html u okvir strane/_okvir.html, stil i skripta idu u sam HTML da se stranica nacrta odmah. Rezultat: public/.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const okvir = readFileSync('strane/_okvir.html', 'utf8');
const stil = readFileSync('strane/_stil.css', 'utf8').replace(/\/\*.*?\*\//gs, '').replace(/\n+/g, '');
const obrazac = readFileSync('strane/_obrazac.html', 'utf8');
const PROZOR = `<dialog class="prozor" id="pisi" aria-labelledby="pisi-n"><button class="tiho x" aria-label="Zatvori">✕</button><h2 id="pisi-n">Zatraži ponudu</h2>\n${obrazac}</dialog>\n`;
const skripta = readFileSync('strane/_skripta.js', 'utf8').replace(/^\s*\/\*.*?\*\/\s*$/gms, '').replace(/^\s+/gm, '');
for (const f of readdirSync('strane').filter(f => !f.startsWith('_') && f.endsWith('.html'))) {
  const s = readFileSync(`strane/${f}`, 'utf8'), kraj = s.indexOf('-->');
  // slika osobe koje još nema: inicijal
  const sadrzaj = s.slice(kraj + 4).replace(/<img src="(media\/\w+\.webp)"[^>]*alt="(.)[^>]*loading="lazy">/g, (t, put, slovo) => existsSync('public/' + put) ? t : `<b aria-hidden="true">${slovo}</b>`);
  // hero slika ide prva, prije fontova i stila
  const prednost = f === 'index.html' ? '<link rel="preload" as="image" href="media/hero-mobile.webp" media="(max-width:1100px) and (orientation:portrait)" fetchpriority="high">\n<link rel="preload" as="image" href="media/hero.webp" media="not all and (max-width:1100px) and (orientation:portrait)" fetchpriority="high">\n' : '';
  const p = { prednost, ...JSON.parse(s.slice(4, kraj)), id: f.slice(0, -5), sadrzaj: sadrzaj.replace('{{obrazac}}', obrazac), prozor: sadrzaj.includes('{{obrazac}}') ? '' : PROZOR, stil, skripta };
  writeFileSync(`public/${f}`, okvir.replace(/\{\{(\w+)\}\}/g, (_, k) => p[k]).replaceAll(`href="${f}"`, `href="${f}" aria-current="page"`));
}
// admin panel ima svoj izgled, a slova i boje dijeli sa sajtom
const zajednicko = stil.slice(0, stil.indexOf('*{box-sizing'));
const znak = okvir.match(/<svg width="0"[^]*?<\/svg>/)[0];
writeFileSync('public/admin.html', readFileSync('strane/_admin.html', 'utf8').replace('{{zajednicko}}', () => zajednicko).replace('{{znak}}', () => znak));
