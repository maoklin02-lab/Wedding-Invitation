# What changed and why

## Bugs fixed (root cause -> fix)
| # | Where | Problem | Fix |
|---|-------|---------|-----|
| 1 | api/page.js | `html.replace('</head>', tags)` treats `$&`, `$'`, `` $` `` in the guest name as replacement patterns, so a name like `A $& B` corrupted the page | function replacer |
| 2 | api/page.js, api/og.js | `fetch` to Apps Script had no timeout; a cold start (several seconds) froze the page and the preview image, and every page view called Apps Script twice | 4 s timeout, 60 s in-memory cache, last-good copy on failure (lib/meta.js) |
| 3 | api/og.js | any failure returned a text 500, so Telegram showed no image; photo downloads had no timeout; any URL could be fetched | generic card on failure, 5 s photo timeout, public https/http hosts only, max 4 photos tried |
| 4 | app.js CSV export | guest wishes are public input; a wish beginning with `=`, `+`, `-` or `@` ran as a formula when the admin opened the CSV (formula injection) | leading `'` on text cells; the two duplicated CSV writers were merged into `saveCsv` |
| 5 | app.js countdown / calendar | `new Date('2026-12-20T08:00')` uses the *viewer's* time zone, so guests abroad saw the wrong countdown and a wrong calendar time | `parseEventTime()` fixes the zone to Cambodia (+07:00) |
| 6 | app.js calendar file | `.ics` had no UID / DTSTAMP / DTEND, text was not escaped, the object URL leaked | valid VEVENT, 4 h default length, escaped text, URL revoked |
| 7 | app.js `newToken` | `byte % 36` is biased and only ~31 random bits + a timestamp; guest links are the only protection of the RSVP endpoint | 12 characters, unbiased (rejection sampling). Existing tokens keep working |
| 8 | api.js | `window.prompt` for the admin key is blocked or invisible in many in-app browsers (Telegram on iPhone); HTML error pages from Google crashed with "Unexpected token <"; several parallel requests opened several prompts | proper dialog (one at a time), readable error messages, 90 s timeout |
| 9 | app.html head | red developer banners ("Index file pasted incomplete...") could appear to guests on any harmless error | banners only for the admin (or `?debug=1`) |
| 10 | Code.gs `upsert_` | every save re-applied the text format to every column of the whole sheet (about 10 API calls), making saves slow; a missing `id` wrote a row called "undefined" | format only the written row; id is required; full-sheet case handled |
| 11 | Code.gs guest lookup | every guest visit and every preview crawl read both whole sheets | read the token column only, plus 5-minute settings cache (cleared on save) |
| 12 | Code.gs `checkKey_` | unlimited fast guessing of ADMIN_KEY | constant-time compare, 1 s delay per wrong key |
| 13 | lib/compose.js | `new Date()` in the server's zone could shift the printed date; text blocks could run off the card | date read from the text; vertical clamp |

## Performance
- `app.html` 693 KB -> 125 KB (images, CSS and JS are separate, cacheable files).
- Tailwind CDN compiler (~350 KB JS, runs in the browser) -> prebuilt 34 KB stylesheet.
- Guests no longer download SheetJS (~900 KB), html2canvas and QRCode; they load only when the admin needs them.
- JS libraries and app scripts use `defer`; fonts are preconnected; the gate image is preloaded.

## Structure
HTML / CSS / JS / images / server code / Apps Script are separated; duplicate CSV code and the large diagnostic script were removed.

## Deliberately not changed
- The 21 CSS blocks were moved, in the same order, into `base.css` (before Tailwind) and `overrides.css` (after). Merging or rewriting them
  needs visual testing on a phone, so the cascade was kept exactly as it was.
- `app.js` still uses global functions and inline `onclick`; converting it to modules is a larger project.

## Second pass
| # | Where | Problem | Fix |
|---|-------|---------|-----|
| 14 | public/img, app.js | the gate asked for `/img/gate-couple.webp` but the file was saved as `gate-logo.webp.webp` (double extension), so the logo never loaded from the right URL; at 700x816 / 127 KB it was also far larger than needed | renamed to `gate-couple.webp`, resized to 360 px wide (62 KB); `onerror` removes the image instead of showing a broken icon |
| 15 | overrides.css | gate logo was up to 36 % of the width (about 173 px) | now 56-100 px (`.gt-couple`, 3 rules) |
| 16 | app.js | `reportError` replaced the browser's built-in `window.reportError` | renamed `showErrorBanner` |
| 17 | app.js | a guest whose page failed to load saw a blank page and a toast that disappears | message with a retry link |
| 18 | app.js | the scroll handler did DOM lookups and read `scrollHeight` on every event; both clocks ticked while the tab was hidden; guest RSVP re-rendered the hidden admin table | one update per frame, timers skip hidden tabs, render only in admin mode |
| 19 | Code.gs `deleteByIds_` | bulk delete called `deleteRow` once per row (slow, easy to hit the time limit) | one `deleteRows` per run of neighbouring rows; accepts a single id |
| 20 | Code.gs `importGuests` | rows without `id` were written but hidden by `readSheet_` | id and token are filled in on the server if missing |
| 21 | api/og.js | a redirect could lead the server to an internal address; large files were downloaded before the size check | final URL is checked too; `content-length` checked first |
| 22 | app.html | unused Cormorant Garamond font request | removed; asset `?v=` raised (the repeated `.kb-*` rules in overrides.css stay as they were, the gold ornaments depend on them) |

## Third pass (map, venue emblem, gate size)
| # | Where | Problem | Fix |
|---|-------|---------|-----|
| 23 | app.js, app.html, overrides.css | embedded Google map on the guest page showed the wrong place and needed extra server code | removed the embedded map and its helper code (`api/resolve-map.js`, `lib/mapcoords.js`, `.mapw` styles). The page keeps the buttons: copy location, open Google Maps (your saved link, or a search for the venue name) and save to calendar |
| 24 | app.js, app.html | decorative lotus above the venue pin | removed (guest page and admin preview) |
| 25 | overrides.css | gate divider and English names too large | `.gt-div` 44 % / max 170 px, `.gt-en` .8-1.05 rem |
| 26 | app.html, public/ | no favicon, so browsers showed a globe | `public/favicon.ico`, `img/favicon-32.png`, `img/apple-touch-icon.png` (made from the LR crest) and the `<link>` tags |

| 27 | app.js `kitUri` | ornaments (divider, lotus, crest) are SVGs used as images, which cannot see the page CSS, so lines were invisible and shapes black | the style now travels inside each SVG; lines use a plain gold colour because a gradient stroke disappears on straight lines |
| 28 | api/page.js, lib/meta.js | if Apps Script did not answer within 4 s (cold start) the page was sent with no preview tags at all, and that bare page was cached for a minute | tags are always sent (generic title, image address included, `/api/og` loads the data itself); wait time raised to 6 s; a page built without data is cached only 5 s; added `og:site_name`, `og:image:secure_url` and a description |

## Fourth pass (Messenger preview, butterfly timing)
| # | Where | Problem | Fix |
|---|-------|---------|-----|
| 29 | api/page.js | Messenger / Facebook wait only a few seconds. The page waited up to 6 s for a cold Apps Script before answering, and the preview tags sat at the very end of `<head>` | the page waits at most 3.5 s (the card image still loads its own data); tags are inserted right after `<meta charset>` |
| 30 | api/page.js | `og:url` was rebuilt from the request, with the host in whatever case the crawler sent (`wedding-LR.vercel.app`). Facebook re-scrapes `og:url` and caches the card under it, so a differently-cased host meant a stale or missing preview | host is lower-cased (`originOf()` in lib/meta.js); `og:url` is the exact address that was shared; added `og:locale`, `og:image:alt`, `twitter:description`; the tab title follows the guest preview title (admin page keeps its own) |
| 31 | api/og.js | the card could take 10+ s on the first request (meta wait, then up to four sequential 5 s photo downloads of a 1600 px Drive thumbnail, then a saliency crop). Messenger drops an image that is slow, and remembers that | Drive thumbnails are fetched at 900 px, one photo budget of 6 s in total, the downloaded photo and the finished card are cached in memory (all guests share the same couple photo), the cropped photo panel is reused, faster JPEG encoding. Measured locally: cold 0.1 s, warm 1 ms |
| 32 | api/og.js | any error returned a text 500, which Messenger / Facebook cache as "no image" | a plain card is returned instead; a card built without data or photo is cached for only 60 s |
| 33 | lib/meta.js | page and card each called Apps Script separately, and a caller that stopped waiting cancelled the request | one shared in-flight request per token that always finishes and fills the cache; failed or malformed answers are not cached |
| 34 | app.js `shareLive` | "Messenger" button used `window.open('fb-messenger://...')`: blank tab on iPhone, nothing on a computer | phones open the app directly; computers copy the link |
| 35 | api.js | an exception inside a success handler was passed to the failure handler (wrong "server failed" message for a page bug) | `then(success, failure)`; errors in a handler are logged |
| 36 | app.js | dead code: `liveBg()`, `saveKhqrSettings()` | removed |
| 37 | overrides.css | the butterfly took 2.6 s to start and 4 s to fly, so the doors started opening 5.5 s after the cover appeared (about 8 s after the tap) | two variables on `#live-cover`: `--bf-t` (flight length, now 2s) and `--bf-d` (take-off, now 1.2s). Doors, knob flash and door removal are calculated from them. Doors now open 2.6 s after the cover starts and are gone at 3.9 s. Set `--bf-t:1s` for a 1-second flight |

**If Messenger already showed a bad preview for a link:** Facebook remembers it for days. Open https://developers.facebook.com/tools/debug/ , paste the guest link and press "Scrape Again". Links that were never shared before are not affected.

## Fifth pass (uploadable gate logo)
| # | Where | Change |
|---|-------|--------|
| 38 | Settings tab, `app.js`, `app.html` | New field "ឡូហ្គោមុខសំបុត្រ / Gate logo (PNG)" in the location/photos block. The PNG is shrunk in the browser to at most 600 px **without a white background** (transparency is kept), uploaded to Drive like the other photos, and saved as the setting `gateLogo`. A checkerboard preview shows the transparency; the remove button goes back to the built-in emblem (`/img/gate-couple.webp`). |
| 39 | `renderGate()` | the gold crest above the title on the opening screen (`.gt-couple`, default `/img/gate-couple.webp`) uses `gateLogo` when it is set. (v9 wrongly applied it to the green wax seal; fixed in v10. The seal is not uploadable.) Load order for a Drive file: `lh3...=w600-rp` (PNG) -> Drive thumbnail -> `uc?export=view`; if all fail the built-in emblem is shown, so the gate is never empty. No change in `Code.gs` (settings are saved and sent to guests as they are). |

The logo after the doors open (small crest on the cover) is still the built-in SVG crest.

## Sixth pass (Live Invitation: Maroon & Cream theme, date block, menu)
| # | Where | Change |
|---|-------|--------|
| 40 | `app.js` PALETTES / `applyPalette` | new theme **Maroon & Cream** (`maroon-cream`, both theme dropdowns). Palettes may now set `page` (page background), `ink` (text) and `light:true`, which adds the class `lt` to `<html>`. The four existing themes are unchanged (page = deep, ink = cream). |
| 41 | `overrides.css` (`html.lt ...`) | cream page, maroon headings, ivory panels with gold borders, gold buttons, cream programme cards, maroon cover and RSVP, and a maroon + gold frame with corner ornaments that appears once the cover is scrolled past (`#lt-frame`). |
| 42 | `public/img` | `gate-arch-maroon.webp` and `gate-emblem-maroon.webp`: the green velvet and green wax seal recoloured to maroon (gold untouched); used only in this theme. |
| 43 | `renderLive()` | big date block (month - day - year, with time) in the invitation card, for every theme. |
| 44 | `renderLive()`, Settings | new **Menu** section (`menuHtml`) shown between the countdown and the programme; the admin types one dish per line as `Khmer | English` (setting `menu`). Empty = no section. |
| 45 | `base.css` rule hiding `.max-w-xl` children | the thank-you ending (candles, "សូមអរគុណ", share buttons) was always hidden by this rule. It now shows (`overrides.css`, last block). The "Design inspired by" credit line stays hidden. |
| 46 | `app.js` gate logo | **correction to #39:** the uploadable PNG replaces the gold crest above the title (`.gt-couple`), not the wax seal. |

Not copied from the reference site: its artwork, its handle, and its preview control bar.
