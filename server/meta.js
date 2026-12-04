// One webhook for WhatsApp Cloud API, Facebook Messenger, Instagram DMs, and comments on your posts.
const crypto = require('crypto');
const express = require('express');
const db = require('./db');
const { converse, commentAnswer } = require('./ai');
const plans = require('./plans');
const { notify } = require('./push');

const router = express.Router();
const G = 'https://graph.facebook.com/v21.0';
// Webhooks serve one business. Set META_ORG_ID to its id (default 1).
const ORG = Number(process.env.META_ORG_ID || 1);

async function post(url, headers, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('Could not send: ' + (await r.text()).slice(0, 200));
}

const send = (channel, to, text) => channel === 'whatsapp'
  ? post(`${G}/${process.env.WA_PHONE_ID}/messages`, { Authorization: `Bearer ${process.env.WA_TOKEN}` }, { messaging_product: 'whatsapp', to, text: { body: text } })
  : post(`${G}/me/messages?access_token=${process.env.PAGE_TOKEN}`, {}, { recipient: { id: to }, message: { text }, messaging_type: 'RESPONSE' });

// Owner's choice for comment replies: {on, dm}. Off until the owner switches it on.
const commentCfg = (orgId) => {
  try { return { on: false, dm: true, ...JSON.parse((db.prepare('select value from settings where key=?').get('comments:' + orgId) || {}).value || '{}') }; }
  catch { return { on: false, dm: true }; }
};

function clientFor(channel, id, name) {
  let c = db.prepare(`select * from clients where ${channel}=? and org_id=?`).get(id, ORG);
  if (!c) {
    const i = db.prepare(`insert into clients(name, ${channel}, source, status, key, org_id, created_at) values(?,?,?,?,?,?,?)`)
      .run(name || `${channel} ${id.slice(-4)}`, id, channel, 'New', crypto.randomBytes(12).toString('hex'), ORG, Date.now());
    c = db.prepare('select * from clients where id=?').get(i.lastInsertRowid);
  }
  return c;
}

async function handle(channel, id, name, text) {
  const org = db.prepare('select * from orgs where id=?').get(ORG);
  if (!org || !plans.business(org).channels) return; // needs the Business plan
  const out = await converse(clientFor(channel, id, name), text);
  if (out) await send(channel, id, out.reply);
}

// Someone commented on a post. Reply under it, and send them a private message to continue.
async function onComment(platform, pageId, v) {
  const org = db.prepare('select * from orgs where id=?').get(ORG);
  if (!org) return;
  const p = plans.business(org);
  const cfg = commentCfg(ORG);
  if (!p.channels || !p.comments || !cfg.on) return;
  const id = String(v.comment_id || v.id || '');
  const text = String(v.message || v.text || '').trim();
  const from = v.from || {};
  if (!id || !text || !from.id || String(from.id) === String(pageId)) return;          // our own comment
  if (platform === 'facebook' ? v.parent_id && v.parent_id !== v.post_id : v.parent_id) return; // a reply to a reply
  if (db.prepare('insert or ignore into comment_log(comment_id,org_id,at) values(?,?,?)').run(id, ORG, Date.now()).changes === 0) return; // webhook retry
  if (!plans.use(`o:${ORG}:${new Date().toISOString().slice(0, 7)}`, p.chatsPerMonth)) return;

  const out = await commentAnswer(text, ORG);
  if (!out.reply) return;
  const channel = platform === 'facebook' ? 'messenger' : 'instagram';
  const c = clientFor(channel, String(from.id), from.name || from.username);
  const log = db.prepare('insert into messages(client_id,role,text,at) values(?,?,?,?)');
  log.run(c.id, 'user', `(comment on your post) ${text.slice(0, 500)}`, Date.now());
  db.prepare("update clients set last_message=?, updated_at=? where id=?").run(text.slice(0, 200), Date.now(), c.id);

  const token = process.env.PAGE_TOKEN;
  await post(platform === 'facebook' ? `${G}/${id}/comments?access_token=${token}` : `${G}/${id}/replies?access_token=${token}`, {}, { message: out.reply });
  if (cfg.dm && out.dm) {
    await post(`${G}/me/messages?access_token=${token}`, {}, { recipient: { comment_id: id }, message: { text: out.dm }, messaging_type: 'RESPONSE' });
    log.run(c.id, 'bot', out.dm, Date.now());
  }
  notify(ORG, 'New lead from a comment', `${c.name}: ${text.slice(0, 80)}`);
}

router.get('/webhook/meta', (q, s) =>
  q.query['hub.verify_token'] === process.env.META_VERIFY_TOKEN ? s.send(q.query['hub.challenge']) : s.sendStatus(403));

router.post('/webhook/meta', async (req, res) => {
  const sig = req.get('x-hub-signature-256') || '';
  const want = 'sha256=' + crypto.createHmac('sha256', process.env.META_APP_SECRET || '').update(req.raw || '').digest('hex');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return res.sendStatus(401);
  res.sendStatus(200);
  const b = req.body;
  try {
    if (b.object === 'whatsapp_business_account') {
      for (const e of b.entry || []) for (const ch of e.changes || []) {
        const v = ch.value || {};
        for (const m of v.messages || []) if (m.type === 'text') await handle('whatsapp', m.from, v.contacts?.[0]?.profile?.name, m.text.body);
      }
    } else {
      for (const e of b.entry || []) {
        for (const ev of e.messaging || [])
          if (ev.message?.text && !ev.message.is_echo) await handle(b.object === 'instagram' ? 'instagram' : 'messenger', ev.sender.id, null, ev.message.text);
        for (const ch of e.changes || []) {
          const v = ch.value || {};
          if (b.object === 'page' && ch.field === 'feed' && v.item === 'comment' && v.verb === 'add') await onComment('facebook', e.id, v);
          if (b.object === 'instagram' && ch.field === 'comments') await onComment('instagram', e.id, v);
        }
      }
    }
  } catch (e) { console.error(e.message); }
});

module.exports = { router, send, commentCfg };
