# Wedding invitation (Vercel + Google Sheet)

```
app.html            page shell (HTML only) - put your Apps Script /exec URL in API_URL (or set GAS_API_URL in Vercel)
public/css/         base.css -> tailwind.css -> overrides.css   (load order matters)
public/js/api.js    google.script.run emulation + admin-key dialog
public/js/app.js    admin dashboard + guest invitation logic
public/img/         gate artwork (was embedded in app.html)
api/page.js         serves app.html with link-preview (Open Graph) tags
api/og.js           builds the preview card image (photo + guest name + date + venue)
lib/meta.js         shared: Apps Script URL, cached meta fetch with timeout
lib/compose.js      card layout (edit text / colours here)
fonts/              Khmer fonts for the card (OFL licensed)
apps-script/Code.gs paste into Extensions > Apps Script of your Google Sheet (NOT uploaded to GitHub)
tailwind.config.js  + src/tailwind.input.css  -> npm run build:css  -> public/css/tailwind.css
```

## Deploy
1. Apps Script: paste `apps-script/Code.gs`, set Script property `ADMIN_KEY` (long random text), run `authorizeAll` once,
   Deploy > Web app (Execute as: Me, Access: Anyone) and copy the `/exec` URL. After changing Code.gs always deploy a **new version**.
2. Put the URL in `app.html` (`const API_URL = '...'`) or in the Vercel environment variable `GAS_API_URL`.
3. Push to GitHub; Vercel deploys. Node 26.x is set in package.json.

## Editing
- **CSS/JS changes:** edit the file, then raise the `?v=` number on its `<link>`/`<script>` line in `app.html` so phones fetch the new copy.
- **New Tailwind classes:** `npm install` once, then `npm run build:css` and commit `public/css/tailwind.css`
  (the page no longer downloads the Tailwind compiler at runtime).
- **Admin:** open the site without `?token=`; a key dialog appears. The key is remembered on that device.
- Heavy libraries (QR, ticket image, Excel import) load only when the admin uses those features - guests never download them.

## Intro screen
Double-door gate by default. Classic envelope: add `&intro=envelope` to a guest link, or set
`const INTRO_STYLE = 'envelope';` at the top of the gate section in `public/js/app.js` (search `INTRO_STYLE`).
Classic gate artwork: add `?gate=classic`, or change `GATE_THEME` the same way.
Gate images live in `public/img/` (`gate-emblem.webp`, `gate-couple.webp` (the small logo above the title; shown at 56-100 px, 360 px source is plenty), `gate-arch.webp`, `gate-kc.webp`, `gate-side.webp`);
replace a file to change it (keep the same size ratio; arch ~800x1860 px with the opening inside 8%-92% of the width).
Tap hint text: search `ចុចទីនេះ` and `Touch here to open` in `public/js/app.js`.

## Themes
Settings > System Theme. **Maroon & Cream** gives a maroon gate and cover with a cream invitation page; the other four themes keep the dark page.
Menu section: Settings > Location, photos & music > Menu, one dish per line as `Khmer | English`.

## Butterfly and door timing
`public/css/overrides.css`, search `--bf-t`: `--bf-t` is how long the butterfly flies (1s to 2s), `--bf-d` is when it takes off.
The doors open the moment it touches them. Raise the `?v=` number on the three CSS links in `app.html` after editing.

## Link preview (Telegram / Messenger / WhatsApp)
`api/page.js` adds the tags, `api/og.js` draws the card. Messenger caches a preview for days: after changing anything, open
https://developers.facebook.com/tools/debug/ , paste the guest link and press "Scrape Again". Use your own domain if Facebook ever warns about `vercel.app` links.

## Programme / KHQR / map
Programme items can have an English line and an icon (admin > Programme; "Auto" picks one from the title).
KHQR: admin > Gift QR codes has USD ($) and KHR (៛) blocks; the invitation shows tabs when both exist. Stored as settings keys
`khqrAcc, khqrNameKhr, khqrTextKhr, khqrImageKhr, khqrAccKhr`. Map: Google Maps with a "tap to use map" cover so the page still scrolls.

## Behaviour notes
- Sizes use a frozen screen height (`--svh`, first inline script in `<head>`) so in-app browsers showing/hiding their bars don't re-scale the cover.
- The cover photo preloads as soon as data arrives; after a tap the gate waits (max ~7 s) with "កំពុងរៀបចំ…" so it never opens on an empty cover.
- Countdown and "Save to calendar" use Cambodia time (`EVENT_TZ = '+07:00'` at the top of `public/js/app.js`).
- Add `?debug=1` to a guest link to show the developer error banner.
