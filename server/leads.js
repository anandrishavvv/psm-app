// Fills in a client's record from what they write: email, phone, name, interests.
// Only what the person typed to the business. Switched on by the plan (leadCapture).
const db = require('./db');
const { call } = require('./llm');
const { notify } = require('./push');

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /\+?\d[\d\s().-]{6,}\d/;
const PLACEHOLDER = /^(whatsapp|messenger|instagram|web|new client)\b/i;
const HOT_INTENT = /\b(book|booking|price|cost|quote|quotation|package|itinerary|fee|charge|visit|survey|schedule|confirm|pay|whatsapp|call me|contact)\b/i;

async function capture(c, text) {
  const fresh = db.prepare('select * from clients where id=?').get(c.id);
  if (!fresh) return;
  const set = {};
  const em = text.match(EMAIL);
  if (em && !fresh.email) set.email = em[0].toLowerCase();
  const ph = text.match(PHONE);
  if (ph && !fresh.phone) {
    const digits = ph[0].replace(/[^\d+]/g, '');
    const n = digits.replace(/\D/g, '').length;
    if (n >= 8 && n <= 15) set.phone = digits;
  }
  if ((set.phone || set.email || HOT_INTENT.test(text)) && fresh.score !== 'Hot') {
    set.score = 'Hot';
  } else if (!fresh.score) {
    set.score = 'Warm';
  }
  // Interests and name are read by the model on early messages only, to keep cost down.
  const n = db.prepare("select count(*) n from messages where client_id=? and role='user'").get(c.id).n;
  if ([1, 3, 6, 10].includes(n)) {
    try {
      const out = await call('claude-haiku-5-5',
        'Read what a customer wrote to a business. Return ONLY JSON {"tags":[up to 3 short lowercase interests or topics],"name":"their name if they state it, else null","score":"Hot|Warm|Cold"}. Hot = asks price/booking/quote/visit or shares contact; Warm = genuine inquiry; Cold = casual/unclear.',
        [{ role: 'user', content: text.slice(0, 500) }], 140);
      const j = JSON.parse(out.replace(/```json|```/g, '').trim());
      if (Array.isArray(j.tags)) {
        const have = String(fresh.tags || '').split(',').map((x) => x.trim()).filter(Boolean);
        const add = j.tags.map((x) => String(x).toLowerCase().trim().slice(0, 30)).filter((x) => x && !have.includes(x));
        if (add.length) set.tags = [...have, ...add].slice(0, 8).join(', ');
      }
      if (j.name && PLACEHOLDER.test(fresh.name || '') && /^[^\d]{2,60}$/.test(String(j.name))) set.name = String(j.name).trim();
      if (['Hot', 'Warm', 'Cold'].includes(j.score) && set.score !== 'Hot' && fresh.score !== 'Hot') set.score = j.score;
    } catch { /* not JSON: ignore */ }
  }
  const keys = Object.keys(set);
  if (!keys.length) return;
  db.prepare(`update clients set ${keys.map((k) => k + '=?').join(', ')} where id=?`).run(...keys.map((k) => set[k]), c.id);
  if (set.phone || set.email) notify(c.org_id, 'New contact details', `${set.name || fresh.name}: ${set.phone || set.email}`);
}

module.exports = { capture };
