// Slaže stranice: strane/*.html u okvir strane/_okvir.html, stil i skripta idu u sam HTML da se stranica nacrta odmah. Rezultat: public/.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
const okvir = readFileSync('strane/_okvir.html', 'utf8');
const stil = readFileSync('strane/_stil.css', 'utf8').replace(/\/\*.*?\*\//gs, '').replace(/\n+/g, '');
const skripta = readFileSync('strane/_skripta.js', 'utf8').replace(/^\s*\/\*.*?\*\/\s*$/gms, '').replace(/^\s+/gm, '');
for (const f of readdirSync('strane').filter(f => !f.startsWith('_') && f.endsWith('.html'))) {
  const s = readFileSync(`strane/${f}`, 'utf8'), kraj = s.indexOf('-->');
  // slika osobe koje još nema: inicijal
  const sadrzaj = s.slice(kraj + 4).replace(/<img src="(media\/\w+\.webp)"[^>]*alt="(.)[^>]*loading="lazy">/g, (t, put, slovo) => existsSync('public/' + put) ? t : `<b aria-hidden="true">${slovo}</b>`);
  const p = { ...JSON.parse(s.slice(4, kraj)), id: f.slice(0, -5), sadrzaj, stil, skripta };
  writeFileSync(`public/${f}`, okvir.replace(/\{\{(\w+)\}\}/g, (_, k) => p[k]).replaceAll(`href="${f}"`, `href="${f}" aria-current="page"`));
}
