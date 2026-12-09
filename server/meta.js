// Multi-tenant webhook for WhatsApp Cloud API, Facebook Messenger, Instagram DMs, and comments.
const crypto = require('crypto');
const express = require('express');
const db = require('./db');
const { converse, commentAnswer } = require('./ai');
const plans = require('./plans');
const { notify } = require('./push');

const router = express.Router();
const G = 'https://graph.facebook.com/v21.0';
const FALLBACK_ORG = Number(process.env.META_ORG_ID || 1);

function getChannelCfg(orgId) {
  const row = db.prepare('select * from meta_channels where org_id=?').get(orgId) || {};
  return {
    wa_phone_id: row.wa_phone_id || (orgId === FALLBACK_ORG ? process.env.WA_PHONE_ID || '' : ''),
    wa_token: row.wa_token || (orgId === FALLBACK_ORG ? process.env.WA_TOKEN || '' : ''),
    page_id: row.page_id || '',
    page_token: row.page_token || (orgId === FALLBACK_ORG ? process.env.PAGE_TOKEN || '' : ''),
    ig_id: row.ig_id || '',
  };
}

function resolveOrg(kind, externalId) {
  if (externalId) {
    const col = kind === 'whatsapp' ? 'wa_phone_id' : kind === 'instagram' ? 'ig_id' : 'page_id';
    const row = db.prepare(`select org_id from meta_channels where ${col}=?`).get(String(externalId));
    if (row) return row.org_id;
  }
  return FALLBACK_ORG;
}

async function post(url, headers, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
  if (!r.ok) {
    const msg = (await r.text()).slice(0, 200);
    throw new Error('Could not send: ' + msg);
  }
}

async function send(channel, to, text, orgId = FALLBACK_ORG) {
  const cfg = getChannelCfg(orgId);
  if (channel === 'whatsapp') {
    if (!cfg.wa_phone_id || !cfg.wa_token) throw new Error('WhatsApp credentials not configured for this business');
    return post(`${G}/${cfg.wa_phone_id}/messages`, { Authorization: `Bearer ${cfg.wa_token}` }, { messaging_product: 'whatsapp', to, text: { body: text } });
  }
  if (!cfg.page_token) throw new Error('Facebook/Instagram page token not configured for this business');
  return post(`${G}/me/messages?access_token=${cfg.page_token}`, {}, { recipient: { id: to }, message: { text }, messaging_type: 'RESPONSE' });
}

const commentCfg = (orgId) => {
  try { return { on: false, dm: true, ...JSON.parse((db.prepare('select value from settings where key=?').get('comments:' + orgId) || {}).value || '{}') }; }
  catch { return { on: false, dm: true }; }
};

function clientFor(orgId, channel, id, name) {
  let c = db.prepare(`select * from clients where ${channel}=? and org_id=?`).get(id, orgId);
  if (!c) {
    const i = db.prepare(`insert into clients(name, ${channel}, source, status, key, org_id, created_at) values(?,?,?,?,?,?,?)`)
      .run(name || `${channel} ${id.slice(-4)}`, id, channel, 'New', crypto.randomBytes(12).toString('hex'), orgId, Date.now());
    c = db.prepare('select * from clients where id=?').get(i.lastInsertRowid);
  }
  return c;
}

async function handle(orgId, channel, id, name, text) {
  const org = db.prepare('select * from orgs where id=?').get(orgId);
  if (!org || org.suspended || !plans.business(org).channels) return;
  const out = await converse(clientFor(orgId, channel, id, name), text);
  if (out) await send(channel, id, out.reply, orgId);
}

async function onComment(orgId, platform, pageId, v) {
  const org = db.prepare('select * from orgs where id=?').get(orgId);
  if (!org || org.suspended) return;
  const p = plans.business(org);
  const cfg = commentCfg(orgId);
  if (!p.channels || !p.comments || !cfg.on) return;
  const id = String(v.comment_id || v.id || '');
  const text = String(v.message || v.text || '').trim();
  const from = v.from || {};
  if (!id || !text || !from.id || String(from.id) === String(pageId)) return;
  if (platform === 'facebook' ? v.parent_id && v.parent_id !== v.post_id : v.parent_id) return;
  if (db.prepare('insert or ignore into comment_log(comment_id,org_id,at) values(?,?,?)').run(id, orgId, Date.now()).changes === 0) return;
  if (!plans.use(`o:${orgId}:${new Date().toISOString().slice(0, 7)}`, p.chatsPerMonth)) return;

  const out = await commentAnswer(text, orgId);
  if (!out.reply) return;
  const channel = platform === 'facebook' ? 'messenger' : 'instagram';
  const c = clientFor(orgId, channel, String(from.id), from.name || from.username);
  const log = db.prepare('insert into messages(client_id,role,text,at) values(?,?,?,?)');
  log.run(c.id, 'user', `(comment on your post) ${text.slice(0, 500)}`, Date.now());
  db.prepare('update clients set last_message=?, updated_at=? where id=?').run(text.slice(0, 200), Date.now(), c.id);

  const token = getChannelCfg(orgId).page_token;
  if (!token) return;
  await post(platform === 'facebook' ? `${G}/${id}/comments?access_token=${token}` : `${G}/${id}/replies?access_token=${token}`, {}, { message: out.reply });
  if (cfg.dm && out.dm) {
    await post(`${G}/me/messages?access_token=${token}`, {}, { recipient: { comment_id: id }, message: { text: out.dm }, messaging_type: 'RESPONSE' });
    log.run(c.id, 'bot', out.dm, Date.now());
  }
  notify(orgId, 'New lead from a comment', `${c.name}: ${text.slice(0, 80)}`);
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
        const orgId = resolveOrg('whatsapp', v.metadata && v.metadata.phone_number_id);
        for (const m of v.messages || []) if (m.type === 'text') await handle(orgId, 'whatsapp', m.from, v.contacts?.[0]?.profile?.name, m.text.body);
      }
    } else {
      for (const e of b.entry || []) {
        const kind = b.object === 'instagram' ? 'instagram' : 'messenger';
        const orgId = resolveOrg(kind, e.id);
        for (const ev of e.messaging || [])
          if (ev.message?.text && !ev.message.is_echo) await handle(orgId, kind, ev.sender.id, null, ev.message.text);
        for (const ch of e.changes || []) {
          const v = ch.value || {};
          if (b.object === 'page' && ch.field === 'feed' && v.item === 'comment' && v.verb === 'add') await onComment(orgId, 'facebook', e.id, v);
          if (b.object === 'instagram' && ch.field === 'comments') await onComment(orgId, 'instagram', e.id, v);
        }
      }
    }
  } catch (e) {
    console.error(e.message);
    db.logAudit(0, 'webhook_error', e.message);
  }
});

module.exports = { router, send, commentCfg, getChannelCfg };
