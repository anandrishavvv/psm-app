// Demo mode: the whole app runs on sample data. No server, no sign-in, nothing is saved.
// api.js hands every request to demoApi() while a demo is running.
const DAY = 864e5;
const BIZ = 'Himalaya Trails (demo)';
const ALL_ROLES = ['manager', 'receptionist', 'worker', 'marketing', 'viewer'];
const FEATURES = {
  free: { plan: 'free', questionsPerDay: 10, voice: false, favorites: false, historyDays: 7 },
  plus: { plan: 'plus', questionsPerDay: 500, voice: true, favorites: true, historyDays: 365 },
  business: { plan: 'business', seats: 15, sources: 20, chatsPerMonth: 5000, crawl: true, channels: true, comments: true, leadCapture: true, chatSearch: true, roles: ALL_ROLES, events: 500 },
};

let S = null; // the running demo
export const isDemo = () => S !== null;
export const exitDemo = () => { S = null; };
export const demoUpgrade = () => { if (S && S.me.role === 'personal') S.me.features = FEATURES.plus; };
// kind: 'free' | 'plus' | 'owner' | 'manager' | 'receptionist' | 'worker' | 'marketing' | 'viewer'
export const startDemo = (kind) => { S = seed(kind); };

function seed(kind) {
  const now = Date.now();
  const at = (days, hour = 10) => { const t = new Date(now + days * DAY); t.setHours(hour, 0, 0, 0); return t.getTime(); };
  const personal = kind === 'free' || kind === 'plus';
  const people = [
    { id: 1, username: 'aarav', name: 'Aarav Shrestha', role: 'owner' },
    { id: 2, username: 'mina', name: 'Mina Rai', role: 'manager' },
    { id: 3, username: 'wen', name: 'Wen Tamang', role: 'worker' },
    { id: 4, username: 'rita', name: 'Rita Karki', role: 'receptionist' },
    { id: 5, username: 'mark', name: 'Mark Lama', role: 'marketing' },
    { id: 6, username: 'vik', name: 'Vik Thapa', role: 'viewer' },
  ];
  const me = personal
    ? { id: 7, username: 'asha.demo', name: 'Asha (demo)', role: 'personal', language: 'English', features: FEATURES[kind], org: null }
    : { ...people.find((p) => p.role === kind), language: 'English', features: FEATURES.business, org: { id: 1, name: BIZ, slug: 'himalaya-trails-demo', plan: 'trial', trialEnds: now + 9 * DAY } };

  const c = (id, name, source, status, x) => ({ id, name, source, status, phone: '', email: '', whatsapp: '', messenger: '', instagram: '', telegram: '', viber: '', tags: '', notes: '', last_message: '', bot_paused: 0, assigned_to: null, created_at: now - id * DAY, ...x });
  const m = (role, text, minsAgo) => ({ role, text, at: now - minsAgo * 60000 });
  const ev = (id, title, kind, scope, category, city, country, s, e, pub, summary) => ({ id, org_id: 1, org_name: BIZ, title, kind, scope, category, city, country, starts_at: s, ends_at: e, url: 'https://example.com/events', summary, public: pub });

  return {
    me, people, asked: 0, history: [], favs: new Set(), nextId: 100, extracted: false,
    info: 'Business name: Himalaya Trails (demo)\nServices: treks, tours, flights, hotels\nHours: 9 to 6, Sunday to Friday\nLocation: Thamel, Kathmandu\nBooking: message us or use Book a time',
    comments: { on: false, dm: true },
    clients: [
      c(1, 'Sarah Mitchell', 'whatsapp', 'Talking', { whatsapp: '447700900123', phone: '+447700900123', email: 'sarah.m@example.com', tags: 'annapurna, trekking', assigned_to: 3, last_message: 'How many days is the Annapurna Circuit?' }),
      c(2, 'Ram Bahadur', 'web', 'New', { phone: '9800011122', last_message: 'Do you arrange Everest base camp in November?' }),
      c(3, 'Priya Sharma', 'instagram', 'Needs human', { instagram: 'priya.travels', tags: 'visa', assigned_to: 3, bot_paused: 1, last_message: 'Can I speak to someone about visa help?' }),
      c(4, 'Jonas Weber', 'messenger', 'Booked', { messenger: 'jonas.weber', tags: 'langtang', assigned_to: 4, last_message: 'Booking confirmed, thank you!' }),
      c(5, 'Maya Gurung', 'whatsapp', 'Talking', { whatsapp: '9779801234567', phone: '+9779801234567', tags: 'honeymoon, pokhara', last_message: 'Looking for a quiet 4 day honeymoon plan' }),
      c(6, 'Kenji Tanaka', 'web', 'Closed', { email: 'kenji@example.com', tags: 'everest', assigned_to: 4, last_message: 'Thanks, we will travel next year.' }),
      c(7, 'Aisha Khan', 'instagram', 'New', { instagram: 'aisha.explores', tags: 'langtang', last_message: '(comment on your post) Price for Langtang?' }),
    ],
    messages: {
      1: [m('user', 'Hi! How many days is the Annapurna Circuit?', 300), m('bot', 'The Annapurna Circuit takes about 14 days. Could I have your name and phone so the team can send a quote?', 299), m('user', 'Sarah, my email is sarah.m@example.com', 290), m('bot', 'Thanks Sarah! The team will email you today.', 289)],
      2: [m('user', 'Do you arrange Everest base camp in November?', 90), m('bot', 'Yes. The 12 day trek with flights to Lukla runs in April to May and October to November.', 89)],
      3: [m('user', 'Can I speak to someone about visa help?', 50), m('bot', 'I do not have visa details. The team will follow up with you.', 49), m('staff', 'Hi Priya, this is Wen. Which country is your passport from?', 20)],
      4: [m('user', 'I would like to book the Langtang trek for 2 people', 1500), m('staff', 'Booking confirmed, we will send the briefing.', 1400), m('user', 'Booking confirmed, thank you!', 1390)],
      5: [m('user', 'Looking for a quiet 4 day honeymoon plan', 200), m('bot', 'Pokhara suits that well: lake boating, a sunrise at Sarangkot and quiet stays. Shall I share options?', 199)],
      6: [m('user', 'Thanks, we will travel next year.', 4000)],
      7: [m('user', '(comment on your post) Price for Langtang?', 15), m('bot', 'Hi Aisha! The Langtang Valley trek takes 8 days. What is your name and phone so the team can follow up?', 14)],
    },
    bookings: [
      { id: 1, client_id: 2, kind: 'booking', title: 'Visit or call request', at: at(2, 11), note: 'Everest base camp in November', status: 'Pending' },
      { id: 2, client_id: 4, kind: 'booking', title: 'Langtang trek briefing', at: at(1, 15), note: '', status: 'Confirmed' },
      { id: 3, client_id: 1, kind: 'followup', title: 'Follow up', at: at(3, 10), note: 'Send Annapurna quote', status: 'Confirmed' },
      { id: 4, client_id: 6, kind: 'booking', title: 'Trip debrief', at: at(-4, 14), note: '', status: 'Done' },
    ],
    sources: [
      { id: 1, topic: 'Treks', title: 'Trek itineraries', url: 'https://example.com/treks', status: 'ok', pages: 6, crawl: 1, public: 1 },
      { id: 2, topic: 'Expos', title: 'Tourism fairs 2026', url: 'https://example.com/fairs', status: 'ok', pages: 3, crawl: 0, public: 1 },
      { id: 3, topic: 'Pricing', title: 'Agent price list (private)', url: null, status: 'ok', pages: 0, crawl: 0, public: 0 },
    ],
    chunks: [
      { source_id: 1, topic: 'Treks', url: 'https://example.com/treks', public: 1, text: 'Annapurna Circuit: 14 days, moderate to hard. Best in March to May and October to November. Sample price from USD 1,150 per person with permits, lodges and a guide.' },
      { source_id: 1, topic: 'Treks', url: 'https://example.com/treks', public: 1, text: 'Langtang Valley trek: 8 days, moderate. Starts with a drive from Kathmandu to Syabrubesi. Sample price from USD 780 per person.' },
      { source_id: 1, topic: 'Treks', url: 'https://example.com/treks', public: 1, text: 'Everest Base Camp trek: 12 days with flights to Lukla. Best in April to May and October to November. Sample price from USD 1,650 per person.' },
      { source_id: 1, topic: 'Treks', url: 'https://example.com/treks', public: 1, text: 'Pokhara relaxation: 3 days with lake boating, paragliding and a sunrise at Sarangkot. Sample price from USD 260 per person.' },
      { source_id: 2, topic: 'Expos', url: 'https://example.com/fairs', public: 1, text: 'Nepal Travel Mart brings tour operators and buyers together in Kathmandu every year.' },
      { source_id: 3, topic: 'Pricing', url: null, public: 0, text: 'Agent discount: 12 percent off all treks for partner agencies. Internal only.' },
    ],
    events: [
      ev(1, 'Pokhara Adventure Summit', 'summit', 'national', 'tourism', 'Pokhara', 'Nepal', at(-1, 9), at(1, 17), 1, 'Operators, guides and airlines meet for two days.'),
      ev(2, 'Kathmandu Builders Expo', 'expo', 'national', 'engineering', 'Kathmandu', 'Nepal', at(8, 9), at(10, 17), 1, 'Construction products, DPR consultants and contractors.'),
      ev(3, 'Nepal Travel Mart', 'expo', 'international', 'tourism', 'Kathmandu', 'Nepal', at(12, 9), at(14, 17), 1, 'Buyers and sellers from many countries meet tour operators.'),
      ev(4, 'Himalayan Hydropower Convention', 'convention', 'international', 'engineering', 'Kathmandu', 'Nepal', at(25, 9), at(26, 17), 1, 'Project reports, financing and policy for hydropower.'),
      ev(5, 'ITB Asia', 'conference', 'international', 'tourism', 'Singapore', 'Singapore', at(40, 9), at(42, 17), 1, 'Travel trade conference for Asia Pacific.'),
      ev(6, 'Trekking Agents Meeting', 'meeting', 'national', 'tourism', 'Thamel', 'Nepal', at(3, 16), null, 0, 'Private meeting of partner agencies.'),
      ev(7, 'World Travel Market', 'expo', 'international', 'tourism', 'London', 'United Kingdom', at(-22, 9), at(-20, 17), 1, 'Global travel trade event (already ended).'),
    ],
  };
}

const STOP = new Set('the and for are all any what which when where going coming upcoming recent near event events happening how many does have with from this that tell about'.split(' '));
const terms = (q) => [...new Set((String(q).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((w) => w.length > 2 && !STOP.has(w)).map((w) => w.replace(/s$/, '')))];
const evStatus = (e, now) => (!e.starts_at ? 'Date to be announced' : e.starts_at > now ? 'Upcoming' : (e.ends_at || e.starts_at + DAY) >= now ? 'Happening now' : 'Ended');
const RANK = { 'Happening now': 0, Upcoming: 1, 'Date to be announced': 2, Ended: 3 };
const byDate = (a, b) => RANK[a.status] - RANK[b.status] || (a.status === 'Ended' ? b.starts_at - a.starts_at : (a.starts_at || 0) - (b.starts_at || 0));
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const err = (message, status, code) => Object.assign(new Error(message), { status, code });

function searchEvents({ q = '', scope, kind, when = 'recent' }) {
  const now = Date.now();
  const personal = S.me.role === 'personal';
  const from = now - (when === 'upcoming' ? 0 : 30 * DAY);
  let rows = S.events
    .filter((e) => (personal ? e.public : true) && (!scope || e.scope === scope) && (!kind || e.kind === kind) && (e.ends_at || e.starts_at + DAY) >= from)
    .map((e) => ({ ...e, status: evStatus(e, now), fav: S.favs.has(e.id) ? 1 : 0 }));
  const t = terms(q);
  if (!t.length) return rows.sort(byDate);
  const hay = (e) => [e.title, e.kind, e.scope, e.category, e.city, e.country, e.summary, e.org_name].join(' ').toLowerCase();
  return rows.map((e) => ({ e, s: t.filter((w) => hay(e).includes(w)).length })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || byDate(a.e, b.e)).map((x) => x.e);
}

function bestChunks(q, { topic, publicOnly }) {
  const t = terms(q);
  return S.chunks.filter((c) => (!publicOnly || c.public) && (!topic || c.topic === topic))
    .map((c) => ({ c, s: t.filter((w) => c.text.toLowerCase().includes(w)).length })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.c);
}

function answer(b) {
  const limit = S.me.features.questionsPerDay;
  if (S.asked >= limit) throw err(`You have used today's ${limit} questions. Plus gives you far more.`, 402, 'limit');
  S.asked++;
  const q = String(b.message || '');
  let reply = '', sources = [];
  if (/event|expo|summit|convention|conference|fair|meeting|exhibition|upcoming|schedule/i.test(q)) {
    const list = searchEvents({ q, when: 'upcoming' }).filter((e) => e.status !== 'Ended').slice(0, 3);
    if (list.length) reply = 'Coming up: ' + list.map((e) => `${e.title} in ${e.city} (${day(e.starts_at)})`).join('; ') + '.';
  }
  if (!reply) {
    const hit = bestChunks(q, { topic: b.topic, publicOnly: true })[0];
    if (hit) { reply = hit.text; if (hit.url) sources = [hit.url]; }
  }
  if (!reply) reply = 'That is not in the demo data. With your own vault, the assistant answers from your documents and websites.';
  if (b.language && b.language !== 'English') reply += ' (Demo replies are in English. The live assistant answers in your language.)';
  const at = Date.now();
  S.history.push({ role: 'user', text: q, at }, { role: 'bot', text: reply, at });
  return { reply, sources, left: Math.max(0, limit - S.asked) };
}

const nameOf = (id) => (S.clients.find((c) => c.id === id) || {}).name;
const mine = (c) => S.me.role !== 'worker' || c.assigned_to === S.me.id;
const CLIENT_FIELDS = ['name', 'phone', 'email', 'whatsapp', 'messenger', 'instagram', 'telegram', 'viber', 'status', 'tags', 'notes', 'bot_paused', 'assigned_to'];

export async function demoApi(path, method = 'GET', body = {}) {
  await new Promise((r) => setTimeout(r, 120)); // feels like a real request
  if (!S) throw err('The demo is not running', 401);
  body = body || {};
  const [p, qs = ''] = path.split('?');
  const Q = Object.fromEntries(qs.split('&').filter(Boolean).map((kv) => { const [k, ...v] = kv.split('='); return [k, decodeURIComponent(v.join('='))]; }));
  let m;
  const is = (mth, re) => method === mth && (m = p.match(re));
  const now = Date.now();

  const out = (() => {
    if (is('GET', /^\/me$/)) return S.me;
    if (is('PUT', /^\/me$/)) { if (body.name !== undefined) S.me.name = body.name; if (body.language !== undefined) S.me.language = body.language; return S.me; }
    if (is('POST', /^\/me\/delete$/)) return { ok: true };
    if (is('POST', /^\/push-token$/)) return { ok: true };

    // personal
    if (is('GET', /^\/public\/topics$/)) { const n = {}; S.sources.filter((x) => x.public && x.status === 'ok').forEach((x) => (n[x.topic] = (n[x.topic] || 0) + 1)); return Object.keys(n).map((topic) => ({ topic, n: n[topic] })); }
    if (is('GET', /^\/public\/orgs$/)) return [{ id: 1, name: BIZ }];
    if (is('POST', /^\/ask$/)) return answer(body);
    if (is('GET', /^\/history$/)) return S.history.filter((h) => h.at >= now - S.me.features.historyDays * DAY).slice(-60);
    if (is('POST', /^\/bookings\/request$/)) { S.bookings.push({ id: S.nextId++, client_id: null, client_name: S.me.name, kind: 'booking', title: 'Visit or call request', at: Number(body.at), note: body.note || '', status: 'Pending' }); return { ok: true }; }
    if (is('GET', /^\/favorites$/)) return searchEvents({ when: 'recent' }).filter((e) => e.fav);

    // events
    if (is('GET', /^\/events$/)) return searchEvents(Q);
    if (is('POST', /^\/events\/(\d+)\/fav$/)) { if (!S.me.features.favorites) throw err('Saving events is a Plus feature', 402, 'plan'); S.favs.add(Number(m[1])); return { ok: true }; }
    if (is('DELETE', /^\/events\/(\d+)\/fav$/)) { S.favs.delete(Number(m[1])); return { ok: true }; }
    if (is('POST', /^\/events\/extract$/)) {
      if (S.extracted) return { added: 0 };
      S.extracted = true;
      S.events.push(
        { id: S.nextId++, org_id: 1, org_name: BIZ, title: 'Asia Pacific Tourism Forum', kind: 'conference', scope: 'international', category: 'tourism', city: 'Bangkok', country: 'Thailand', starts_at: now + 55 * DAY, ends_at: now + 57 * DAY, url: 'https://example.com/fairs', summary: 'Found in your vault.', public: 1 },
        { id: S.nextId++, org_id: 1, org_name: BIZ, title: 'Kathmandu Tourism Expo', kind: 'expo', scope: 'national', category: 'tourism', city: 'Kathmandu', country: 'Nepal', starts_at: now + 18 * DAY, ends_at: now + 20 * DAY, url: 'https://example.com/fairs', summary: 'Found in your vault.', public: 1 });
      return { added: 2 };
    }
    if (is('PUT', /^\/events\/(\d+)$/)) { const e = S.events.find((x) => x.id === Number(m[1])); if (e) e.public = body.public ? 1 : 0; return { ok: true }; }
    if (is('DELETE', /^\/events\/(\d+)$/)) { S.events = S.events.filter((x) => x.id !== Number(m[1])); return { ok: true }; }

    // clients
    if (is('GET', /^\/clients$/)) return S.clients.filter(mine).sort((a, b) => b.id - a.id);
    if (is('POST', /^\/clients$/)) { const id = S.nextId++; S.clients.push({ id, name: body.name || 'New client', source: 'manual', status: 'New', phone: '', email: '', whatsapp: '', messenger: '', instagram: '', telegram: '', viber: '', tags: '', notes: '', last_message: '', bot_paused: 0, assigned_to: S.me.role === 'worker' ? S.me.id : null, created_at: now }); S.messages[id] = []; return { id }; }
    if (is('GET', /^\/search$/)) {
      const t = String(Q.q || '').toLowerCase().trim();
      if (!t) return [];
      return S.clients.filter(mine).map((c) => {
        const hit = (S.messages[c.id] || []).slice().reverse().find((x) => x.text.toLowerCase().includes(t));
        const direct = [c.name, c.phone, c.tags, c.email].some((f) => String(f).toLowerCase().includes(t));
        return direct || hit ? { id: c.id, name: c.name, status: c.status, source: c.source, tags: c.tags, last_message: c.last_message, snippet: hit ? hit.text : null } : null;
      }).filter(Boolean);
    }
    if (is('GET', /^\/clients\/(\d+)\/messages$/)) return S.messages[Number(m[1])] || [];
    if (is('POST', /^\/clients\/(\d+)\/send$/)) { const id = Number(m[1]); (S.messages[id] = S.messages[id] || []).push({ role: 'staff', text: body.text, at: now }); return { ok: true }; }
    if (is('PUT', /^\/clients\/(\d+)$/)) { const c = S.clients.find((x) => x.id === Number(m[1])); if (c) CLIENT_FIELDS.forEach((f) => { if (body[f] !== undefined && !(f === 'assigned_to' && !['owner', 'manager', 'receptionist'].includes(S.me.role))) c[f] = body[f]; }); return { ok: true }; }
    if (is('DELETE', /^\/clients\/(\d+)$/)) { S.clients = S.clients.filter((x) => x.id !== Number(m[1])); return { ok: true }; }

    // bookings
    if (is('GET', /^\/bookings$/)) return S.bookings.filter((b) => b.client_id === null || mine(S.clients.find((c) => c.id === b.client_id) || {})).map((b) => ({ ...b, client_name: b.client_name || nameOf(b.client_id) })).sort((a, b) => a.at - b.at);
    if (is('POST', /^\/bookings$/)) { S.bookings.push({ id: S.nextId++, client_id: body.client_id, kind: body.kind === 'followup' ? 'followup' : 'booking', title: body.title || 'Booking', at: body.at, note: body.note || '', status: 'Confirmed' }); return { ok: true }; }
    if (is('PUT', /^\/bookings\/(\d+)$/)) { const b = S.bookings.find((x) => x.id === Number(m[1])); if (b) b.status = body.status; return { ok: true }; }

    // vault
    if (is('GET', /^\/sources$/)) { S.sources.forEach((x) => { if (x.status === 'Reading…' && now > x.readyAt) { x.status = 'ok'; x.pages = x.crawl ? 4 : 1; } }); return S.sources; }
    if (is('POST', /^\/sources$/)) {
      const id = S.nextId++;
      S.sources.push({ id, topic: body.topic, title: body.title || body.url, url: body.url, status: 'Reading…', readyAt: now + 2500, pages: 0, crawl: body.crawl ? 1 : 0, public: body.public ? 1 : 0 });
      S.chunks.push({ source_id: id, topic: body.topic, url: body.url, public: body.public ? 1 : 0, text: `Demo only: the page ${body.url} is not really read here. In the live app its text becomes answers.` });
      return { id };
    }
    if (is('POST', /^\/sources\/text$/)) {
      const id = S.nextId++, pub = body.public ? 1 : 0;
      S.sources.push({ id, topic: body.topic, title: body.title || 'Notes', url: null, status: 'ok', pages: 0, crawl: 0, public: pub });
      String(body.text || '').split(/\n{2,}|(?<=\.)\s+(?=[A-Z])/).map((x) => x.trim()).filter((x) => x.length > 20).forEach((text) => S.chunks.push({ source_id: id, topic: body.topic, url: null, public: pub, text })); // your pasted text can really be searched in the demo
      return { id };
    }
    if (is('PUT', /^\/sources\/(\d+)$/)) { const id = Number(m[1]), pub = body.public ? 1 : 0; const x = S.sources.find((r) => r.id === id); if (x) x.public = pub; S.chunks.filter((c) => c.source_id === id).forEach((c) => (c.public = pub)); return { ok: true }; }
    if (is('POST', /^\/sources\/(\d+)\/refresh$/)) { const x = S.sources.find((r) => r.id === Number(m[1])); if (x) { x.status = 'Reading…'; x.readyAt = now + 2000; } return { ok: true }; }
    if (is('DELETE', /^\/sources\/(\d+)$/)) { const id = Number(m[1]); S.sources = S.sources.filter((r) => r.id !== id); S.chunks = S.chunks.filter((c) => c.source_id !== id); return { ok: true }; }

    // settings and team
    if (is('GET', /^\/settings$/)) return { info: S.info, comments: S.comments };
    if (is('PUT', /^\/settings$/)) { S.info = String(body.info || ''); return { ok: true }; }
    if (is('PUT', /^\/settings\/comments$/)) { S.comments = { on: !!body.on, dm: body.dm !== false }; return { ok: true }; }
    if (is('GET', /^\/team$/)) return S.people.map(({ id, username, name, role }) => ({ id, username, name, role }));
    if (is('POST', /^\/team$/)) { if (!body.username || !body.password) throw err('Username and password needed', 400); S.people.push({ id: S.nextId++, username: body.username, name: body.name || body.username, role: body.role || 'worker' }); return { ok: true }; }
    if (is('DELETE', /^\/team\/(\d+)$/)) { S.people = S.people.filter((x) => x.id !== Number(m[1]) || x.role === 'owner'); return { ok: true }; }
    throw err('Not available in the demo', 404);
  })();
  return out === undefined ? { ok: true } : JSON.parse(JSON.stringify(out));
}
