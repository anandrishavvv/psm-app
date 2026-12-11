// Super Admin Panel (/superadmin) + Admin APIs for managing all SaaS clients, usage, billing & logs.
const express = require('express');
const db = require('./db');
const { hash } = require('./auth');
const plans = require('./plans');
const { activatePlan } = require('./billing');

const router = express.Router();

const checkAdmin = (req, res, next) => {
  const key = req.get('x-admin-key') || req.query.key || '';
  if (!process.env.ADMIN_KEY || key !== process.env.ADMIN_KEY) return res.status(401).json({ error: 'Invalid ADMIN_KEY' });
  next();
};

router.get('/admin/overview', checkAdmin, (req, res) => {
  const month = new Date().toISOString().slice(0, 7);
  const orgs = db.prepare('select * from orgs order by id desc').all().map((o) => {
    const owner = db.prepare("select id,username,name,email from users where org_id=? and role='owner' limit 1").get(o.id) || {};
    const leads = db.prepare('select count(*) n from clients where org_id=?').get(o.id).n;
    const chats = plans.count(`o:${o.id}:${month}`);
    const eff = plans.business(o);
    return {
      id: o.id,
      name: o.name,
      slug: o.slug,
      plan: o.plan,
      effectivePlan: eff.plan,
      trial_ends: o.trial_ends,
      suspended: !!o.suspended,
      owner,
      leads,
      chatsThisMonth: chats,
      estApiCostUsd: Number((chats * 0.0005).toFixed(4)),
    };
  });
  const invoices = db.prepare('select i.*, o.name org_name from invoices i left join orgs o on o.id=i.org_id order by i.id desc limit 50').all();
  const logs = db.prepare('select * from audit_logs order by id desc limit 50').all();
  res.json({
    dbMode: db.hasPostgres ? 'PostgreSQL (Persistent)' : 'SQLite (Local)',
    totalOrgs: orgs.length,
    totalLeads: orgs.reduce((a, b) => a + b.leads, 0),
    totalChatsMonth: orgs.reduce((a, b) => a + b.chatsThisMonth, 0),
    orgs,
    invoices,
    logs,
  });
});

router.put('/admin/org-status', checkAdmin, (req, res) => {
  const { org_id, suspended } = req.body || {};
  db.prepare('update orgs set suspended=? where id=?').run(suspended ? 1 : 0, Number(org_id));
  db.logAudit(Number(org_id), 'admin', suspended ? 'Business suspended' : 'Business activated');
  res.json({ ok: true });
});

router.post('/admin/invoices/:id/approve', checkAdmin, (req, res) => {
  try {
    const inv = activatePlan(Number(req.params.id), req.body?.ref || undefined);
    res.json({ ok: true, invoice: inv });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

router.put('/admin/org/:id', checkAdmin, (req, res) => {
  const id = Number(req.params.id);
  const b = req.body || {};
  const org = db.prepare('select * from orgs where id=?').get(id);
  if (!org) return res.status(404).json({ error: 'Business not found' });
  const name = String(b.name || org.name).trim().slice(0, 80);
  const plan = ['trial', 'starter', 'business', 'enterprise'].includes(b.plan) ? b.plan : org.plan;
  const days = b.days !== undefined && b.days !== '' ? Number(b.days) : null;
  const ends = days !== null && !isNaN(days) ? Date.now() + days * 864e5 : org.trial_ends;
  db.prepare('update orgs set name=?, plan=?, trial_ends=? where id=?').run(name, plan, ends, id);
  db.logAudit(id, 'admin', `Business updated (${name}, ${plan})`);
  res.json({ ok: true });
});

router.post('/admin/orgs', checkAdmin, (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim().slice(0, 80);
  const username = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40);
  const password = String(b.password || '');
  if (!name || !username || password.length < 6) return res.status(400).json({ error: 'Name, username, and 6+ char password required' });
  if (db.prepare('select 1 from users where username=?').get(username)) return res.status(400).json({ error: 'Username already taken' });
  const plan = ['trial', 'starter', 'business', 'enterprise'].includes(b.plan) ? b.plan : 'business';
  const days = Number(b.days || 30);
  const info = db.prepare('insert into orgs(name,plan,trial_ends,created_at) values(?,?,?,?)').run(name, plan, Date.now() + days * 864e5, Date.now());
  const orgId = info.lastInsertRowid;
  db.prepare('update orgs set slug=? where id=?').run(db.slugify(name, orgId), orgId);
  db.prepare('insert into users(username,hash,role,name,org_id) values(?,?,?,?,?)').run(username, hash(password), 'owner', name + ' Owner', orgId);
  db.logAudit(orgId, 'admin', `Business created: ${name}`);
  res.json({ ok: true, orgId });
});

router.put('/admin/meta/:orgId', checkAdmin, (req, res) => {
  const orgId = Number(req.params.orgId);
  const b = req.body || {};
  db.prepare(`insert into meta_channels(org_id,wa_phone_id,wa_token,page_id,page_token,ig_id,updated_at) values(?,?,?,?,?,?,?)
    on conflict(org_id) do update set wa_phone_id=excluded.wa_phone_id, wa_token=excluded.wa_token,
    page_id=excluded.page_id, page_token=excluded.page_token, ig_id=excluded.ig_id, updated_at=excluded.updated_at`)
    .run(orgId, String(b.wa_phone_id || ''), String(b.wa_token || ''), String(b.page_id || ''), String(b.page_token || ''), String(b.ig_id || ''), Date.now());
  res.json({ ok: true });
});

function superadminPage() {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PSM APP — Super Admin</title>
<style>
:root{--ink:#0F2D34;--mist:#F2F6F6;--paper:#fff;--gold:#E8A317;--line:#DCE7E6;--mute:#617B80}
*{box-sizing:border-box}body{margin:0;font:14px/1.45 system-ui,sans-serif;background:var(--mist);color:var(--ink)}
header{background:var(--ink);color:#fff;padding:14px 18px;display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--gold)}
.wrap{max-width:1100px;margin:0 auto;padding:16px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:12px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
.kpi{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:14px}.kpi b{font-size:22px;display:block}
input,select{padding:9px 11px;border:1px solid var(--line);border-radius:8px;font:inherit}
button{background:var(--ink);color:#fff;border:0;border-radius:8px;padding:8px 12px;font:inherit;font-weight:600;cursor:pointer}
button.alt{background:#fff;color:var(--ink);border:1px solid var(--line)}
button.bad{background:#B3261E}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:10px 8px;border-bottom:1px solid var(--line);text-align:left}
.pill{padding:2px 8px;border-radius:10px;font-size:12px;font-weight:700;background:#FEF3C7}
.pill.bad{background:#FEE2E2;color:#991B1B}.pill.ok{background:#DCFCE7;color:#166534}
[hidden]{display:none!important}
</style></head><body>
<header><div><b>PSM APP · Super Admin</b><div style="font-size:12px;opacity:.75" id="dbMode">SaaS Control Center</div></div>
<button class="alt" id="outBtn" hidden>Lock</button></header>
<div class="wrap">
  <div id="authBox" class="card" style="max-width:380px;margin:40px auto">
    <h3 style="margin:0 0 8px">Super Admin Access</h3>
    <input id="akey" type="password" placeholder="Enter ADMIN_KEY" style="width:100%">
    <button id="goBtn" style="width:100%;margin-top:10px">Unlock Panel</button>
    <div id="err" style="color:#B3261E;margin-top:8px"></div>
  </div>
  <div id="mainBox" hidden>
    <div class="kpis" id="kpis"></div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px">
        <h3 style="margin:0">Registered Businesses</h3>
        <div style="display:flex;gap:8px"><button class="alt" id="addOrgToggle">+ New Business</button><button class="alt" id="refBtn">↻ Refresh</button></div>
      </div>
      <div id="newOrgBox" hidden style="padding:12px;border:1px solid var(--line);border-radius:10px;margin-bottom:12px">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <input id="noName" placeholder="Business Name" style="flex:1;min-width:150px">
          <input id="noUser" placeholder="Owner Username" style="flex:1;min-width:130px">
          <input id="noPass" type="password" placeholder="Password (6+)" style="flex:1;min-width:130px">
          <select id="noPlan"><option value="business">business</option><option value="starter">starter</option><option value="enterprise">enterprise</option><option value="trial">trial</option></select>
          <input id="noDays" type="number" value="30" style="width:80px" title="Days">
          <button id="noSave" type="button">Create</button>
        </div>
      </div>
      <div id="editOrgBox" hidden style="padding:12px;border:1px solid var(--gold);border-radius:10px;margin-bottom:12px;background:#FFFBEB">
        <b id="eoTitle">Edit Business</b>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
          <input id="eoName" placeholder="Business Name" style="flex:1;min-width:150px">
          <select id="eoPlan"><option value="trial">trial</option><option value="starter">starter</option><option value="business">business</option><option value="enterprise">enterprise</option></select>
          <input id="eoDays" type="number" placeholder="Extend Days (e.g. 30)" style="width:140px">
          <button id="eoSave" type="button">Save Changes</button>
          <button id="eoCancel" class="alt" type="button">Cancel</button>
        </div>
      </div>
      <div style="overflow:auto"><table><thead><tr><th>Business</th><th>Owner</th><th>Plan & Expiry</th><th>Leads</th><th>Chats (Mo) / Est. Cost</th><th>Actions</th></tr></thead><tbody id="orgsBody"></tbody></table></div>
    </div>
    <div class="card">
      <h3 style="margin:0 0 8px">Recent Invoices</h3>
      <div style="overflow:auto"><table><thead><tr><th>ID</th><th>Business</th><th>Plan</th><th>Amount</th><th>Provider</th><th>Status</th><th>Receipt</th></tr></thead><tbody id="invBody"></tbody></table></div>
    </div>
    <div class="card">
      <h3 style="margin:0 0 8px">System & Webhook Logs</h3>
      <div id="logsBox" style="max-height:220px;overflow:auto;font-family:monospace;font-size:12px"></div>
    </div>
  </div>
</div>
<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var key = sessionStorage.getItem('psm_akey') || '';
  function req(path, opts){
    opts = opts || {};
    opts.headers = Object.assign({'content-type':'application/json','x-admin-key':key}, opts.headers||{});
    return fetch(path, opts).then(function(r){ return r.json().then(function(d){ if(!r.ok) throw new Error(d.error||'Failed'); return d; }); });
  }
  function load(){
    req('/admin/overview').then(function(d){
      $('authBox').hidden = true; $('mainBox').hidden = false; $('outBtn').hidden = false;
      $('dbMode').textContent = 'Database: ' + d.dbMode;
      $('kpis').innerHTML =
        '<div class="kpi"><small>Businesses</small><b>'+d.totalOrgs+'</b></div>' +
        '<div class="kpi"><small>Total Leads</small><b>'+d.totalLeads+'</b></div>' +
        '<div class="kpi"><small>AI Chats (This Month)</small><b>'+d.totalChatsMonth+'</b></div>' +
        '<div class="kpi"><small>Est. Gemini Cost</small><b>$'+(d.totalChatsMonth*0.0005).toFixed(2)+'</b></div>';
      $('orgsBody').innerHTML = d.orgs.map(function(o){
        return '<tr><td><b>'+o.name+'</b><br><small><a href="/b/'+o.slug+'" target="_blank">/b/'+o.slug+'</a></small></td>' +
          '<td>'+(o.owner.username||'—')+'</td>' +
          '<td><span class="pill '+(o.suspended?'bad':'ok')+'">'+(o.suspended?'SUSPENDED':o.effectivePlan.toUpperCase())+'</span><br><small>Ends: '+new Date(o.trial_ends||Date.now()).toLocaleDateString()+'</small></td>' +
          '<td>'+o.leads+'</td>' +
          '<td>'+o.chatsThisMonth+' ($'+o.estApiCostUsd+')</td>' +
          '<td style="display:flex;gap:4px;flex-wrap:wrap">' +
            '<button class="alt" onclick="openEdit('+o.id+',\\''+o.name.replace(/'/g,"\\\\'")+'\\',\\''+o.plan+'\\')">Edit</button>' +
            '<button onclick="setPlan('+o.id+',\\'business\\',30)">+30d</button>' +
            '<button class="'+(o.suspended?'':'bad')+'" onclick="toggleSus('+o.id+','+(!o.suspended)+')">'+(o.suspended?'Activate':'Suspend')+'</button>' +
          '</td></tr>';
      }).join('');
      $('invBody').innerHTML = d.invoices.map(function(i){
        return '<tr><td>#'+i.id+'</td><td>'+(i.org_name||i.org_id)+'</td><td>'+i.plan+'</td><td>'+i.currency+' '+i.amount+'</td><td>'+i.provider+' ('+(i.provider_ref||'')+')</td><td>'+i.status+'</td><td style="display:flex;gap:6px"><a href="/invoices/'+i.id+'/receipt?key='+encodeURIComponent(key)+'" target="_blank">View</a>'+(i.status!=='paid'?'<button onclick="approveInv('+i.id+')">Approve</button>':'')+'</td></tr>';
      }).join('') || '<tr><td colspan="7">No invoices yet.</td></tr>';
      $('logsBox').innerHTML = d.logs.map(function(l){ return '<div>['+new Date(l.created_at).toLocaleString()+'] ('+l.kind+') '+l.message+'</div>'; }).join('') || 'No logs yet.';
    }).catch(function(e){ $('err').textContent = e.message; $('authBox').hidden=false; $('mainBox').hidden=true; });
  }
  var editOrgId = null;
  window.openEdit = function(id, name, plan){
    editOrgId = id; $('eoTitle').textContent = 'Edit Business #' + id;
    $('eoName').value = name; $('eoPlan').value = plan; $('eoDays').value = '';
    $('editOrgBox').hidden = false;
  };
  $('eoCancel').onclick = function(){ $('editOrgBox').hidden = true; };
  $('eoSave').onclick = function(){
    if(!editOrgId) return;
    req('/admin/org/' + editOrgId, { method:'PUT', body: JSON.stringify({ name:$('eoName').value, plan:$('eoPlan').value, days:$('eoDays').value }) })
      .then(function(){ $('editOrgBox').hidden = true; load(); })
      .catch(function(e){ alert(e.message); });
  };
  $('addOrgToggle').onclick = function(){ $('newOrgBox').hidden = !$('newOrgBox').hidden; };
  $('noSave').onclick = function(){
    req('/admin/orgs', { method:'POST', body: JSON.stringify({ name:$('noName').value, username:$('noUser').value, password:$('noPass').value, plan:$('noPlan').value, days:$('noDays').value }) })
      .then(function(){ $('noName').value=''; $('noUser').value=''; $('noPass').value=''; $('newOrgBox').hidden=true; load(); })
      .catch(function(e){ alert(e.message); });
  };
  window.setPlan = function(id, plan, days){ req('/admin/org-plan',{method:'PUT',body:JSON.stringify({org_id:id,plan:plan,days:days})}).then(load); };
  window.toggleSus = function(id, s){ req('/admin/org-status',{method:'PUT',body:JSON.stringify({org_id:id,suspended:s})}).then(load); };
  window.approveInv = function(id){ req('/admin/invoices/'+id+'/approve',{method:'POST',body:JSON.stringify({})}).then(load); };
  $('goBtn').onclick = function(){ key = $('akey').value.trim(); sessionStorage.setItem('psm_akey', key); load(); };
  $('refBtn').onclick = load;
  $('outBtn').onclick = function(){ sessionStorage.removeItem('psm_akey'); location.reload(); };
  if (key) load();
})();
</script></body></html>`;
}

module.exports = { router, superadminPage };
