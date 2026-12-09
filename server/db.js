const Database = require('better-sqlite3');
const rawDb = new Database(process.env.DB_PATH || './psm.db');
rawDb.pragma('journal_mode = WAL');

rawDb.exec(`
create table if not exists orgs(id integer primary key, name text, plan text default 'trial', trial_ends integer, created_at integer);
create table if not exists users(id integer primary key, username text unique, hash text, role text);
create table if not exists clients(
  id integer primary key, name text, phone text default '', whatsapp text default '', messenger text default '',
  instagram text default '', telegram text default '', viber text default '', status text default 'New',
  source text default 'app', tags text default '', notes text default '', last_message text default '',
  bot_paused integer default 0, key text, created_at integer, updated_at integer);
create table if not exists messages(id integer primary key, client_id integer, role text, text text, at integer);
create table if not exists bookings(
  id integer primary key, client_id integer, kind text default 'booking', title text, at integer,
  note text default '', status text default 'Pending', reminded integer default 0, created_at integer);
create table if not exists sources(
  id integer primary key, topic text, title text, url text, status text, pages integer default 0,
  crawl integer default 0, updated_at integer);
create table if not exists chunks(id integer primary key, source_id integer, topic text, url text, text text);
create table if not exists settings(key text primary key, value text);
create table if not exists push_tokens(token text primary key);
create table if not exists events(
  id integer primary key, org_id integer, source_id integer, title text, kind text, scope text, category text,
  city text, country text, starts_at integer, ends_at integer, url text, summary text, public integer default 0, created_at integer);
create table if not exists favorites(user_id integer, event_id integer, primary key(user_id, event_id));
create table if not exists usage(key text primary key, n integer default 0);
create table if not exists personal_messages(id integer primary key, user_id integer, role text, text text, at integer);
create table if not exists comment_log(comment_id text primary key, org_id integer, at integer);
create table if not exists meta_channels(
  org_id integer primary key, wa_phone_id text default '', wa_token text default '',
  page_id text default '', page_token text default '', ig_id text default '', updated_at integer);
create table if not exists invoices(
  id integer primary key, org_id integer, provider text, provider_ref text, plan text,
  amount integer, currency text default 'INR', status text default 'paid', period_days integer default 30, created_at integer);
create table if not exists password_resets(
  id integer primary key, user_id integer, email text, code text, expires_at integer, used integer default 0, created_at integer);
create table if not exists audit_logs(
  id integer primary key, org_id integer, kind text, message text, created_at integer);
`);

// Upgrades for databases created by an earlier version. Errors mean "already there".
[
  ['orgs', 'slug', 'text'], ['orgs', 'suspended', 'integer default 0'],
  ['users', 'org_id', 'integer'], ['users', 'name', 'text'], ['users', 'plan', "text default 'free'"],
  ['users', 'language', "text default 'English'"], ['users', 'email', "text default ''"],
  ['clients', 'org_id', 'integer default 1'], ['clients', 'email', "text default ''"], ['clients', 'user_id', 'integer'], ['clients', 'assigned_to', 'integer'], ['clients', 'score', "text default 'Warm'"],
  ['bookings', 'org_id', 'integer default 1'],
  ['sources', 'org_id', 'integer default 1'], ['sources', 'public', 'integer default 0'],
  ['chunks', 'org_id', 'integer default 1'], ['chunks', 'public', 'integer default 0'],
  ['push_tokens', 'user_id', 'integer'], ['push_tokens', 'org_id', 'integer default 1'],
].forEach(([t, c, d]) => { try { rawDb.exec(`alter table ${t} add column ${c} ${d}`); } catch {} });

rawDb.exec(`
create index if not exists idx_chunks_topic on chunks(topic);
create index if not exists idx_chunks_org on chunks(org_id, public);
create index if not exists idx_messages_client on messages(client_id);
create index if not exists idx_events_start on events(starts_at);
update settings set key='info:1' where key='info';
update users set role='worker' where role='staff';
update users set org_id=1 where org_id is null and role in ('owner','worker');
`);

// Optional PostgreSQL persistence layer when DATABASE_URL is configured.
let pgPool = null;
const hasPostgres = Boolean(process.env.DATABASE_URL);
const TABLES = [
  'orgs', 'users', 'clients', 'messages', 'bookings', 'sources', 'chunks', 'settings',
  'push_tokens', 'events', 'favorites', 'usage', 'personal_messages', 'comment_log',
  'meta_channels', 'invoices', 'password_resets', 'audit_logs',
];

function toPgSql(sql) {
  let i = 0;
  let s = sql.replace(/\?/g, () => '$' + (++i));
  if (/^\s*insert\s+or\s+ignore\s+into\s+/i.test(s)) {
    s = s.replace(/^\s*insert\s+or\s+ignore\s+into\s+/i, 'INSERT INTO ') + ' ON CONFLICT DO NOTHING';
  }
  return s;
}

let pgQueue = Promise.resolve();
function mirrorToPg(sql, args) {
  if (!pgPool || !/^\s*(insert|update|delete)\b/i.test(sql)) return;
  const pgSql = toPgSql(sql);
  pgQueue = pgQueue.then(() => pgPool.query(pgSql, args)).catch((e) => {
    console.error('PG sync error:', e.message);
  });
}

const db = {
  hasPostgres,
  exec: (sql) => rawDb.exec(sql),
  pragma: (p) => rawDb.pragma(p),
  transaction: (fn) => rawDb.transaction(fn),
  prepare: (sql) => {
    const stmt = rawDb.prepare(sql);
    if (!hasPostgres) return stmt;
    return {
      get: (...args) => stmt.get(...args),
      all: (...args) => stmt.all(...args),
      run: (...args) => {
        const res = stmt.run(...args);
        mirrorToPg(sql, args);
        return res;
      },
    };
  },
  logAudit: (orgId, kind, message) => {
    try {
      db.prepare('insert into audit_logs(org_id,kind,message,created_at) values(?,?,?,?)')
        .run(orgId || 0, String(kind || 'info').slice(0, 40), String(message || '').slice(0, 500), Date.now());
    } catch {}
  },
  ready: Promise.resolve(),
};

if (hasPostgres) {
  const { Pool } = require('pg');
  pgPool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PG_SSL === 'false' ? false : { rejectUnauthorized: false },
  });
  db.ready = (async () => {
    await pgPool.query(`
      create table if not exists orgs(id serial primary key, name text, slug text, plan text default 'trial', trial_ends bigint, suspended integer default 0, created_at bigint);
      create table if not exists users(id serial primary key, username text unique, hash text, role text, org_id integer, name text, plan text default 'free', language text default 'English', email text default '');
      create table if not exists clients(id serial primary key, name text, phone text default '', whatsapp text default '', messenger text default '', instagram text default '', telegram text default '', viber text default '', status text default 'New', source text default 'app', tags text default '', notes text default '', last_message text default '', bot_paused integer default 0, key text, created_at bigint, updated_at bigint, org_id integer default 1, email text default '', user_id integer, assigned_to integer, score text default 'Warm');
      create table if not exists messages(id serial primary key, client_id integer, role text, text text, at bigint);
      create table if not exists bookings(id serial primary key, client_id integer, kind text default 'booking', title text, at bigint, note text default '', status text default 'Pending', reminded integer default 0, created_at bigint, org_id integer default 1);
      create table if not exists sources(id serial primary key, topic text, title text, url text, status text, pages integer default 0, crawl integer default 0, updated_at bigint, org_id integer default 1, public integer default 0);
      create table if not exists chunks(id serial primary key, source_id integer, topic text, url text, text text, org_id integer default 1, public integer default 0);
      create table if not exists settings(key text primary key, value text);
      create table if not exists push_tokens(token text primary key, user_id integer, org_id integer default 1);
      create table if not exists events(id serial primary key, org_id integer, source_id integer, title text, kind text, scope text, category text, city text, country text, starts_at bigint, ends_at bigint, url text, summary text, public integer default 0, created_at bigint);
      create table if not exists favorites(user_id integer, event_id integer, primary key(user_id, event_id));
      create table if not exists usage(key text primary key, n integer default 0);
      create table if not exists personal_messages(id serial primary key, user_id integer, role text, text text, at bigint);
      create table if not exists comment_log(comment_id text primary key, org_id integer, at bigint);
      create table if not exists meta_channels(org_id integer primary key, wa_phone_id text default '', wa_token text default '', page_id text default '', page_token text default '', ig_id text default '', updated_at bigint);
      create table if not exists invoices(id serial primary key, org_id integer, provider text, provider_ref text, plan text, amount integer, currency text default 'INR', status text default 'paid', period_days integer default 30, created_at bigint);
      create table if not exists password_resets(id serial primary key, user_id integer, email text, code text, expires_at bigint, used integer default 0, created_at bigint);
      create table if not exists audit_logs(id serial primary key, org_id integer, kind text, message text, created_at bigint);
    `);

    // Hydrate local SQLite from PostgreSQL on startup if PG already has data.
    const countRes = await pgPool.query('select count(*) c from orgs');
    if (Number(countRes.rows[0].c) > 0) {
      rawDb.transaction(() => {
        for (const t of TABLES) rawDb.exec(`delete from ${t}`);
      })();
      for (const t of TABLES) {
        const res = await pgPool.query(`select * from ${t}`);
        if (!res.rows.length) continue;
        const cols = Object.keys(res.rows[0]);
        const ins = rawDb.prepare(`insert into ${t}(${cols.join(',')}) values(${cols.map(() => '?').join(',')})`);
        rawDb.transaction(() => {
          for (const row of res.rows) ins.run(...cols.map((c) => row[c]));
        })();
      }
      console.log('Hydrated database from PostgreSQL');
    }
  })().catch((e) => console.error('PostgreSQL init error:', e.message));
}

db.slugify = (name, id) => (String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'business') + '-' + id;

db.ensureDefaults = () => {
  if (!db.prepare('select 1 from orgs').get()) {
    db.prepare('insert into orgs(id,name,plan,trial_ends,created_at) values(1,?,?,?,?)')
      .run(process.env.BUSINESS_NAME || 'My business', 'trial', Date.now() + 14 * 864e5, Date.now());
  }
  db.prepare('select id,name from orgs where slug is null').all().forEach((o) => {
    db.prepare('update orgs set slug=? where id=?').run(db.slugify(o.name, o.id), o.id);
  });
};
if (!hasPostgres) db.ensureDefaults();

module.exports = db;
