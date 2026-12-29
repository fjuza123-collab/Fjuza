# BASALT Media: sajt

Statičan sajt (`public/`) i mali Cloudflare Worker (`src/worker.js`) koji svakih 15 minuta povlači objave s Instagrama.

## 1. Slike i hero video

Ubaci fajlove u `public/media/` (imena su u `public/media/README.txt`). Dok nema `hero.mp4`, stoji nacrtani objektiv.
Video pripremi ovako:

    ffmpeg -i render.mov -an -vf "scale=1920:-2,fps=25" -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart public/media/hero.mp4

Email i telefon upiši na vrhu `public/site.js`. Prazno polje se ne prikazuje.

## 2. Instagram token

Treba ti **profesionalni** profil (Creator ili Business): Instagram > Postavke > Vrsta naloga.

1. Na developers.facebook.com napravi nalog i aplikaciju, pa joj dodaj Instagram.
2. U meniju aplikacije otvori **Instagram > API setup with Instagram business login**.
3. Dodaj svoj Instagram nalog i klikni **Generate token** pored njega. Prijavi se i kopiraj token.
4. Token daj samo Cloudflareu (korak 3 ispod). Ne ide u kod, u GitHub ni u poruke.

Nazivi u Metinom meniju se povremeno mijenjaju. Token traje 60 dana, a Worker ga sam produžava svake sedmice.
Ako ikad prestane raditi, napravi novi i ponovi `secret put`.

## 3. Objava (Cloudflare)

    npm install
    npx wrangler login
    npx wrangler deploy
    npx wrangler secret put IG_TOKEN

Domen se dodaje na Cloudflareu: Worker > Settings > Domains & Routes.

## Kako objave dolaze na sajt

- **Najnovije**: zadnjih 50 objava, automatski.
- **Video i Foto**: svaka kolona uzima najnoviju objavu s njenim hashtagom u opisu.

| Kolona | Hashtagovi |
|---|---|
| Promo video | #promovideo #promo #marketing #reklama |
| VAG Fest i eventi | #vagfest #event #eventi #aftermovie |
| Iz zraka | #dron #drone #dji #izzraka |
| Muzički spotovi | #muzickispot #spot #musicvideo |
| Automobili | #carphotography #auta #automobili #cars |
| Portreti i maturanti | #portret #portreti #portrait #matura #maturanti |
| Eventi (foto) | #vagfest #event #eventi |
| Proizvodi | #proizvod #proizvodi #productphotography #sat #satovi |

Lista se mijenja na vrhu `public/site.js`. Hajlajti i storije se ne povlače.
Ako Meta ne da video fajl (npr. zaštićena muzika), sajt prikaže sličicu i link na Instagram.
Kad promijeniš korisničko ime na Instagramu, linkovi na sajtu se promijene sami.

## Razvoj

`npm test` pokreće testove, `npm run dev` lokalni sajt. Za lokalni token napravi `.dev.vars` s redom `IG_TOKEN=...`.
