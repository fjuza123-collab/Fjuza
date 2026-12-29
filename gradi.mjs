// Slaže stranice: strane/*.html u okvir strane/_okvir.html, rezultat ide u public/.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const okvir = readFileSync('strane/_okvir.html', 'utf8');
for (const f of readdirSync('strane').filter(f => !f.startsWith('_') && f.endsWith('.html'))) {
  const s = readFileSync(`strane/${f}`, 'utf8'), kraj = s.indexOf('-->');
  const p = { ...JSON.parse(s.slice(4, kraj)), id: f.slice(0, -5), sadrzaj: s.slice(kraj + 4) };
  const html = okvir.replace(/\{\{(\w+)\}\}/g, (_, k) => p[k]).replaceAll(`href="${f}"`, `href="${f}" aria-current="page"`);
  writeFileSync(`public/${f}`, html);
}
