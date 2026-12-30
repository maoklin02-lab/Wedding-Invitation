// Generates the link-preview card for a guest: couple photo (left) + invitation text with the
// guest's name, date and venue (right). Telegram / WhatsApp / Messenger fetch this image.
// Messenger/Facebook stop waiting after a few seconds, so everything here is time-boxed and cached.
const crypto = require('crypto');
const { compose } = require('../lib/compose');
const { cleanToken, fetchMeta } = require('../lib/meta');

const CARD_META_WAIT_MS = 6000;
const PHOTO_TIMEOUT_MS = 3500;
const TOTAL_PHOTO_BUDGET_MS = 6000;   // after this the card is made without a photo rather than not at all
const MAX_PHOTO_BYTES = 15 * 1000 * 1000;
const MAX_CANDIDATES = 4;
const CACHE_MS = 10 * 60 * 1000;

function candidates(meta) {
  const out = [meta.previewPhoto, meta.cardPhoto];
  try {
    const arr = JSON.parse(meta.cardPhotos);
    if (Array.isArray(arr)) arr.forEach(x => out.push(typeof x === 'string' ? x : (x && x.url)));
  } catch (e) { if (meta.cardPhotos) String(meta.cardPhotos).split(/[\s,]+/).forEach(x => out.push(x)); }
  out.push(meta.photoCover);
  const seen = new Set();
  return out
    .filter(u => typeof u === 'string' && /^(https?:|data:image\/)/i.test(u.trim()))
    .map(u => smaller(u.trim()))
    .filter(u => !seen.has(u) && seen.add(u))
    .slice(0, MAX_CANDIDATES);
}

// The card shows the photo at ~690 px, so a 1600 px Drive thumbnail only slows the download down.
function smaller(u) {
  return /^https:\/\/drive\.google\.com\/thumbnail\?/i.test(u) ? u.replace(/([?&]sz=)w\d+/i, '$1w900') : u;
}

// Photos come from the admin's settings, but never let the server fetch internal addresses.
function isPublicUrl(u) {
  try {
    const { protocol, hostname } = new URL(u);
    if (!/^https?:$/.test(protocol)) return false;
    return !/^(localhost|127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|.*\.internal$|.*\.local$)/i.test(hostname);
  } catch (e) { return false; }
}

// Every guest shares the same couple photo, so the downloaded picture is kept for a while.
const photoCache = new Map();   // url -> { at, buf }
async function downloadPhoto(u, timeoutMs) {
  const hit = photoCache.get(u);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.buf;
  if (u.startsWith('data:')) {
    const mm = u.match(/^data:image\/[\w.+-]+;base64,(.+)$/);
    return mm ? Buffer.from(mm[1], 'base64') : null;
  }
  if (!isPublicUrl(u)) return null;
  const r = await fetch(u, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(timeoutMs) });
  const type = r.headers.get('content-type') || '';
  if (!r.ok || !/^image\//i.test(type)) return null;
  if (!isPublicUrl(r.url)) return null;                                   // a redirect must not lead to an internal address
  if (Number(r.headers.get('content-length')) > MAX_PHOTO_BYTES) return null;   // skip before downloading
  const buf = Buffer.from(await r.arrayBuffer());
  if (!buf.length || buf.length >= MAX_PHOTO_BYTES) return null;
  if (photoCache.size >= 8) photoCache.clear();
  photoCache.set(u, { at: Date.now(), buf });
  return buf;
}

async function loadPhoto(meta) {
  const started = Date.now();
  for (const u of candidates(meta)) {
    const left = TOTAL_PHOTO_BUDGET_MS - (Date.now() - started);
    if (left < 500) break;
    try {
      const buf = await downloadPhoto(u, Math.min(PHOTO_TIMEOUT_MS, left));
      if (buf) return buf;
    } catch (e) { /* try the next photo */ }
  }
  return null;
}

const cardCache = new Map();   // key -> { at, jpg }
const cardKey = meta => crypto.createHash('md5').update(JSON.stringify(meta)).digest('hex');

async function sendCard(res, jpg, maxAge) {
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Content-Length', String(jpg.length));
  res.setHeader('Cache-Control', 'public, max-age=' + maxAge + ', s-maxage=' + maxAge);
  return res.status(200).end(jpg);
}

module.exports = async (req, res) => {
  try {
    const token = cleanToken(req.query && req.query.token);
    const meta = await fetchMeta(token, CARD_META_WAIT_MS);
    const key = meta ? cardKey(meta) : '';
    const hit = key && cardCache.get(key);
    if (hit && Date.now() - hit.at < CACHE_MS) return sendCard(res, hit.jpg, 86400);

    const photo = meta ? await loadPhoto(meta) : null;
    // If the backend is unreachable we still return a valid (generic) card instead of a broken image.
    const jpg = await compose(photo, meta || {});
    // A card made without its data (or without the photo) is kept only briefly so the next request can do better.
    const complete = !!meta && (!!photo || !candidates(meta).length);
    if (complete) { if (cardCache.size >= 40) cardCache.clear(); cardCache.set(key, { at: Date.now(), jpg }); }
    return sendCard(res, jpg, complete ? 86400 : 60);
  } catch (e) {
    // Last resort: a plain card. A text error would make Messenger / Facebook remember "no image".
    try { return sendCard(res, await compose(null, {}), 30); }
    catch (e2) { res.status(500).send('Preview error: ' + (e && e.message)); }
  }
};
