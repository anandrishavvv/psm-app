const db = require('./db');
// Push notifications to every signed-in team member of one business, through Expo.
async function notify(orgId, title, body) {
  const to = db.prepare('select token from push_tokens where org_id=?').all(orgId).map((r) => r.token);
  if (!to.length) return;
  fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(to.map((t) => ({ to: t, title, body, sound: 'default' }))),
  }).catch(() => {});
}
module.exports = { notify };
