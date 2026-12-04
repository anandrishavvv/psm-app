const db = require('./db');
const { ALL_ROLES } = require('./roles');

// Change these numbers to change what each plan allows.
const PERSONAL = {
  free: { questionsPerDay: 10, voice: false, favorites: false, historyDays: 7 },
  plus: { questionsPerDay: 500, voice: true, favorites: true, historyDays: 365 },
};
const BUSINESS = {
  starter: { seats: 3, sources: 1, chatsPerMonth: 100, crawl: false, channels: false, comments: false, leadCapture: false, chatSearch: false, roles: ['worker'], events: 20 },
  business: { seats: 15, sources: 20, chatsPerMonth: 5000, crawl: true, channels: true, comments: true, leadCapture: true, chatSearch: true, roles: ALL_ROLES, events: 500 },
  enterprise: { seats: 1e6, sources: 1e6, chatsPerMonth: 1e9, crawl: true, channels: true, comments: true, leadCapture: true, chatSearch: true, roles: ALL_ROLES, events: 1e6 },
};

// A trial gives Business features for 14 days, then drops to Starter.
const effective = (org) => (org.plan === 'trial' ? (Date.now() < org.trial_ends ? 'business' : 'starter') : org.plan);
const business = (org) => ({ plan: effective(org), ...BUSINESS[effective(org)] });
const personal = (u) => ({ plan: u.plan || 'free', ...PERSONAL[u.plan || 'free'] });

const count = (key) => (db.prepare('select n from usage where key=?').get(key) || { n: 0 }).n;
// Adds 1 to a counter unless the limit is reached. Returns false when over the limit.
const use = (key, limit) => db.transaction(() => {
  if (count(key) >= limit) return false;
  db.prepare('insert into usage(key,n) values(?,1) on conflict(key) do update set n=n+1').run(key);
  return true;
})();

module.exports = { PERSONAL, BUSINESS, effective, business, personal, count, use };
