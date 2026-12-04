const cheerio = require('cheerio');
const dns = require('dns').promises;
const db = require('./db');

// Block links that point inside your own network.
async function safe(u) {
  const url = new URL(u);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Only http and https links work');
  const { address } = await dns.lookup(url.hostname);
  if (/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(address) || address === '::1' || /^f[cd]/i.test(address))
    throw new Error('That address is blocked');
  return url;
}

async function get(u) {
  let url = await safe(u);
  let r;
  for (let i = 0; i < 4; i++) {
    r = await fetch(url, { headers: { 'user-agent': 'PSMAppBot/1.0' }, signal: AbortSignal.timeout(20000), redirect: 'manual' });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) url = await safe(new URL(r.headers.get('location'), url).href);
    else break;
  }
  if (!r.ok) throw new Error('Page answered ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 15e6) throw new Error('File is over 15 MB');
  if ((r.headers.get('content-type') || '').includes('pdf') || url.pathname.toLowerCase().endsWith('.pdf'))
    return { text: (await require('pdf-parse')(buf)).text.replace(/\s+/g, ' '), links: [] };
  const $ = cheerio.load(buf.toString('utf8'));
  const links = $('a[href]').map((_, a) => { try { return new URL($(a).attr('href'), url).href.split('#')[0]; } catch { return null; } }).get().filter(Boolean);
  $('script,style,nav,footer,noscript,svg,iframe,form').remove();
  return { text: ($('main').text() || $('body').text()).replace(/\s+/g, ' ').trim(), links };
}

function chunk(text, size = 900) {
  const out = [];
  let i = 0;
  while (i < text.length) {
    let end = Math.min(i + size, text.length);
    if (end < text.length) { const sp = text.lastIndexOf(' ', end); if (sp > i + 400) end = sp; }
    out.push(text.slice(i, end).trim());
    i = end;
  }
  return out.filter((c) => c.length > 40);
}

async function ingest(src, { crawl = false, maxPages = 15 } = {}) {
  db.prepare('delete from chunks where source_id=?').run(src.id);
  const add = db.prepare('insert into chunks(source_id,topic,url,text,org_id,public) values(?,?,?,?,?,?)');
  const seen = new Set();
  const queue = [src.url];
  const origin = new URL(src.url).origin;
  let pages = 0;
  try {
    while (queue.length && pages < (crawl ? maxPages : 1)) {
      const u = queue.shift();
      if (seen.has(u)) continue;
      seen.add(u);
      try {
        const { text, links } = await get(u);
        db.transaction(() => chunk(text).forEach((c) => add.run(src.id, src.topic, u, c, src.org_id, src.public)))();
        pages++;
        if (crawl) links.filter((l) => l.startsWith(origin) && !seen.has(l) && !/\.(jpe?g|png|gif|webp|zip|mp4|css|js)$/i.test(l)).forEach((l) => queue.push(l));
      } catch (e) { if (u === src.url) throw e; }
    }
    db.prepare('update sources set status=?, pages=?, updated_at=? where id=?').run('ok', pages, Date.now(), src.id);
  } catch (e) {
    db.prepare('update sources set status=?, updated_at=? where id=?').run('Failed: ' + e.message, Date.now(), src.id);
  }
}

function addText(src, text) {
  const add = db.prepare('insert into chunks(source_id,topic,url,text,org_id,public) values(?,?,?,?,?,?)');
  db.transaction(() => chunk(text).forEach((c) => add.run(src.id, src.topic, null, c, src.org_id, src.public)))();
}

const STOP = new Set('the and for with from this that what how can you your are was were have has about tell please give does'.split(' '));
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2 && !STOP.has(w));

// Simple keyword ranking (TF-IDF). Fine for thousands of chunks.
// orgId: one business only. publicOnly: only what owners marked public (all businesses).
function search(query, { topic, orgId, publicOnly, k = 5 } = {}) {
  const where = [];
  const args = [];
  if (orgId) { where.push('c.org_id=?'); args.push(orgId); }
  if (publicOnly) where.push('c.public=1');
  if (topic) { where.push('c.topic=?'); args.push(topic); }
  const rows = db.prepare(`select c.*, o.name org_name from chunks c left join orgs o on o.id=c.org_id ${where.length ? 'where ' + where.join(' and ') : ''}`).all(...args);
  const q = [...new Set(words(query))];
  const df = {};
  const docs = rows.map((r) => {
    const tf = {};
    words(r.text).forEach((w) => (tf[w] = (tf[w] || 0) + 1));
    Object.keys(tf).forEach((w) => (df[w] = (df[w] || 0) + 1));
    return { r, tf };
  });
  const N = docs.length || 1;
  const ranked = docs
    .map((d) => ({ ...d.r, score: q.reduce((s, t) => s + (d.tf[t] ? (1 + Math.log(d.tf[t])) * Math.log(1 + N / df[t]) : 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
  if (!ranked.length && topic) return rows.slice(0, 3); // "tell me more" inside a chosen topic
  return ranked;
}

module.exports = { ingest, addText, search };
