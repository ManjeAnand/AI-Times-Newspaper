/* AI TIMES local news API — Node 18+; server-side RSS avoids browser CORS. */
const http = require('node:http');
const { URL } = require('node:url');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 6000;

const CATEGORIES = [
  { name: 'OpenAI', queries: ['OpenAI ChatGPT GPT model', 'OpenAI company product announcement'] },
  { name: 'Anthropic', queries: ['Anthropic Claude AI model', 'Anthropic company research announcement'] },
  { name: 'Google', queries: ['Google Gemini AI DeepMind', 'Google AI model product announcement'] },
  { name: 'AI Industry', queries: ['artificial intelligence industry startups funding regulation chips', 'AI companies business policy data centers'] },
  { name: 'Research', queries: ['artificial intelligence research machine learning paper', 'AI research arXiv science study'] }
];

let cache = { expiresAt: 0, payload: null };
let inFlight = null;

function xmlDecode(value = '') {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
function tag(block, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
  return match ? xmlDecode(match[1]) : '';
}
function parseRss(xml, category) {
  const items = [];
  const blocks = xml.match(/<(?:item|entry)(?:\s[^>]*)?>[\s\S]*?<\/(?:item|entry)>/gi) || [];
  for (const block of blocks) {
    const title = tag(block, 'title');
    let link = tag(block, 'link');
    if (!link) {
      const href = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
      link = href ? xmlDecode(href[1]) : '';
    }
    const date = tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated');
    const description = tag(block, 'description') || tag(block, 'summary') || tag(block, 'content');
    const source = tag(block, 'source') || tag(block, 'author') || 'News publisher';
    if (!title || !/^https?:\/\//i.test(link)) continue;
    items.push({ title, link, date, summary: description.slice(0, 650), publisher: source, category });
  }
  return items;
}
function googleUrl(query) {
  const params = new URLSearchParams({ q: `${query} when:7d`, hl: 'en-IN', gl: 'IN', ceid: 'IN:en' });
  return `https://news.google.com/rss/search?${params}`;
}
function bingUrl(query) {
  const params = new URLSearchParams({ q: query, format: 'rss', setlang: 'en-IN' });
  return `https://www.bing.com/news/search?${params}`;
}
async function fetchText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'user-agent': 'AITimesDaily/1.0 (+local news reader)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }
    });
    if (!response.ok) throw new Error(`upstream HTTP ${response.status}`);
    const body = await response.text();
    if (!body || (!body.includes('<rss') && !body.includes('<feed') && !body.includes('<channel'))) {
      throw new Error('upstream did not return RSS/Atom XML');
    }
    return body;
  } finally { clearTimeout(timer); }
}
async function fetchOne(url, category) {
  const xml = await fetchText(url);
  return parseRss(xml, category);
}
function dedupe(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = item.link || item.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  });
}
async function loadCategory(category) {
  const googleResults = await Promise.allSettled(category.queries.map(q => fetchOne(googleUrl(q), category.name)));
  let items = googleResults.flatMap(r => r.status === 'fulfilled' ? r.value : []);
  let providers = googleResults.filter(r => r.status === 'fulfilled').length;
  let errors = googleResults.filter(r => r.status === 'rejected').map(r => String(r.reason?.message || r.reason));
  // Bing is an independent RSS fallback, used when Google News is unavailable/empty.
  if (!items.length) {
    const fallback = await Promise.allSettled(category.queries.slice(0, 1).map(q => fetchOne(bingUrl(q), category.name)));
    items = fallback.flatMap(r => r.status === 'fulfilled' ? r.value : []);
    providers += fallback.filter(r => r.status === 'fulfilled').length;
    errors.push(...fallback.filter(r => r.status === 'rejected').map(r => String(r.reason?.message || r.reason)));
  }
  return { name: category.name, items: dedupe(items), ok: items.length > 0 || providers > 0, errors };
}
async function collectNews(force = false) {
  if (!force && cache.payload && Date.now() < cache.expiresAt) return cache.payload;
  if (inFlight) return inFlight;
  inFlight = (async () => {
    const results = await Promise.all(CATEGORIES.map(loadCategory));
    const stories = dedupe(results.flatMap(r => r.items)).sort((a, b) => {
      const da = Date.parse(a.date) || 0, db = Date.parse(b.date) || 0;
      return db - da;
    });
    const payload = {
      generatedAt: new Date().toISOString(),
      cachedForSeconds: CACHE_TTL_MS / 1000,
      total: stories.length,
      categories: results.map(r => ({ name: r.name, count: r.items.length, ok: r.ok, errors: r.errors })),
      stories
    };
    if (stories.length) { cache = { payload, expiresAt: Date.now() + CACHE_TTL_MS }; }
    return payload;
  })();
  try { return await inFlight; } finally { inFlight = null; }
}
function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(body));
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' }); return res.end(); }
  if (url.pathname === '/api/health') return send(res, 200, { ok: true, service: 'AI Times news API', node: process.version });
  if (url.pathname === '/api/news' && req.method === 'GET') {
    try {
      const payload = await collectNews(url.searchParams.get('refresh') === '1');
      return send(res, 200, payload);
    } catch (error) { return send(res, 502, { error: 'News providers could not be reached.', detail: String(error.message || error) }); }
  }
  if (url.pathname === '/' || url.pathname === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(require('node:fs').readFileSync(require('node:path').join(__dirname, 'index.html')));
  }
  const path = require('node:path');
  const fs = require('node:fs');
  const safe = path.normalize(path.join(__dirname, decodeURIComponent(url.pathname)));
  if (!safe.startsWith(__dirname)) return send(res, 403, { error: 'Forbidden' });
  if (fs.existsSync(safe) && fs.statSync(safe).isFile()) {
    const type = safe.endsWith('.js') ? 'text/javascript' : safe.endsWith('.css') ? 'text/css' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': `${type}; charset=utf-8` }); return res.end(fs.readFileSync(safe));
  }
  send(res, 404, { error: 'Not found' });
});
server.listen(PORT, HOST, () => console.log(`AI Times running at http://${HOST}:${PORT}\nOpen this address in your browser (not Live Server).`));
