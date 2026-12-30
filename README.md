# BASALT Media: sajt

Statičan sajt (`public/`) i mali Cloudflare Worker (`src/worker.js`) koji svakih 15 minuta povlači objave s Instagrama.

## Stranice

Tekst stranica je u `strane/` (index, radovi, usluge, marketing, o-nama, kontakt), a zajednički meni i podnožje u `strane/_okvir.html`.
`npm run gradi` ih složi u `public/`. Fajlove `public/*.html` ne mijenjaj ručno. Pri objavi se to radi samo.

Fontovi: Special Gothic Expanded One (naslovi i dugmad), Special Gothic (tekst). Boje su na vrhu `strane/_stil.css`: `--glavna` je dugme, `--istak` naglasak, `--noc` footer, a `--c1` do `--c5` blage nijanse. Admin panel ima svoje, tamne.

## 1. Slike, hero video i kontakt

Ubaci fajlove u `public/media/` (imena su u `public/media/README.txt`).
Video pripremi ovako:

    ffmpeg -i render.mov -an -vf "scale=1920:-2,fps=25" -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart public/media/hero.mp4

Email i telefon su na vrhu `strane/_skripta.js`. Prazno polje se ne prikazuje.

## 2. Instagram token

Treba ti **profesionalni** profil (Creator ili Business): Instagram > Postavke > Vrsta naloga. Profil mora biti javan.

1. Na developers.facebook.com napravi nalog i aplikaciju, pa joj dodaj Instagram (Instagram API).
2. U meniju aplikacije otvori **Instagram > API setup with Instagram business login** (nekad piše samo *Instagram login*).
3. U dijelu **Generate access tokens** klikni **Add account** i dodaj svoj profil kao Instagram Tester.
4. Na instagram.com (u browseru) otvori **Postavke > Website permissions > Tester Invites** i prihvati poziv.
5. Vrati se u aplikaciju, klikni **Generate token**, prijavi se i kopiraj token. Prikaže se samo jednom.
6. Token daj samo Cloudflareu (korak 3 ispod). Ne ide u kod, u GitHub ni u poruke.

Za vlastiti profil je dovoljan Standard Access, pa App Review obično ne treba.
Nazivi u Metinom meniju se povremeno mijenjaju. Token traje 60 dana, a Worker ga sam produžava svake sedmice.
Ako ikad prestane raditi, napravi novi i ponovi `secret put`.

## 3. Objava (Cloudflare)

Bez terminala: dash.cloudflare.com > **Workers & Pages** > Create > GitHub > ovaj repo. Ime mora ostati `basalt-media`.
Zatim Worker > **Settings > Variables and Secrets** > Add > tip **Secret**, ime `IG_TOKEN`, vrijednost je token.

Iz terminala:

    npm install
    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put IG_TOKEN

Domen se dodaje na Cloudflareu: Worker > Settings > Domains & Routes.

## Objava na običnom hostingu (Leftor, cPanel)

Ista stranica radi i bez Cloudflarea: `leftor/` je isti server u PHP-u (7.2+, dodaci `pdo_sqlite` i `curl`).

1. `npm run leftor` složi sve u `leftor-gotovo/` i ispiše **šifru za postavljanje**. Sadržaj ide u `public_html` (i skriveni `.htaccess`).
2. Kad domena i SSL rade, otvori `/postavke`, upiši tu šifru, novu lozinku za `/admin` i Instagram token. Šifra poslije toga ne vrijedi.
3. Lozinka i token se kasnije mijenjaju na istoj adresi, uz trenutnu lozinku.

Leftor to radi i bez ZIP-a: cPanel > **Git Version Control** drži kopiju ovog repoa, pa je nova objava `Update from Remote` i `Deploy HEAD Commit` (`.cpanel.yml`). U `leftor/_sifra.php` je samo hash šifre za postavljanje.

Baza je u folderu `basalt-podaci` pored `public_html`, pa je nova objava ne dira. Ne briši ga: tu su poruke, kalendar i token.
Zaboravljena lozinka: u `basalt-podaci` napravi prazan fajl `reset.txt`, pa `/postavke` opet traži šifru za postavljanje iz zadnjeg paketa.
Objave se osvježavaju same kad neko otvori sajt, najviše jednom u 15 minuta. Slike i video se čuvaju u `media/ig`.

## Google i AI

Naslov i opis za Google su u prvom redu svake stranice u `strane/`. `node gradi.mjs` od toga sam pravi opis firme (JSON-LD), `sitemap.xml`, `robots.txt` i `llms.txt`.
Stranice s poljem `usluga` (npr. `snimanje-vjencanja-tuzla.html`) ciljaju jednu pretragu. Podaci o timu i staro ime FocusTuzla su na vrhu `gradi.mjs`.
Oznaka za Google Search Console ide u `strane/_potvrda.html`, a Bing i ostali čitaju IndexNow ključ iz `public/`.

## Admin panel

Adresa je `tvoj-domen/admin`. Tu stižu poruke iz obrasca, a kalendar je samo za tebe.
Lozinku postavi jednom, na isti način kao Instagram token: tajna `ADMIN_LOZINKA` (Settings > Variables and Secrets, tip **Secret**), ili `npx wrangler secret put ADMIN_LOZINKA`.
Neka ima bar 14 znakova. Ne ide u kod, u GitHub ni u poruke. Kad je promijeniš, svi uređaji se odjave.
Baza za poruke i kalendar napravi se sama pri prvoj objavi.

## Kako objave dolaze na sajt

- **Najnovije**: zadnjih 50 objava, automatski.
- **Video i Foto**: svaka kolona uzima najnoviju objavu s njenim hashtagom u opisu. Dok takve nema, stoji ručno izabrana objava (treće polje u listi).

| Kolona | Hashtagovi |
|---|---|
| Promo video | #promovideo #promo #marketing #reklama |
| Eventi | #vagfest #event #eventi #aftermovie |
| Iz zraka | #dron #drone #dji #izzraka |
| Muzički spotovi | #muzickispot #spot #musicvideo |
| Automobili | #carphotography #auta #automobili #cars |
| Portreti i maturanti | #portret #portreti #portrait #matura #maturanti |
| Eventi (foto) | #vagfest #event #eventi |
| Proizvodi | #proizvod #proizvodi #productphotography #sat #satovi |

Lista se mijenja na vrhu `strane/_skripta.js`. Hajlajti i storije se ne povlače.
Ako Meta ne da video fajl (npr. zaštićena muzika), sajt prikaže sličicu i link na Instagram.
Kad promijeniš korisničko ime na Instagramu, linkovi na sajtu se promijene sami.

## Razvoj

`npm test` pokreće testove, `npm run dev` lokalni sajt. Za lokalni token napravi `.dev.vars` s redom `IG_TOKEN=...`.
