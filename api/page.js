// Serves app.html and adds link-preview (Open Graph) tags so Telegram / WhatsApp /
// Messenger / Facebook show the invitation card with the guest's name.
const crypto = require('crypto');
const { readAppHtml, cleanToken, originOf, fetchMeta } = require('../lib/meta');

const PAGE_META_WAIT_MS = 3500;   // crawlers (Facebook / Messenger) give up quickly - never keep them waiting for a cold Google script

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tag = (k, v) => '<meta property="' + k + '" content="' + esc(v) + '">';

module.exports = async (req, res) => {
  let html;
  try { html = readAppHtml(); }
  catch (e) { return res.status(500).send('app.html is missing from the deployment'); }

  const token = cleanToken(req.query && req.query.token);
  const meta = await fetchMeta(token, PAGE_META_WAIT_MS);

  // Preview tags are ALWAYS sent. When Google Apps Script is too slow to answer (cold start), the page still
  // names the image, and /api/og fetches the data itself with more time - so a crawler never gets a bare page.
  const origin = originOf(req);
  const couple = meta ? [meta.groomName, meta.brideName].filter(Boolean).join(' & ') : '';
  const title = meta && meta.guestName ? 'សូមគោរពអញ្ជើញ ' + meta.guestName : (couple || 'សូមគោរពអញ្ជើញចូលរួមពិធីអាពាហ៍ពិពាហ៍');
  const desc = 'សូមគោរពអញ្ជើញចូលរួមពិធីអាពាហ៍ពិពាហ៍' + (couple ? ' ' + couple : '');
  // the image address changes whenever the photo, name, date or venue changes -> chat apps refresh the preview
  const v = meta ? crypto.createHash('md5').update(JSON.stringify(meta)).digest('hex').slice(0, 8) : '0';
  const img = origin + '/api/og?token=' + encodeURIComponent(token) + '&v=' + v;
  // og:url is the address the person actually received. Facebook/Messenger re-scrape og:url and cache the card under it,
  // so a different (canonical) address would hide a refreshed preview.
  const pageUrl = origin + '/' + (token ? '?token=' + token : '');
  const tags = [
    tag('og:type', 'website'),
    tag('og:site_name', couple || title),
    tag('og:title', title),
    tag('og:description', desc),
    tag('og:url', pageUrl),
    tag('og:locale', 'km_KH'),
    tag('og:image', img),
    tag('og:image:secure_url', img),
    tag('og:image:type', 'image/jpeg'),
    tag('og:image:width', '1200'),
    tag('og:image:height', '630'),
    tag('og:image:alt', title),
    '<meta name="description" content="' + esc(desc) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + esc(title) + '">',
    '<meta name="twitter:description" content="' + esc(desc) + '">',
    '<meta name="twitter:image" content="' + esc(img) + '">'
  ].join('\n');
  // Function replacers: a guest name such as "$&" must not be treated as a replacement pattern.
  // The tags go right after <meta charset> (the very top of the page) and the tab title follows the preview title.
  html = html.replace(/(<meta charset="UTF-8">)/i, (m) => m + '\n' + tags);
  if (token) html = html.replace(/<title>[\s\S]*?<\/title>/i, () => '<title>' + esc(title) + '</title>');   // the admin page keeps its own title

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  // a page built without the guest's data is not kept long, so the next crawler gets the full version
  res.setHeader('Cache-Control', meta ? 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' : 'public, max-age=0, s-maxage=5');
  res.status(200).send(html);
};
