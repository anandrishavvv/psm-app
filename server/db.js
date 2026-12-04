const Database = require('better-sqlite3');
const db = new Database(process.env.DB_PATH || './psm.db');
db.pragma('journal_mode = WAL');
db.exec(`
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
`);

// Upgrades for databases created by an earlier version. Errors mean "already there".
[
  ['users', 'org_id', 'integer'], ['users', 'name', 'text'], ['users', 'plan', "text default 'free'"], ['users', 'language', "text default 'English'"],
  ['clients', 'org_id', 'integer default 1'], ['clients', 'email', "text default ''"], ['clients', 'user_id', 'integer'], ['clients', 'assigned_to', 'integer'],
  ['bookings', 'org_id', 'integer default 1'],
  ['sources', 'org_id', 'integer default 1'], ['sources', 'public', 'integer default 0'],
  ['chunks', 'org_id', 'integer default 1'], ['chunks', 'public', 'integer default 0'],
  ['push_tokens', 'user_id', 'integer'], ['push_tokens', 'org_id', 'integer default 1'],
].forEach(([t, c, d]) => { try { db.exec(`alter table ${t} add column ${c} ${d}`); } catch {} });

db.exec(`
create index if not exists idx_chunks_topic on chunks(topic);
create index if not exists idx_chunks_org on chunks(org_id, public);
create index if not exists idx_messages_client on messages(client_id);
create index if not exists idx_events_start on events(starts_at);
update settings set key='info:1' where key='info';
update users set role='worker' where role='staff';
update users set org_id=1 where org_id is null and role in ('owner','worker');
`);
if (!db.prepare('select 1 from orgs').get())
  db.prepare('insert into orgs(id,name,plan,trial_ends,created_at) values(1,?,?,?,?)')
    .run(process.env.BUSINESS_NAME || 'My business', 'trial', Date.now() + 14 * 864e5, Date.now());

// Each business gets a short public address: /b/<slug>
try { db.exec('alter table orgs add column slug text'); } catch {}
db.slugify = (name, id) => (String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'business') + '-' + id;
db.prepare('select id,name from orgs where slug is null').all().forEach((o) => db.prepare('update orgs set slug=? where id=?').run(db.slugify(o.name, o.id), o.id));

module.exports = db;
