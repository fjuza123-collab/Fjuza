// Slaže sajt za običan hosting (Leftor, cPanel): public/ + leftor/ u leftor-gotovo/. Sadržaj ide u public_html.
// Šifra za postavljanje se napravi nova svaki put i ispiše ovdje; u fajlu je samo njen hash, a vrijedi samo dok lozinka nije postavljena.
import { execFileSync } from 'node:child_process';
import { createHash, randomInt } from 'node:crypto';
import { cpSync, rmSync, writeFileSync } from 'node:fs';
execFileSync('node', ['gradi.mjs']);
const kuda = process.argv[2] || 'leftor-gotovo', ZNAKOVI = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
rmSync(kuda, { recursive: true, force: true });
cpSync('public', kuda, { recursive: true, filter: f => !/(_headers|README\.txt)$/.test(f) });
cpSync('leftor', kuda, { recursive: true });
const sifra = Array.from({ length: 16 }, () => ZNAKOVI[randomInt(ZNAKOVI.length)]).join('');
writeFileSync(`${kuda}/_sifra.php`, `<?php return '${createHash('sha256').update(sifra).digest('hex')}';\n`);
console.log('Šifra za postavljanje:', sifra.match(/.{4}/g).join('-'));
