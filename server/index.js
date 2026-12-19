const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const db = require('./db');
const { hash, check, sign, verify } = require('./auth');
const plans = require('./plans');
const { ask, converse } = require('./ai');
const { keywords } = require('./llm');
const vault = require('./vault');
const events = require('./events');
const meta = require('./meta');
const { page } = require('./webchat');
const { dashboardPage } = require('./dashboard');
const { widgetScript } = require('./widget');
const superadmin = require('./superadmin');
const billing = require('./billing');
const QRCode = require('qrcode');
const nodemailer = require('nodemailer');
const roles = require('./roles');
const { notify } = require('./push');

const app = express();
app.set('trust proxy', 1); // so rate limits see the visitor's address behind a host's proxy
app.use(cors());
app.use(express.json({ limit: '2mb', verify: (req, _, buf) => { req.raw = buf; } }));
app.use(meta.router);
app.use(superadmin.router);
app.use(billing.router);

const one = (sql, ...p) => db.prepare(sql).get(...p);
const all = (sql, ...p) => db.prepare(sql).all(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);
const fail = (status, msg, code) => Object.assign(new Error(msg), { status, code });
const h = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (e) { res.status(e.status || 500).json({ error: e.message, code: e.code }); }
};
const DAY = 864e5;
const when = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: process.env.TIMEZONE || 'UTC' });

/* ---------- who is calling ---------- */
// Roles: personal | owner | manager | worker. The user is re-read on every call, so removals and role changes apply at once.
const need = (...roles) => (req, res, next) => {
  const t = verify((req.get('authorization') || '').replace('Bearer ', ''));
  const u = t && one('select * from users where id=?', t.id);
  if (!u || (roles.length && !roles.includes(u.role))) return res.status(401).json({ error: 'Please sign in again' });
  req.user = u;
  req.org = u.org_id ? one('select * from orgs where id=?', u.org_id) : null;
  next();
};
const ANY = need(), PERSONAL = need('personal'), OWNER = need('owner');
const STAFF = need(...roles.STAFF), TEAM = need(...roles.CAN.team), ROSTER = need(...roles.CAN.assign);
const CLIENTS_R = need(...roles.CAN.clientsRead), CLIENTS_W = need(...roles.CAN.clientsWrite), CLIENTS_DEL = need(...roles.CAN.deleteClient);
const BOOK_R = need(...roles.CAN.bookingsRead), BOOK_W = need(...roles.CAN.bookingsWrite), VAULT = need(...roles.CAN.vault);

const profile = (u) => {
  const org = u.org_id ? one('select * from orgs where id=?', u.org_id) : null;
  return {
    id: u.id, username: u.username, name: u.name || u.username, role: u.role, language: u.language || 'English',
    features: u.role === 'personal' ? plans.personal(u) : plans.business(org),
    org: org && { id: org.id, name: org.name, slug: org.slug, plan: org.plan, trialEnds: org.trial_ends },
  };
};

const newUsername = (b) => {
  const username = String(b.username || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) throw fail(400, 'Username: 3 to 30 letters, numbers, dots or dashes');
  if (String(b.password || '').length < 6) throw fail(400, 'Password needs 6 or more characters');
  if (one('select 1 from users where username=?', username)) throw fail(400, 'That username is taken');
  return username;
};

app.get('/', (_, s) => s.json({ ok: true }));
app.get('/privacy', (_, s) => s.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy Policy — PSM APP</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#12343B}</style></head><body><h1>Privacy Policy — PSM APP</h1><p>Effective Date: December 2026</p><p>PSM APP respects your privacy. We collect only the information you provide (name, username, email, phone number, and chat messages) to deliver AI assistant responses, lead management, bookings, and notifications.</p><h2>Data Usage &amp; Security</h2><p>Your data is never sold to third parties. Business knowledge bases and client conversations are isolated per business account. Passwords are encrypted using salted PBKDF2 hashing.</p><h2>Account Deletion</h2><p>You can delete your account and associated data at any time directly inside the app under Profile / More &rarr; Delete Account.</p></body></html>`));
app.get('/terms', (_, s) => s.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Terms of Service — PSM APP</title><style>body{font:15px/1.6 system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#12343B}</style></head><body><h1>Terms of Service — PSM APP</h1><p>By using PSM APP, you agree to provide accurate business information and use the AI assistant, messaging, and CRM tools in compliance with applicable laws and Meta/WhatsApp messaging policies.</p><p>Subscriptions renew per the selected billing cycle and may be cancelled prior to renewal.</p></body></html>`));
app.get('/dashboard', (_, s) => s.type('html').send(dashboardPage()));
app.get('/superadmin', (_, s) => s.type('html').send(superadmin.superadminPage()));
app.get('/widget.js', (q, s) => {
  const origin = process.env.PUBLIC_URL || `${q.protocol}://${q.get('host')}`;
  s.type('application/javascript').send(widgetScript(origin));
});
app.get('/qr', h(async (q, s) => {
  const slug = String(q.query.slug || '').trim();
  if (!slug) throw fail(400, 'Missing slug');
  const origin = process.env.PUBLIC_URL || `${q.protocol}://${q.get('host')}`;
  const buf = await QRCode.toBuffer(`${origin}/b/${encodeURIComponent(slug)}`, { width: 360, margin: 2 });
  s.type('image/png').send(buf);
}));

app.post('/register/personal', h((q, s) => {
  const username = newUsername(q.body);
  const email = String(q.body.email || '').trim().toLowerCase().slice(0, 120);
  const i = run('insert into users(username,hash,role,name,plan,email) values(?,?,?,?,?,?)', username, hash(q.body.password), 'personal', String(q.body.name || username).slice(0, 60), 'free', email);
  s.json({ token: sign({ id: i.lastInsertRowid }) });
}));

app.post('/register/business', h((q, s) => {
  const username = newUsername(q.body);
  const email = String(q.body.email || '').trim().toLowerCase().slice(0, 120);
  if (!String(q.body.business || '').trim()) throw fail(400, 'Add your business name');
  const o = run('insert into orgs(name,plan,trial_ends,created_at) values(?,?,?,?)', String(q.body.business).trim().slice(0, 80), 'trial', Date.now() + 14 * DAY, Date.now());
  const i = run('insert into users(username,hash,role,name,org_id,email) values(?,?,?,?,?,?)', username, hash(q.body.password), 'owner', String(q.body.name || username).slice(0, 60), o.lastInsertRowid, email);
  run('update orgs set slug=? where id=?', db.slugify(q.body.business, o.lastInsertRowid), o.lastInsertRowid);
  s.json({ token: sign({ id: i.lastInsertRowid }) });
}));

app.post('/login', h((q, s) => {
  const u = one('select * from users where username=?', String(q.body.username || '').trim().toLowerCase());
  if (!u || !check(q.body.password || '', u.hash)) throw fail(401, 'Wrong username or password');
  if (u.org_id && one('select suspended from orgs where id=?', u.org_id)?.suspended) throw fail(403, 'This business account is suspended');
  s.json({ token: sign(u) });
}));

app.post('/auth/forgot-password', h(async (q, s) => {
  const ident = String(q.body.username || q.body.email || '').trim().toLowerCase();
  if (!ident) throw fail(400, 'Enter your username or email');
  const u = one('select * from users where lower(username)=? or (email!=? and lower(email)=?)', ident, '', ident);
  if (!u) return s.json({ ok: true, message: 'If that account exists, a reset code was sent.' });
  const code = String(Math.floor(100000 + Math.random() * 900000));
  run('insert into password_resets(user_id,email,code,expires_at,used,created_at) values(?,?,?,?,0,?)',
    u.id, u.email || ident, code, Date.now() + 15 * 60000, Date.now());
  if (process.env.SMTP_HOST && u.email) {
    const tr = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    await tr.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: u.email,
      subject: 'PSM APP — Password Reset Code',
      text: `Your PSM APP password reset code is: ${code} (valid for 15 minutes).`,
    });
  } else {
    console.log(`[Password Reset] User=${u.username} Code=${code}`);
  }
  s.json({ ok: true, message: 'If that account exists, a reset code was sent.' });
}));

app.post('/auth/reset-password', h((q, s) => {
  const ident = String(q.body.username || q.body.email || '').trim().toLowerCase();
  const code = String(q.body.code || '').trim();
  const pw = String(q.body.password || '');
  if (pw.length < 6) throw fail(400, 'Password must be at least 6 characters');
  const u = one('select * from users where lower(username)=? or (email!=? and lower(email)=?)', ident, '', ident);
  const rec = u && one('select * from password_resets where user_id=? and code=? and used=0 and expires_at>? order by id desc limit 1', u.id, code, Date.now());
  if (!rec) throw fail(400, 'Invalid or expired reset code');
  run('update users set hash=? where id=?', hash(pw), u.id);
  run('update password_resets set used=1 where id=?', rec.id);
  s.json({ ok: true });
}));

app.get('/me', ANY, (q, s) => s.json(profile(q.user)));
app.put('/me', ANY, h((q, s) => {
  const b = q.body;
  if (b.name !== undefined) run('update users set name=? where id=?', String(b.name).slice(0, 60), q.user.id);
  if (b.language !== undefined) run('update users set language=? where id=?', String(b.language).slice(0, 30), q.user.id);
  if (b.password) {
    if (!check(b.current || '', q.user.hash)) throw fail(400, 'Current password is not right');
    if (String(b.password).length < 6) throw fail(400, 'New password needs 6 or more characters');
    run('update users set hash=? where id=?', hash(b.password), q.user.id);
  }
  s.json(profile(one('select * from users where id=?', q.user.id)));
}));
// Delete my account (stores require this inside the app).
// Personal: their history goes, business records they created are made anonymous.
// Staff: their login goes. Owner: the whole business and all its data goes.
app.post('/me/delete', ANY, h((q, s) => {
  const u = q.user;
  if (!check(q.body.password || '', u.hash)) throw fail(400, 'Password is not right');
  db.transaction(() => {
    if (u.role === 'personal') {
      run('delete from personal_messages where user_id=?', u.id);
      run('delete from favorites where user_id=?', u.id);
      run("update clients set name='Deleted user', phone='', email='', whatsapp='', user_id=null where user_id=?", u.id);
      run('delete from users where id=?', u.id);
    } else if (u.role === 'owner') {
      const o = u.org_id;
      run('delete from messages where client_id in (select id from clients where org_id=?)', o);
      run('delete from bookings where org_id=?', o);
      run('delete from clients where org_id=?', o);
      run('delete from favorites where event_id in (select id from events where org_id=?)', o);
      run('delete from events where org_id=?', o);
      run('delete from chunks where org_id=?', o);
      run('delete from sources where org_id=?', o);
      run('delete from settings where key in (?,?)', 'info:' + o, 'comments:' + o);
      run('delete from push_tokens where org_id=?', o);
      run('delete from users where org_id=?', o);
      run('delete from orgs where id=?', o);
    } else {
      run('update clients set assigned_to=null where assigned_to=?', u.id);
      run('delete from push_tokens where user_id=?', u.id);
      run('delete from users where id=?', u.id);
    }
  })();
  s.json({ ok: true });
}));
app.post('/push-token', STAFF, (q, s) => {
  run('insert into push_tokens(token,user_id,org_id) values(?,?,?) on conflict(token) do update set user_id=excluded.user_id, org_id=excluded.org_id', q.body.token, q.user.id, q.user.org_id);
  s.json({ ok: true });
});

/* ---------- billing hooks ---------- */
// Business plans: you set them after you invoice (header x-admin-key = ADMIN_KEY).
const admin = (q, s, next) => (process.env.ADMIN_KEY && q.get('x-admin-key') === process.env.ADMIN_KEY ? next() : s.sendStatus(403));
app.put('/admin/org-plan', admin, h((q, s) => {
  if (!plans.BUSINESS[q.body.plan] && q.body.plan !== 'trial') throw fail(400, 'plan: trial, starter, business or enterprise');
  run('update orgs set plan=?, trial_ends=? where id=?', q.body.plan, Date.now() + (Number(q.body.days) || 14) * DAY, q.body.org_id);
  s.json({ ok: true });
}));
// Personal Plus: RevenueCat tells us when someone subscribes or it expires.
app.post('/webhook/revenuecat', (q, s) => {
  if (!process.env.RC_WEBHOOK_AUTH || q.get('authorization') !== process.env.RC_WEBHOOK_AUTH) return s.sendStatus(401);
  const e = q.body.event || {};
  const id = Number(e.app_user_id);
  const on = ['INITIAL_PURCHASE', 'RENEWAL', 'PRODUCT_CHANGE', 'UNCANCELLATION', 'NON_RENEWING_PURCHASE'].includes(e.type);
  if (id && (on || e.type === 'EXPIRATION')) run("update users set plan=? where id=? and role='personal'", on ? 'plus' : 'free', id);
  s.sendStatus(200);
});

/* ---------- personal accounts ---------- */
app.get('/public/topics', ANY, (_, s) => s.json(all("select topic, count(*) n from sources where public=1 and status='ok' group by topic order by topic")));
app.get('/public/orgs', ANY, (_, s) => s.json(all('select o.id, o.name from orgs o where exists (select 1 from sources x where x.org_id=o.id and x.public=1) order by o.name')));

app.post('/ask', PERSONAL, h(async (q, s) =>
  s.json(await ask(q.user, String(q.body.message || '').slice(0, 800), { language: q.body.language, topic: q.body.topic }))));

app.get('/history', PERSONAL, (q, s) => {
  const since = Date.now() - plans.personal(q.user).historyDays * DAY;
  s.json(all('select role,text,at from personal_messages where user_id=? and at>=? order by id desc limit 60', q.user.id, since).reverse());
});

app.post('/events/:id/fav', PERSONAL, h((q, s) => {
  if (!plans.personal(q.user).favorites) throw fail(402, 'Saving events is a Plus feature', 'plan');
  run('insert or ignore into favorites(user_id,event_id) values(?,?)', q.user.id, q.params.id);
  s.json({ ok: true });
}));
app.delete('/events/:id/fav', PERSONAL, (q, s) => { run('delete from favorites where user_id=? and event_id=?', q.user.id, q.params.id); s.json({ ok: true }); });
app.get('/favorites', PERSONAL, (q, s) =>
  s.json(events.decorate(all('select e.*, o.name org_name, 1 fav from favorites f join events e on e.id=f.event_id left join orgs o on o.id=e.org_id where f.user_id=? order by e.starts_at', q.user.id))));

// A personal account asks a business for a time. They become that business's client.
app.post('/bookings/request', PERSONAL, h((q, s) => {
  const orgId = Number(q.body.org_id);
  if (!one('select 1 from orgs where id=?', orgId)) throw fail(400, 'Pick a business');
  let c = one('select * from clients where org_id=? and user_id=?', orgId, q.user.id);
  if (!c) {
    const i = run('insert into clients(name,source,key,user_id,org_id,created_at) values(?,?,?,?,?,?)', q.user.name || q.user.username, 'app', crypto.randomBytes(12).toString('hex'), q.user.id, orgId, Date.now());
    c = one('select * from clients where id=?', i.lastInsertRowid);
  }
  run('insert into bookings(client_id,org_id,kind,title,at,note,status,created_at) values(?,?,?,?,?,?,?,?)', c.id, orgId, 'booking', 'Visit or call request', Number(q.body.at), String(q.body.note || '').slice(0, 500), 'Pending', Date.now());
  notify(orgId, 'New booking request', `${c.name} · ${when(Number(q.body.at))}`);
  s.json({ ok: true });
}));

/* ---------- events (everyone signed in can search) ---------- */
app.get('/events', ANY, h(async (q, s) => {
  const raw = String(q.query.q || '').slice(0, 100);
  s.json(events.search({
    q: /[^\x00-\x7F]/.test(raw) ? await keywords(raw) : raw,
    scope: q.query.scope, kind: q.query.kind, when: q.query.when, orgId: q.user.org_id, userId: q.user.id,
  }));
}));
app.post('/events/extract', VAULT, h(async (q, s) => {
  const p = plans.business(q.org);
  const have = one('select count(*) n from events where org_id=?', q.user.org_id).n;
  if (have >= p.events) throw fail(402, `Your plan holds ${p.events} events. Upgrade for more.`, 'plan');
  s.json({ added: await events.extract(q.user.org_id, { sourceId: q.body.sourceId, topic: q.body.topic, max: p.events - have }) });
}));
const ownEvent = (q) => { const e = one('select * from events where id=? and org_id=?', q.params.id, q.user.org_id); if (!e) throw fail(404, 'Event not found'); return e; };
app.post('/events', VAULT, h((q, s) => {
  const p = plans.business(q.org);
  const have = one('select count(*) n from events where org_id=?', q.user.org_id).n;
  if (have >= p.events) throw fail(402, `Your plan holds ${p.events} events. Upgrade for more.`, 'plan');
  const b = q.body || {};
  const title = String(b.title || '').trim().slice(0, 160);
  if (!title) throw fail(400, 'Event title is required');
  const starts = b.starts ? Date.parse(`${b.starts}T00:00:00Z`) : Date.now();
  if (isNaN(starts)) throw fail(400, 'Invalid start date (use YYYY-MM-DD)');
  const ends = b.ends ? Date.parse(`${b.ends}T23:59:59Z`) : null;
  const KINDS = ['expo', 'summit', 'convention', 'conference', 'meeting', 'other'];
  const r = run(
    'insert into events(org_id,source_id,title,kind,scope,category,city,country,starts_at,ends_at,url,summary,public,created_at) values(?,null,?,?,?,?,?,?,?,?,?,?,?,?)',
    q.user.org_id, title, KINDS.includes(b.kind) ? b.kind : 'expo',
    b.scope === 'international' ? 'international' : 'national',
    String(b.category || '').slice(0, 40), String(b.city || '').slice(0, 60), String(b.country || '').slice(0, 60),
    starts, ends && !isNaN(ends) ? ends : null,
    b.url ? String(b.url).slice(0, 300) : null, String(b.summary || '').slice(0, 300),
    b.public ? 1 : 0, Date.now()
  );
  s.json({ id: r.lastInsertRowid });
}));
app.put('/events/:id', VAULT, h((q, s) => { ownEvent(q); run('update events set public=? where id=?', q.body.public ? 1 : 0, q.params.id); s.json({ ok: true }); }));
app.delete('/events/:id', VAULT, h((q, s) => { ownEvent(q); run('delete from events where id=?', q.params.id); s.json({ ok: true }); }));

/* ---------- public talk page: no app needed, no sign-in ---------- */
const bySlug = (slug) => one('select * from orgs where slug=?', String(slug || ''));
const getBrand = (orgId) => {
  try {
    return { color: '#12343B', accent: '#E8A317', logoUrl: '', welcome: '', ...JSON.parse((one('select value from settings where key=?', 'brand:' + orgId) || {}).value || '{}') };
  } catch { return { color: '#12343B', accent: '#E8A317', logoUrl: '', welcome: '' }; }
};
const seen = new Map();
const tooMany = (req, name, max, ms) => {
  const k = name + ':' + (req.ip || 'x'), now = Date.now(), e = seen.get(k);
  if (!e || e.until < now) { seen.set(k, { n: 1, until: now + ms }); return false; }
  return ++e.n > max;
};

app.get('/b/:slug', h((q, s) => {
  const org = bySlug(q.params.slug);
  if (!org) throw fail(404, 'This page does not exist');
  const info = (one('select value from settings where key=?', 'info:' + org.id) || {}).value || '';
  s.setHeader('Content-Type', 'text/html; charset=utf-8');
  s.send(page({
    org,
    brand: getBrand(org.id),
    blurb: info.split('\n').find((l) => l.trim())?.slice(0, 160) || '',
    topics: all("select distinct topic from sources where org_id=? and status='ok' order by topic", org.id).map((r) => r.topic),
    voice: plans.business(org).channels, // voice on the link comes with the Business plan
    url: (process.env.PUBLIC_URL || `https://${q.get('host') || 'localhost'}`) + '/b/' + org.slug,
  }));
}));

// The visitor becomes a client of that business, so the enquiry shows up in the app's Clients tab.
app.post('/web/start', h((q, s) => {
  if (tooMany(q, 'start', 10, 36e5)) throw fail(429, 'Too many requests. Please try again later.');
  const org = bySlug(q.body.slug);
  if (!org) throw fail(404, 'Page not found');
  const name = String(q.body.name || '').trim().slice(0, 80);
  if (!name) throw fail(400, 'Please add your name');
  const key = crypto.randomBytes(12).toString('hex');
  const i = run('insert into clients(name,phone,source,key,org_id,created_at) values(?,?,?,?,?,?)', name, String(q.body.phone || '').slice(0, 30), 'web', key, org.id, Date.now());
  notify(org.id, 'New web enquiry', name);
  s.json({ id: i.lastInsertRowid, key });
}));

app.post('/web/talk', h(async (q, s) => {
  if (tooMany(q, 'talk', 40, 6e5)) throw fail(429, 'Too many messages. Please wait a few minutes.');
  const org = bySlug(q.body.slug);
  if (org?.suspended) throw fail(403, 'This business is currently unavailable.');
  const c = org && one('select * from clients where id=? and key=? and org_id=?', q.body.id, q.body.key, org.id);
  if (!c) throw fail(401, 'Please start again');
  const out = await converse(c, String(q.body.message || '').slice(0, 800), { language: q.body.language, topic: q.body.topic });
  s.json(out || { reply: 'The team has your message and will reply soon.', handover: true });
}));

app.get('/web/messages', h((q, s) => {
  const org = bySlug(q.query.slug);
  const c = org && one('select * from clients where id=? and key=? and org_id=?', q.query.id, q.query.key, org.id);
  if (!c) throw fail(401, 'Session invalid');
  const after = Number(q.query.after || 0);
  s.json(all('select id,role,text,at from messages where client_id=? and id>? order by id asc limit 50', c.id, after));
}));

/* ---------- business: clients ---------- */
const FIELDS = ['name', 'phone', 'email', 'whatsapp', 'messenger', 'instagram', 'telegram', 'viber', 'status', 'score', 'tags', 'notes', 'bot_paused', 'assigned_to'];
const COLS = ['id', 'source', 'last_message', 'created_at', ...FIELDS].join(',');
const update = (id, b, role) =>
  FIELDS.filter((f) => b[f] !== undefined && !(f === 'assigned_to' && !roles.CAN.assign.includes(role)))
    .forEach((f) => run(`update clients set ${f}=? where id=?`, b[f], id));
// Workers only reach clients assigned to them. Owners and managers reach everyone in their business.
const reach = (u, c) => c && c.org_id === u.org_id && (u.role !== 'worker' || c.assigned_to === u.id);
const client = (q, id = q.params.id) => { const c = one('select * from clients where id=?', id); if (!reach(q.user, c)) throw fail(404, 'Client not found'); return c; };

app.get('/clients', CLIENTS_R, (q, s) => {
  const w = q.user.role === 'worker';
  s.json(all(`select ${COLS} from clients where org_id=? ${w ? 'and assigned_to=?' : ''} order by coalesce(updated_at, created_at) desc`, ...(w ? [q.user.org_id, q.user.id] : [q.user.org_id])));
});
app.post('/clients', CLIENTS_W, (q, s) => {
  const i = run('insert into clients(name,key,created_at,source,org_id,assigned_to) values(?,?,?,?,?,?)', q.body.name || 'New client', crypto.randomBytes(12).toString('hex'), Date.now(), 'manual', q.user.org_id, q.user.role === 'worker' ? q.user.id : null);
  update(i.lastInsertRowid, q.body, q.user.role);
  s.json({ id: i.lastInsertRowid });
});
app.put('/clients/:id', CLIENTS_W, h((q, s) => { client(q); update(q.params.id, q.body, q.user.role); s.json({ ok: true }); }));
app.delete('/clients/:id', CLIENTS_DEL, h((q, s) => {
  client(q);
  run('delete from messages where client_id=?', q.params.id);
  run('delete from bookings where client_id=?', q.params.id);
  run('delete from clients where id=?', q.params.id);
  s.json({ ok: true });
}));
// Search clients by name, phone, email, tags, and (Business plan) by what they wrote.
app.get('/search', CLIENTS_R, h((q, s) => {
  const term = String(q.query.q || '').trim().slice(0, 60);
  if (!term) return s.json([]);
  const like = '%' + term.replace(/[!%_]/g, '!$&') + '%';
  const worker = q.user.role === 'worker';
  const deep = plans.business(q.org).chatSearch;
  const args = [];
  if (deep) args.push(like);
  args.push(q.user.org_id);
  if (worker) args.push(q.user.id);
  args.push(like, like, like, like);
  if (deep) args.push(like);
  s.json(all(
    `select c.id, c.name, c.status, c.source, c.tags, c.last_message,
       ${deep ? "(select m.text from messages m where m.client_id=c.id and m.text like ? escape '!' order by m.id desc limit 1)" : 'null'} snippet
     from clients c where c.org_id=? ${worker ? 'and c.assigned_to=?' : ''}
       and (c.name like ? escape '!' or c.phone like ? escape '!' or c.tags like ? escape '!' or c.email like ? escape '!'
       ${deep ? "or exists (select 1 from messages m where m.client_id=c.id and m.text like ? escape '!')" : ''})
     order by coalesce(c.updated_at, c.created_at) desc limit 30`, ...args));
}));
app.get('/clients/:id/messages', CLIENTS_R, h((q, s) => {
  client(q);
  s.json(all('select role,text,at from messages where client_id=? order by id desc limit 40', q.params.id).reverse());
}));
app.post('/clients/:id/send', CLIENTS_W, h(async (q, s) => {
  const c = client(q);
  const text = String(q.body.text || '').trim();
  if (!text) throw fail(400, 'Empty message');
  const ch = ['whatsapp', 'messenger', 'instagram'].includes(c.source) ? c.source : c.whatsapp ? 'whatsapp' : null;
  if (ch && c[ch]) {
    if (!plans.business(q.org).channels) throw fail(402, 'WhatsApp, Messenger and Instagram need the Business plan', 'plan');
    await meta.send(ch, c[ch], text, q.user.org_id);
  }
  run('insert into messages(client_id,role,text,at) values(?,?,?,?)', c.id, 'staff', text, Date.now());
  run('update clients set last_message=?, updated_at=? where id=?', text.slice(0, 200), Date.now(), c.id);
  s.json({ ok: true });
}));

app.get('/clients/export', (q, s) => {
  const t = verify((q.get('authorization') || '').replace('Bearer ', '') || String(q.query.token || ''));
  const u = t && one('select * from users where id=?', t.id);
  if (!u || !u.org_id || u.role === 'marketing') return s.status(401).send('Unauthorized');
  const rows = all('select id,name,phone,email,status,source,tags,last_message,created_at from clients where org_id=? order by id desc', u.org_id);
  const csvEsc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const csv = ['id,name,phone,email,status,source,tags,last_message,created_at']
    .concat(rows.map((r) => [r.id, r.name, r.phone, r.email, r.status, r.source, r.tags, r.last_message, new Date(r.created_at).toISOString()].map(csvEsc).join(',')))
    .join('\n');
  s.setHeader('Content-Type', 'text/csv');
  s.setHeader('Content-Disposition', 'attachment; filename="leads.csv"');
  s.send(csv);
});

app.get('/brand', STAFF, (q, s) => s.json(getBrand(q.user.org_id)));
app.put('/brand', OWNER, (q, s) => {
  const b = q.body || {};
  const val = {
    color: /^#[0-9a-f]{3,8}$/i.test(String(b.color || '')) ? b.color : '#12343B',
    accent: /^#[0-9a-f]{3,8}$/i.test(String(b.accent || '')) ? b.accent : '#E8A317',
    logoUrl: String(b.logoUrl || '').trim().slice(0, 300),
    welcome: String(b.welcome || '').trim().slice(0, 240),
  };
  run('insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value', 'brand:' + q.user.org_id, JSON.stringify(val));
  s.json({ ok: true, brand: val });
});

app.post('/clients/:id/followup', CLIENTS_W, h(async (q, s) => {
  const c = client(q);
  const text = String(q.body.text || '').trim() || `Hi ${c.name}, following up from ${q.org.name}! Let us know if you have any questions or would like to proceed with your booking.`;
  const ch = ['whatsapp', 'messenger', 'instagram'].includes(c.source) ? c.source : c.whatsapp ? 'whatsapp' : null;
  if (ch && c[ch] && plans.business(q.org).channels) {
    await meta.send(ch, c[ch], text, q.user.org_id);
  }
  run('insert into messages(client_id,role,text,at) values(?,?,?,?)', c.id, 'staff', text, Date.now());
  run('update clients set last_message=?, updated_at=? where id=?', text.slice(0, 200), Date.now(), c.id);
  s.json({ ok: true, text });
}));

app.get('/meta/channels', OWNER, (q, s) => s.json(meta.getChannelCfg(q.user.org_id)));
app.put('/meta/channels', OWNER, (q, s) => {
  const b = q.body || {};
  run(`insert into meta_channels(org_id,wa_phone_id,wa_token,page_id,page_token,ig_id,updated_at) values(?,?,?,?,?,?,?)
    on conflict(org_id) do update set wa_phone_id=excluded.wa_phone_id, wa_token=excluded.wa_token,
    page_id=excluded.page_id, page_token=excluded.page_token, ig_id=excluded.ig_id, updated_at=excluded.updated_at`,
    q.user.org_id, String(b.wa_phone_id || ''), String(b.wa_token || ''), String(b.page_id || ''), String(b.page_token || ''), String(b.ig_id || ''), Date.now());
  s.json({ ok: true });
});

app.post('/billing/checkout', OWNER, h(async (q, s) => {
  const baseUrl = process.env.PUBLIC_URL || `${q.protocol}://${q.get('host')}`;
  s.json(await billing.createCheckout(q.org, { ...q.body, baseUrl }));
}));
app.get('/invoices', OWNER, (q, s) => s.json(all('select * from invoices where org_id=? order by id desc limit 50', q.user.org_id)));
app.get('/invoices/:id/receipt', h((q, s) => {
  const inv = one('select * from invoices where id=?', q.params.id);
  if (!inv) throw fail(404, 'Invoice not found');
  const isAdmin = process.env.ADMIN_KEY && q.query.key === process.env.ADMIN_KEY;
  const tok = verify((q.get('authorization') || '').replace('Bearer ', '') || String(q.query.token || ''));
  const u = tok && one('select * from users where id=?', tok.id);
  if (!isAdmin && (!u || u.org_id !== inv.org_id)) throw fail(401, 'Unauthorized');
  const org = one('select * from orgs where id=?', inv.org_id);
  s.type('html').send(billing.receiptHtml(inv, org));
}));

/* ---------- business: bookings and follow-ups ---------- */
app.get('/bookings', BOOK_R, (q, s) => {
  const w = q.user.role === 'worker';
  s.json(all(`select b.*, c.name client_name from bookings b left join clients c on c.id=b.client_id where b.org_id=? ${w ? 'and c.assigned_to=?' : ''} order by b.at`, ...(w ? [q.user.org_id, q.user.id] : [q.user.org_id])));
});
app.post('/bookings', BOOK_W, h((q, s) => {
  const b = q.body;
  client(q, b.client_id);
  run('insert into bookings(client_id,org_id,kind,title,at,note,status,created_at) values(?,?,?,?,?,?,?,?)', b.client_id, q.user.org_id, b.kind === 'followup' ? 'followup' : 'booking', b.title || 'Booking', b.at, b.note || '', 'Confirmed', Date.now());
  s.json({ ok: true });
}));
app.put('/bookings/:id', BOOK_W, h((q, s) => {
  const b = one('select * from bookings where id=?', q.params.id);
  if (!b || b.org_id !== q.user.org_id) throw fail(404, 'Booking not found');
  client(q, b.client_id);
  run('update bookings set status=? where id=?', q.body.status, b.id);
  s.json({ ok: true });
}));

// Every minute: bookings are announced 1 hour ahead, follow-ups when due.
setInterval(() => {
  const rows = all("select b.*, c.name cname from bookings b left join clients c on c.id=b.client_id where b.status='Confirmed' and b.reminded=0 and b.at <= ?", Date.now() + 3600000);
  for (const b of rows) {
    if (b.kind === 'followup' && b.at > Date.now()) continue;
    run('update bookings set reminded=1 where id=?', b.id);
    notify(b.org_id, b.kind === 'followup' ? `Follow up: ${b.cname}` : `Coming up: ${b.title}`, `${b.cname || ''} · ${when(b.at)} ${b.note || ''}`.trim());
  }
}, 60000);

/* ---------- business: knowledge vault (owner and manager) ---------- */
const source = (q) => { const r = one('select * from sources where id=? and org_id=?', q.params.id, q.user.org_id); if (!r) throw fail(404, 'Not found'); return r; };
const room = (q) => {
  const p = plans.business(q.org);
  if (one('select count(*) n from sources where org_id=?', q.user.org_id).n >= p.sources) throw fail(402, `Your plan holds ${p.sources} vault source${p.sources > 1 ? 's' : ''}. Upgrade to add more.`, 'plan');
  return p;
};

app.get('/sources', VAULT, (q, s) => s.json(all('select * from sources where org_id=? order by topic, id', q.user.org_id)));
app.post('/sources', VAULT, h((q, s) => {
  const { topic, title, url, crawl } = q.body;
  if (!topic || !url) throw fail(400, 'Add a topic and a link');
  try { new URL(url); } catch { throw fail(400, 'That link is not valid'); }
  const p = room(q);
  if (crawl && !p.crawl) throw fail(402, 'Reading whole sites needs the Business plan', 'plan');
  const i = run('insert into sources(topic,title,url,status,crawl,public,org_id,updated_at) values(?,?,?,?,?,?,?,?)', topic.trim(), title || url, url, 'Reading…', crawl ? 1 : 0, q.body.public ? 1 : 0, q.user.org_id, Date.now());
  vault.ingest(one('select * from sources where id=?', i.lastInsertRowid), { crawl: !!crawl });
  s.json({ id: i.lastInsertRowid });
}));
app.post('/sources/text', VAULT, h((q, s) => {
  const { topic, title, text } = q.body;
  if (!topic || !text) throw fail(400, 'Add a topic and some text');
  room(q);
  const pub = q.body.public ? 1 : 0;
  const i = run('insert into sources(topic,title,status,public,org_id,updated_at) values(?,?,?,?,?,?)', topic.trim(), title || 'Notes', 'ok', pub, q.user.org_id, Date.now());
  vault.addText({ id: i.lastInsertRowid, topic: topic.trim(), org_id: q.user.org_id, public: pub }, text);
  s.json({ id: i.lastInsertRowid });
}));
app.put('/sources/:id', VAULT, h((q, s) => {
  const r = source(q), pub = q.body.public ? 1 : 0;
  run('update sources set public=? where id=?', pub, r.id);
  run('update chunks set public=? where source_id=?', pub, r.id);
  run('update events set public=? where source_id=?', pub, r.id);
  s.json({ ok: true });
}));
app.post('/sources/:id/refresh', VAULT, h((q, s) => {
  const r = source(q);
  if (!r.url) throw fail(400, 'Only links can be refreshed');
  run("update sources set status='Reading…' where id=?", r.id);
  vault.ingest(r, { crawl: !!r.crawl });
  s.json({ ok: true });
}));
app.delete('/sources/:id', VAULT, h((q, s) => {
  const r = source(q);
  run('delete from chunks where source_id=?', r.id);
  run('delete from events where source_id=?', r.id);
  run('delete from sources where id=?', r.id);
  s.json({ ok: true });
}));

/* ---------- business: settings and team ---------- */
app.get('/settings', STAFF, (q, s) => s.json({ info: (one('select value from settings where key=?', 'info:' + q.user.org_id) || {}).value || '', comments: meta.commentCfg(q.user.org_id) }));
app.put('/settings/comments', OWNER, h((q, s) => {
  if (q.body.on && !plans.business(q.org).comments) throw fail(402, 'Comment replies need the Business plan', 'plan');
  run('insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value', 'comments:' + q.user.org_id, JSON.stringify({ on: !!q.body.on, dm: q.body.dm !== false }));
  s.json({ ok: true });
}));
app.put('/settings', OWNER, (q, s) => {
  run('insert into settings(key,value) values(?,?) on conflict(key) do update set value=excluded.value', 'info:' + q.user.org_id, String(q.body.info || ''));
  s.json({ ok: true });
});

app.get('/team', ROSTER, (q, s) => s.json(all('select id,username,name,role from users where org_id=? order by role, name', q.user.org_id)));
app.post('/team', TEAM, h((q, s) => {
  const role = String(q.body.role || 'worker');
  if (!roles.ALL_ROLES.includes(role)) throw fail(400, 'Pick a role: ' + roles.ALL_ROLES.join(', '));
  const p = plans.business(q.org);
  if (role === 'manager' && q.user.role !== 'owner') throw fail(403, 'Only the owner can add managers');
  if (!p.roles.includes(role)) throw fail(402, `The ${role} role needs the Business plan`, 'plan');
  if (one('select count(*) n from users where org_id=?', q.user.org_id).n >= p.seats) throw fail(402, `Your plan has ${p.seats} seats. Upgrade to add more people.`, 'plan');
  const username = newUsername(q.body);
  run('insert into users(username,hash,role,name,org_id) values(?,?,?,?,?)', username, hash(q.body.password), role, String(q.body.name || username).slice(0, 60), q.user.org_id);
  s.json({ ok: true });
}));
app.delete('/team/:id', TEAM, h((q, s) => {
  const t = one('select * from users where id=? and org_id=?', q.params.id, q.user.org_id);
  if (!t || t.role === 'owner' || t.id === q.user.id) throw fail(400, "That person can't be removed");
  if (t.role === 'manager' && q.user.role !== 'owner') throw fail(403, 'Only the owner can remove managers');
  run('update clients set assigned_to=null where assigned_to=?', t.id);
  run('delete from push_tokens where user_id=?', t.id);
  run('delete from users where id=?', t.id);
  s.json({ ok: true });
}));

db.ready.then(() => {
  db.ensureDefaults();
  if (!one("select 1 from users where role='owner'"))
    run('insert into users(username,hash,role,name,org_id) values(?,?,?,?,1)', (process.env.OWNER_USER || 'owner').toLowerCase(), hash(process.env.OWNER_PASS || 'change-me-now'), 'owner', 'Owner');
  require('./seed-demo').seedDemo();
  app.listen(process.env.PORT || 3000, () => console.log('PSM APP server ready'));
});
