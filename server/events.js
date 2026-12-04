// Expos, summits, conventions and meetings found in the knowledge vault.
const db = require('./db');
const { call } = require('./llm');

const DAY = 864e5;
const KINDS = ['expo', 'summit', 'convention', 'conference', 'meeting', 'other'];
const day = (ms) => new Date(ms).toISOString().slice(0, 10);

function status(e, now = Date.now()) {
  if (!e.starts_at) return 'Date to be announced';
  if (e.starts_at > now) return 'Upcoming';
  return (e.ends_at || e.starts_at + DAY) >= now ? 'Happening now' : 'Ended';
}
const decorate = (rows) => rows.map((e) => ({ ...e, status: status(e) }));
const RANK = { 'Happening now': 0, Upcoming: 1, 'Date to be announced': 2, Ended: 3 };
const byDate = (a, b) => RANK[a.status] - RANK[b.status] || (a.status === 'Ended' ? b.starts_at - a.starts_at : (a.starts_at || 0) - (b.starts_at || 0));

const STOP = new Set('the and for are all any what which when where going coming upcoming recent near event events happening'.split(' '));
const terms = (q) => [...new Set((String(q).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, '')))];

// Personal accounts see public events. Business accounts also see their own private ones.
function search({ q = '', scope, kind, when = 'recent', orgId, userId, limit = 40, loose = false } = {}) {
  const where = [orgId ? '(e.org_id=? or e.public=1)' : 'e.public=1'];
  const args = [userId || 0];
  if (orgId) args.push(orgId);
  if (scope) { where.push('e.scope=?'); args.push(scope); }
  if (kind) { where.push('e.kind=?'); args.push(kind); }
  where.push('(e.starts_at is null or coalesce(e.ends_at, e.starts_at + 86400000) >= ?)');
  args.push(Date.now() - (when === 'upcoming' ? 0 : 30 * DAY)); // "recent" also shows the last 30 days
  const rows = decorate(db.prepare(
    `select e.*, o.name org_name, (select 1 from favorites f where f.user_id=? and f.event_id=e.id) fav
     from events e left join orgs o on o.id=e.org_id where ${where.join(' and ')}`).all(...args));
  const t = terms(q);
  if (!t.length) return rows.sort(byDate).slice(0, limit);
  const hay = (e) => [e.title, e.kind, e.scope, e.category, e.city, e.country, e.summary, e.org_name].join(' ').toLowerCase();
  const scored = rows.map((e) => ({ e, s: t.filter((w) => hay(e).includes(w)).length }));
  return scored.filter((x) => loose || x.s > 0).sort((a, b) => b.s - a.s || byDate(a.e, b.e)).map((x) => x.e).slice(0, limit);
}

// A short list the assistant can use when someone asks about events.
function forPrompt(q, orgId) {
  const loose = /event|expo|summit|convention|conference|fair|meeting|exhibition|schedule|upcoming/i.test(q);
  const list = search({ q, orgId, when: 'upcoming', limit: 8, loose });
  return list.map((e) => `- ${e.title} (${e.kind}, ${e.scope}${e.category ? ', ' + e.category : ''}) ${[e.city, e.country].filter(Boolean).join(', ')} ${e.starts_at ? day(e.starts_at) + (e.ends_at ? ' to ' + day(e.ends_at) : '') : 'date TBA'}${e.org_name ? ' by ' + e.org_name : ''} ${e.url || ''}`.trim()).join('\n');
}

// Reads vault text and saves the events it finds.
async function extract(orgId, { sourceId, topic, max = 50 }) {
  const src = sourceId ? db.prepare('select * from sources where id=? and org_id=?').get(sourceId, orgId) : null;
  const rows = sourceId
    ? db.prepare('select * from chunks where source_id=? and org_id=? order by id limit 14').all(sourceId, orgId)
    : db.prepare('select * from chunks where topic=? and org_id=? order by id limit 14').all(topic, orgId);
  if (!rows.length) throw new Error('Nothing in the vault for that yet');
  const isPublic = src ? src.public : rows[0].public;
  const out = await call('claude-sonnet-5-5',
    `Today is ${day(Date.now())}. Find expos, summits, conventions, conferences, trade fairs and meetings in the text. Return ONLY a JSON array. ` +
    `Each item: {"title","kind":"expo|summit|convention|conference|meeting|other","scope":"national|international","category":"one industry word such as tourism","city","country","starts":"YYYY-MM-DD","ends":"YYYY-MM-DD or null","url":"link from the text or null","summary":"one sentence"}. ` +
    `Skip anything without a clear date. Use only facts in the text. If none, return [].`,
    [{ role: 'user', content: rows.map((r) => r.text).join('\n\n').slice(0, 14000) }], 3000);
  let items;
  try { items = JSON.parse(out.replace(/```json|```/g, '').trim()); } catch { throw new Error('Could not read events from that content'); }
  if (!Array.isArray(items)) items = [];
  const exists = db.prepare('select 1 from events where org_id=? and lower(title)=lower(?) and starts_at=?');
  const add = db.prepare('insert into events(org_id,source_id,title,kind,scope,category,city,country,starts_at,ends_at,url,summary,public,created_at) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
  let added = 0;
  for (const it of items) {
    const starts = Date.parse(`${it.starts}T00:00:00Z`);
    if (!it.title || isNaN(starts) || added >= max) continue;
    if (exists.get(orgId, it.title, starts)) continue;
    const ends = it.ends ? Date.parse(`${it.ends}T23:59:59Z`) : null;
    add.run(orgId, src ? src.id : rows[0].source_id, String(it.title).slice(0, 160), KINDS.includes(it.kind) ? it.kind : 'other',
      it.scope === 'international' ? 'international' : 'national', String(it.category || '').slice(0, 40),
      String(it.city || '').slice(0, 60), String(it.country || '').slice(0, 60), starts, isNaN(ends) ? null : ends,
      it.url || (src && src.url) || null, String(it.summary || '').slice(0, 300), isPublic ? 1 : 0, Date.now());
    added++;
  }
  return added;
}

module.exports = { search, forPrompt, extract, decorate };
