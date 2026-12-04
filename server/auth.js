const crypto = require('crypto');
const SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.TOKEN_SECRET) console.warn('Set TOKEN_SECRET, or everyone is signed out on every restart.');

const hash = (p, salt = crypto.randomBytes(8).toString('hex')) =>
  salt + ':' + crypto.scryptSync(p, salt, 32).toString('hex');
const check = (p, h) => {
  const a = Buffer.from(hash(p, h.split(':')[0]));
  const b = Buffer.from(h);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const mac = (b) => crypto.createHmac('sha256', SECRET).update(b).digest('base64url');
const sign = (u) => {
  const b = Buffer.from(JSON.stringify({ id: u.id, exp: Date.now() + 30 * 864e5 })).toString('base64url');
  return b + '.' + mac(b);
};
const verify = (t) => {
  const [b, sig] = (t || '').split('.');
  if (!b || !sig) return null;
  const want = mac(b);
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  const p = JSON.parse(Buffer.from(b, 'base64url').toString());
  return p.exp > Date.now() ? p : null;
};
module.exports = { hash, check, sign, verify };
