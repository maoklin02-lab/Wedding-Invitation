// Shared helpers for the two Vercel functions (api/page.js and api/og.js):
// reading app.html once, finding the Apps Script URL, and fetching the public "meta" with a timeout + cache.
const fs = require('fs');
const path = require('path');

const APP_HTML = path.join(process.cwd(), 'app.html');
const META_TTL_MS = 60 * 1000;      // same freshness as the page cache

let htmlCache = null;
function readAppHtml() {
  if (htmlCache === null) htmlCache = fs.readFileSync(APP_HTML, 'utf8');
  return htmlCache;
}

// GAS_API_URL (Vercel env var) wins; otherwise read   const API_URL = '...'   from app.html.
function getApiUrl() {
  const m = readAppHtml().match(/const API_URL = '([^']+)'/);
  const url = process.env.GAS_API_URL || (m && m[1]) || '';
  return /^https:\/\/script\.google\.com\//.test(url) ? url : '';
}

const cleanToken = v => String(v == null ? '' : v).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);

// Public origin of this request, always lower-case (the same address a crawler used to reach us).
function originOf(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  return 'https://' + host;
}

const metaCache = new Map();        // token -> { at, meta }
const inflight = new Map();         // token -> Promise (page + card asked at the same moment share ONE Apps Script call)

function requestMeta(apiUrl, token, timeoutMs) {
  return fetch(apiUrl + '?meta=1&token=' + encodeURIComponent(token), { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(meta => {
      if (!meta || typeof meta !== 'object' || meta.ok === false) throw new Error('bad meta');
      if (metaCache.size > 500) metaCache.clear();
      metaCache.set(token, { at: Date.now(), meta });
      return meta;
    });
}

// timeoutMs: the page answers a crawler quickly (it still names the card image when Google is slow);
// the card image may wait longer because it is the last step before the preview is shown.
async function fetchMeta(token, timeoutMs) {
  const apiUrl = getApiUrl();
  if (!apiUrl) return null;
  const hit = metaCache.get(token);
  if (hit && Date.now() - hit.at < META_TTL_MS) return hit.meta;
  let p = inflight.get(token);
  if (!p) {
    p = requestMeta(apiUrl, token, 12000);                 // let the request finish and fill the cache even if a caller stopped waiting
    inflight.set(token, p);
    const done = () => inflight.delete(token);
    p.then(done, done);
  }
  try {
    return await Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('wait over')), timeoutMs || 6000))]);
  } catch (e) {
    return hit ? hit.meta : null;   // serve the last good copy if Google is slow or down
  }
}

module.exports = { readAppHtml, getApiUrl, cleanToken, originOf, fetchMeta };
