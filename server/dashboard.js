// Full-featured Business Owner & Staff Web Dashboard: https://YOUR-SERVER/dashboard
function dashboardPage() {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PSM App — Business Dashboard</title>
<style>
:root{--ink:#0F2D34;--mist:#F2F6F6;--paper:#fff;--gold:#E8A317;--line:#DCE7E6;--mute:#617B80;--text:#0F2D34;--bad:#B3261E;--ok:#067647}
@media (prefers-color-scheme:dark){:root{--ink:#0B2227;--mist:#10282D;--paper:#16363C;--line:#2A4B52;--mute:#9DB6BA;--text:#EAF2F1}}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--mist);color:var(--text)}
header{background:var(--ink);color:#fff;padding:14px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid var(--gold)}
header b{font-size:18px}header small{display:block;opacity:.75;font-size:12px}
.wrap{max-width:1060px;margin:0 auto;padding:16px}
.card{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:16px;margin-bottom:12px}
input,select,textarea{width:100%;font:inherit;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--text);margin-top:6px}
button{font:inherit;font-weight:600;border:0;border-radius:8px;padding:9px 14px;cursor:pointer;background:var(--ink);color:#fff}
button.alt{background:transparent;color:var(--text);border:1px solid var(--line)}
button.sm{padding:6px 10px;font-size:13px}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}
.tab{background:var(--paper);color:var(--text);border:1px solid var(--line)}
.tab.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.grid{display:grid;grid-template-columns:1fr;gap:12px}
@media(min-width:780px){.grid.two{grid-template-columns:1fr 1fr}}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-bottom:12px}
.kpi{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:12px}.kpi b{font-size:22px;display:block}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.badge{display:inline-block;padding:2px 8px;border-radius:12px;font-size:12px;font-weight:600;background:#FEF3C7;color:#0F2D34}
.badge.warn{background:#FEE2E2;color:#991B1B}
.item{border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:8px;cursor:pointer;background:var(--paper)}
.item.on{border-color:var(--gold);box-shadow:0 0 0 2px rgba(232,163,23,.25)}
.msg{max-width:85%;padding:9px 12px;border-radius:12px;margin:6px 0;white-space:pre-wrap;font-size:14px}
.msg.user{margin-left:auto;background:var(--ink);color:#fff}
.msg.bot,.msg.staff{background:var(--mist);border:1px solid var(--line)}
.mute{color:var(--mute);font-size:13px}
.err{color:var(--bad);font-size:13px;margin-top:8px}
code{background:var(--mist);padding:3px 6px;border-radius:6px;font-size:12px;display:block;overflow:auto;margin-top:6px}
[hidden]{display:none!important}
</style>
</head>
<body>
<header>
  <div><b id="orgName">PSM APP Dashboard</b><small id="orgSub">Business Owner & Staff Portal</small></div>
  <div class="row" id="hdrActions" hidden>
    <a id="talkHref" href="#" target="_blank" style="color:#fff;font-size:13px;font-weight:600;text-decoration:none;background:rgba(255,255,255,.15);padding:7px 11px;border-radius:8px">Open Talk Link ↗</a>
    <button class="alt sm" id="logoutBtn" style="color:#fff;border-color:rgba(255,255,255,.35)">Sign out</button>
  </div>
</header>

<div class="wrap">
  <div id="loginBox" class="card" style="max-width:420px;margin:32px auto">
    <h2 style="margin:0 0 6px">Sign in</h2>
    <p class="mute" style="margin:0 0 12px">Log in with your business owner or staff account.</p>
    <form id="loginForm">
      <label class="mute">Username</label>
      <input id="u" placeholder="e.g. swaa_owner" autocomplete="username" required>
      <label class="mute" style="display:block;margin-top:10px">Password</label>
      <input id="p" type="password" placeholder="Password" autocomplete="current-password" required>
      <div id="loginErr" class="err" hidden></div>
      <button type="submit" style="width:100%;margin-top:14px">Sign in</button>
    </form>
  </div>

  <div id="appBox" hidden>
    <div class="tabs">
      <button class="tab on" data-tab="clients">Clients & Leads</button>
      <button class="tab" data-tab="bookings">Bookings</button>
      <button class="tab" data-tab="vault">Knowledge Vault</button>
      <button class="tab" data-tab="events">Events</button>
      <button class="tab" data-tab="analytics">Analytics & QR</button>
      <button class="tab" data-tab="team">Team & Channels</button>
      <button class="tab" data-tab="billing">Billing</button>
      <button class="alt sm" id="refreshBtn" style="margin-left:auto">↻ Refresh</button>
    </div>

    <div id="tab-clients" class="grid two">
      <div>
        <div class="card row" style="padding:10px 12px">
          <input id="searchQ" placeholder="Search name, phone, email, tags..." style="margin:0;flex:1">
          <button class="sm" id="addClientBtn" type="button">+ Add</button>
          <button class="alt sm" id="exportBtn">⬇ CSV</button>
        </div>
        <div id="clientsList"></div>
      </div>
      <div class="card" id="clientDetail">
        <div class="mute">Select a client on the left to view contact details, chat history, and send live replies.</div>
      </div>
    </div>

    <div id="tab-bookings" hidden><div class="card" id="bookingsList"></div></div>

    <div id="tab-vault" hidden>
      <div class="grid two">
        <div class="card">
          <h3 style="margin:0 0 8px">Add Website URL (Auto-Crawl)</h3>
          <form id="vaultForm">
            <input id="vTopic" placeholder="Topic (e.g. Packages)" required>
            <input id="vTitle" placeholder="Title (e.g. Nepal Tours)" required>
            <input id="vUrl" placeholder="Website URL (https://...)" required>
            <button type="submit" style="margin-top:10px">Add &amp; Crawl</button>
          </form>
        </div>
        <div class="card">
          <h3 style="margin:0 0 8px">Upload Text / File (.txt, .md, .csv)</h3>
          <form id="vaultTextForm">
            <input id="vtTopic" placeholder="Topic (e.g. Pricing / FAQ)" required>
            <input id="vtTitle" placeholder="Title" required>
            <input id="vtFile" type="file" accept=".txt,.md,.csv,.json" style="margin-top:6px">
            <textarea id="vtBody" rows="3" placeholder="Paste brochure, prices, services, or upload a text file above..." required></textarea>
            <button type="submit" style="margin-top:10px">Upload to Vault</button>
          </form>
        </div>
      </div>
      <div id="sourcesList"></div>
    </div>

    <div id="tab-events" hidden>
      <div class="card">
        <div class="row" style="justify-content:space-between;margin-bottom:8px">
          <h3 style="margin:0">Add / Upload Event</h3>
          <button type="button" class="alt sm" id="extractEvBtn">🤖 Extract Events from Vault (AI)</button>
        </div>
        <form id="eventForm" class="row">
          <input id="evTitle" placeholder="Event Title (e.g. Nepal Travel Mart)" style="flex:2;min-width:180px;margin:0" required>
          <select id="evKind" style="width:auto;margin:0"><option value="expo">expo</option><option value="summit">summit</option><option value="convention">convention</option><option value="conference">conference</option><option value="meeting">meeting</option><option value="other">other</option></select>
          <select id="evScope" style="width:auto;margin:0"><option value="national">national</option><option value="international">international</option></select>
          <input id="evCat" placeholder="Category (e.g. tourism)" style="flex:1;min-width:120px;margin:0">
          <input id="evCity" placeholder="City" style="flex:1;min-width:100px;margin:0">
          <input id="evCountry" placeholder="Country" style="flex:1;min-width:100px;margin:0">
          <input id="evStart" type="date" style="width:auto;margin:0" required>
          <input id="evEnd" type="date" style="width:auto;margin:0">
          <input id="evUrl" placeholder="Event Link (https://...)" style="flex:2;min-width:160px;margin:0">
          <input id="evSum" placeholder="Short summary (1 sentence)" style="flex:2;min-width:180px;margin:0">
          <label class="row" style="gap:4px;font-size:13px"><input id="evPub" type="checkbox" checked style="width:auto;margin:0"> Public</label>
          <button type="submit">Upload Event</button>
        </form>
      </div>
      <div id="eventsList"></div>
    </div>

    <div id="tab-analytics" hidden>
      <div class="kpis" id="kpiGrid"></div>
      <div class="grid two">
        <div class="card">
          <h3 style="margin:0 0 8px">QR Code for Your Talk Link</h3>
          <p class="mute">Print or share this QR code on your brochure, desk, or social media.</p>
          <img id="qrImg" alt="Talk Link QR Code" style="width:180px;height:180px;border:1px solid var(--line);border-radius:10px;display:block;margin-bottom:10px">
          <a id="qrDl" download="psm-talk-qr.png"><button class="alt sm" type="button">Download QR PNG</button></a>
        </div>
        <div class="card">
          <h3 style="margin:0 0 8px">Website Floating Chat Widget</h3>
          <p class="mute">Paste this script tag before &lt;/body&gt; on your website (e.g., swaaholidays.com):</p>
          <code id="widgetCode"></code>
        </div>
      </div>
    </div>

    <div id="tab-team" hidden>
      <div class="grid two">
        <div class="card">
          <h3 style="margin:0 0 8px">Team Members</h3>
          <form id="teamForm" class="row" style="margin-bottom:10px">
            <input id="tName" placeholder="Name" style="flex:1;margin:0" required>
            <input id="tUser" placeholder="Username" style="flex:1;margin:0" required>
            <input id="tPass" type="password" placeholder="Password" style="flex:1;margin:0" required>
            <select id="tRole" style="width:auto;margin:0"><option value="worker">worker</option><option value="receptionist">receptionist</option><option value="manager">manager</option><option value="marketing">marketing</option><option value="viewer">viewer</option></select>
            <button type="submit">Add</button>
          </form>
          <div id="teamList"></div>
        </div>
        <div class="card">
          <h3 style="margin:0 0 8px">WhatsApp / FB / IG Credentials</h3>
          <form id="metaForm">
            <input id="mWaPhone" placeholder="WhatsApp Phone Number ID">
            <input id="mWaTok" placeholder="WhatsApp Cloud Token">
            <input id="mPageId" placeholder="Facebook Page ID">
            <input id="mPageTok" placeholder="Facebook / IG Page Access Token">
            <input id="mIgId" placeholder="Instagram Business Account ID">
            <button type="submit" style="margin-top:10px">Save Channel Keys</button>
          </form>
        </div>
      </div>
      <div class="card">
        <h3 style="margin:0 0 8px">Business Info (AI Knowledge Base)</h3>
        <form id="infoForm">
          <textarea id="bizInfo" rows="4" placeholder="Business name, services, prices, hours, location..."></textarea>
          <button type="submit" style="margin-top:8px">Save Business Info</button>
        </form>
      </div>
      <div class="card">
        <h3 style="margin:0 0 8px">White-Label Branding (Chat Link &amp; Widget)</h3>
        <form id="brandForm" class="row">
          <input id="brColor" placeholder="Primary Color (#12343B)" style="flex:1;min-width:140px;margin:0">
          <input id="brAccent" placeholder="Accent Color (#E8A317)" style="flex:1;min-width:140px;margin:0">
          <input id="brLogo" placeholder="Logo Image URL (https://...)" style="flex:2;min-width:180px;margin:0">
          <input id="brWelcome" placeholder="Custom Welcome Greeting" style="flex:2;min-width:180px;margin:0">
          <button type="submit">Save Branding</button>
        </form>
      </div>
    </div>

    <div id="tab-billing" hidden>
      <div class="card">
        <h3 style="margin:0 0 8px">Upgrade or Renew Plan</h3>
        <div class="row">
          <select id="bPlan" style="width:auto;margin:0"><option value="starter">Starter</option><option value="business" selected>Business</option><option value="enterprise">Enterprise</option></select>
          <select id="bCycle" style="width:auto;margin:0"><option value="monthly">Monthly</option><option value="yearly">Yearly (2 Months Free)</option></select>
          <select id="bCur" style="width:auto;margin:0"><option value="INR">INR</option><option value="NPR">NPR</option><option value="USD">USD</option></select>
          <select id="bProv" style="width:auto;margin:0"><option value="auto">Auto (Card / Gateway)</option><option value="upi_manual">UPI / Bank Transfer</option><option value="razorpay">Razorpay</option><option value="khalti">Khalti (Nepal)</option><option value="esewa">eSewa (Nepal)</option><option value="stripe">Stripe</option></select>
          <button id="payBtn" type="button">Proceed to Checkout</button>
        </div>
        <div id="payMsg" class="mute" style="margin-top:8px"></div>
        <div id="upiBox" hidden style="margin-top:10px;padding:12px;border:1px solid var(--line);border-radius:10px">
          <div id="upiInfo" style="margin-bottom:8px;font-weight:600"></div>
          <div class="row"><input id="utrInp" placeholder="Enter UPI / Bank Transaction Ref (UTR)" style="flex:1;margin:0"><button id="utrBtn" type="button">Submit UTR</button></div>
        </div>
      </div>
      <div class="card">
        <h3 style="margin:0 0 8px">Invoices & Receipts</h3>
        <div id="invList"></div>
      </div>
    </div>
  </div>
</div>

<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var token = localStorage.getItem('psm_token') || '';
  var me = null, clients = [], selectedId = null, curTab = 'clients';

  function esc(s){ return String(s||'').replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function api(path, opts){
    opts = opts || {};
    opts.headers = Object.assign({'content-type':'application/json'}, opts.headers || {}, token ? {'authorization':'Bearer '+token} : {});
    return fetch(path, opts).then(function(r){ return r.json().then(function(d){ if(!r.ok) throw new Error(d.error || 'Request failed'); return d; }); });
  }

  function showLogin(){
    token = ''; localStorage.removeItem('psm_token');
    $('loginBox').hidden = false; $('appBox').hidden = true; $('hdrActions').hidden = true;
    $('orgName').textContent = 'PSM APP Dashboard'; $('orgSub').textContent = 'Business Owner & Staff Portal';
  }

  function loadAll(){
    return Promise.all([api('/me'), api('/clients'), api('/bookings'), api('/sources'), api('/events')]).then(function(res){
      me = res[0]; clients = res[1]; var bookings = res[2], sources = res[3], evs = res[4];
      if(me.role === 'personal') throw new Error('Personal accounts cannot open Business Dashboard');
      $('loginBox').hidden = true; $('appBox').hidden = false; $('hdrActions').hidden = false;
      $('orgName').textContent = (me.org && me.org.name) || 'Business Dashboard';
      $('orgSub').textContent = me.name + ' (' + me.role + ') · Plan: ' + ((me.features && me.features.plan) || 'trial');
      if(me.org && me.org.slug){
        $('talkHref').href = '/b/' + me.org.slug;
        $('qrImg').src = '/qr?slug=' + encodeURIComponent(me.org.slug);
        $('qrDl').href = '/qr?slug=' + encodeURIComponent(me.org.slug);
        $('widgetCode').textContent = '<script src="' + location.origin + '/widget.js" data-slug="' + me.org.slug + '"></' + 'script>';
      }
      drawClients(); drawBookings(bookings); drawSources(sources); drawEvents(evs); drawAnalytics(bookings);
      if(selectedId) openClient(selectedId);
      loadTeamAndBilling();
    }).catch(function(e){ showLogin(); $('loginErr').textContent = e.message; $('loginErr').hidden = false; });
  }

  function loadTeamAndBilling(){
    api('/team').then(function(list){
      $('teamList').innerHTML = list.map(function(m){
        return '<div class="item" style="cursor:default;display:flex;justify-content:space-between;align-items:center"><div><b>'+esc(m.name)+'</b> <span class="badge">'+esc(m.role)+'</span><div class="mute">@'+esc(m.username)+'</div></div>' +
          (m.role!=='owner'?'<button class="alt sm" onclick="delMember('+m.id+')">Remove</button>':'')+'</div>';
      }).join('');
    }).catch(function(){});
    api('/meta/channels').then(function(c){
      $('mWaPhone').value=c.wa_phone_id||''; $('mWaTok').value=c.wa_token||'';
      $('mPageId').value=c.page_id||''; $('mPageTok').value=c.page_token||''; $('mIgId').value=c.ig_id||'';
    }).catch(function(){});
    api('/brand').then(function(b){
      $('brColor').value=b.color||'#12343B'; $('brAccent').value=b.accent||'#E8A317';
      $('brLogo').value=b.logoUrl||''; $('brWelcome').value=b.welcome||'';
    }).catch(function(){});
    api('/settings').then(function(st){ $('bizInfo').value = st.info || ''; }).catch(function(){});
    api('/invoices').then(function(list){
      $('invList').innerHTML = list.map(function(i){
        return '<div class="item" style="cursor:default;display:flex;justify-content:space-between;align-items:center"><div><b>#'+i.id+' · '+esc(i.plan).toUpperCase()+'</b> ('+esc(i.currency)+' '+i.amount+')<div class="mute">'+esc(i.provider)+' · '+esc(i.status)+' · '+new Date(i.created_at).toLocaleDateString()+'</div></div>' +
          '<a href="/invoices/'+i.id+'/receipt?token='+encodeURIComponent(token)+'" target="_blank"><button class="alt sm" type="button">Receipt</button></a></div>';
      }).join('') || '<div class="mute">No invoices yet.</div>';
    }).catch(function(){});
  }
  window.delMember = function(id){ api('/team/' + id, { method:'DELETE' }).then(loadTeamAndBilling).catch(function(e){ alert(e.message); }); };

  function drawAnalytics(bookings){
    var needs = clients.filter(function(c){ return c.status === 'Needs human'; }).length;
    var booked = clients.filter(function(c){ return c.status === 'Booked'; }).length;
    $('kpiGrid').innerHTML =
      '<div class="kpi"><small class="mute">Total Leads</small><b>'+clients.length+'</b></div>' +
      '<div class="kpi"><small class="mute">Needs Human</small><b>'+needs+'</b></div>' +
      '<div class="kpi"><small class="mute">Booked Leads</small><b>'+booked+'</b></div>' +
      '<div class="kpi"><small class="mute">Total Bookings</small><b>'+bookings.length+'</b></div>';
  }

  function drawClients(){
    var q = ($('searchQ').value || '').trim().toLowerCase();
    var list = clients.filter(function(c){
      if(!q) return true;
      return [c.name,c.phone,c.whatsapp,c.email,c.tags,c.last_message].join(' ').toLowerCase().includes(q);
    });
    if(!list.length){ $('clientsList').innerHTML = '<div class="card mute">No clients yet. Share your Talk Link to capture leads!</div>'; return; }
    $('clientsList').innerHTML = list.map(function(c){
      var warn = c.status === 'Needs human' ? ' warn' : '';
      var sc = c.score === 'Hot' ? '🔥 Hot' : c.score === 'Cold' ? '❄️ Cold' : 'Warm';
      return '<div class="item'+(c.id===selectedId?' on':'')+'" data-id="'+c.id+'">' +
        '<div class="row" style="justify-content:space-between"><b>'+esc(c.name)+'</b><div class="row"><span class="badge'+(c.score==='Hot'?' warn':'')+'">'+sc+'</span><span class="badge'+warn+'">'+esc(c.status)+'</span></div></div>' +
        '<div class="mute" style="margin-top:4px">'+esc(c.phone || c.whatsapp || c.email || 'No contact yet')+(c.tags?' · '+esc(c.tags):'')+'</div>' +
        (c.last_message ? '<div class="mute" style="margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(c.last_message)+'</div>' : '') +
      '</div>';
    }).join('');
    Array.from($('clientsList').querySelectorAll('.item')).forEach(function(el){
      el.onclick = function(){ openClient(Number(el.getAttribute('data-id'))); };
    });
  }

  function openClient(id){
    selectedId = id; drawClients();
    var c = clients.find(function(x){ return x.id === id; });
    if(!c) return;
    api('/clients/' + id + '/messages').then(function(msgs){
      var statuses = ['New','Talking','Needs human','Booked','Closed'];
      $('clientDetail').innerHTML =
        '<div class="row" style="justify-content:space-between"><h3 style="margin:0">'+esc(c.name)+'</h3>' +
        '<div class="row"><button type="button" id="editClBtn" class="alt sm">Edit</button>' +
        '<select id="stSel" style="width:auto;margin:0;padding:5px 8px">' + statuses.map(function(s){ return '<option'+(s===c.status?' selected':'')+'>'+s+'</option>'; }).join('') + '</select></div></div>' +
        '<div class="mute" style="margin:6px 0 10px">Phone: '+esc(c.phone||'—')+' · Email: '+esc(c.email||'—')+' · Source: '+esc(c.source||'web')+'</div>' +
        '<div id="editClBox" hidden style="padding:10px;border:1px solid var(--line);border-radius:10px;margin-bottom:10px">' +
          '<input id="ecName" placeholder="Name" value="'+esc(c.name)+'">' +
          '<input id="ecPhone" placeholder="Phone / WhatsApp" value="'+esc(c.phone||'')+'">' +
          '<input id="ecEmail" placeholder="Email" value="'+esc(c.email||'')+'">' +
          '<input id="ecTags" placeholder="Tags (comma separated)" value="'+esc(c.tags||'')+'">' +
          '<textarea id="ecNotes" rows="2" placeholder="Notes">'+esc(c.notes||'')+'</textarea>' +
          '<button type="button" id="ecSave" class="sm" style="margin-top:6px">Save Client</button>' +
        '</div>' +
        (c.tags ? '<div style="margin-bottom:10px"><span class="badge">'+esc(c.tags)+'</span></div>' : '') +
        '<div style="border-top:1px solid var(--line);padding-top:10px;max-height:300px;overflow:auto">' +
          (msgs.length ? msgs.map(function(m){ return '<div class="msg '+esc(m.role)+'">'+esc(m.text)+'</div>'; }).join('') : '<div class="mute">No messages yet.</div>') +
        '</div>' +
        '<form id="replyForm" class="row" style="margin-top:10px"><input id="replyInp" placeholder="Send live reply to customer..." style="flex:1;margin:0"><button type="submit">Send</button><button type="button" id="fuBtn" class="alt">Follow-up</button></form>';
      $('editClBtn').onclick = function(){ $('editClBox').hidden = !$('editClBox').hidden; };
      $('ecSave').onclick = function(){
        api('/clients/' + id, { method:'PUT', body: JSON.stringify({ name:$('ecName').value, phone:$('ecPhone').value, email:$('ecEmail').value, tags:$('ecTags').value, notes:$('ecNotes').value }) })
          .then(function(){ loadAll(); }).catch(function(err){ alert(err.message); });
      };
      $('stSel').onchange = function(){
        var st = $('stSel').value;
        api('/clients/' + id, { method:'PUT', body: JSON.stringify({ status: st }) }).then(function(){ c.status = st; drawClients(); });
      };
      $('fuBtn').onclick = function(){
        api('/clients/' + id + '/followup', { method:'POST', body: JSON.stringify({}) })
          .then(function(){ openClient(id); })
          .catch(function(err){ alert(err.message); });
      };
      $('replyForm').onsubmit = function(e){
        e.preventDefault();
        var txt = $('replyInp').value.trim(); if(!txt) return;
        api('/clients/' + id + '/send', { method:'POST', body: JSON.stringify({ text: txt }) })
          .then(function(){ $('replyInp').value=''; openClient(id); })
          .catch(function(err){ alert(err.message); });
      };
    });
  }

  function drawBookings(list){
    if(!list.length){ $('bookingsList').innerHTML = '<div class="mute">No bookings or follow-ups yet.</div>'; return; }
    $('bookingsList').innerHTML = list.map(function(b){
      return '<div class="item" style="cursor:default"><b>'+esc(b.title)+'</b> <span class="badge">'+esc(b.status)+'</span>' +
        '<div class="mute">'+(b.client_name?esc(b.client_name)+' · ':'')+new Date(b.at).toLocaleString()+'</div>' +
        (b.note?'<div class="mute">'+esc(b.note)+'</div>':'')+'</div>';
    }).join('');
  }

  function drawSources(list){
    if(!list.length){ $('sourcesList').innerHTML = '<div class="card mute">No sources in vault yet.</div>'; return; }
    $('sourcesList').innerHTML = list.map(function(s){
      return '<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><div><b>'+esc(s.title)+'</b> <span class="badge">'+esc(s.status)+' ('+s.pages+' pages)</span><div class="mute">'+esc(s.topic)+(s.url?' · '+esc(s.url):'')+'</div></div>' +
        '<div class="row">' +
          (s.url?'<button class="alt sm" onclick="refSrc('+s.id+')">↻ Re-crawl</button>':'') +
          '<button class="alt sm" onclick="pubSrc('+s.id+','+(s.public?0:1)+')">'+(s.public?'Public':'Private')+'</button>' +
          '<button class="alt sm" style="color:var(--bad)" onclick="delSrc('+s.id+')">Delete</button>' +
        '</div></div></div>';
    }).join('');
  }
  window.refSrc = function(id){ api('/sources/'+id+'/refresh',{method:'POST'}).then(loadAll).catch(function(e){alert(e.message);}); };
  window.pubSrc = function(id, p){ api('/sources/'+id,{method:'PUT',body:JSON.stringify({public:!!p})}).then(loadAll).catch(function(e){alert(e.message);}); };
  window.delSrc = function(id){ if(confirm('Delete this source?')) api('/sources/'+id,{method:'DELETE'}).then(loadAll).catch(function(e){alert(e.message);}); };

  function drawEvents(list){
    if(!list.length){ $('eventsList').innerHTML = '<div class="card mute">No events yet. Upload an event above or extract from your Vault!</div>'; return; }
    $('eventsList').innerHTML = list.map(function(e){
      return '<div class="card" style="padding:12px"><div class="row" style="justify-content:space-between"><div><b>'+esc(e.title)+'</b> <span class="badge">'+esc(e.status)+'</span> <span class="badge">'+esc(e.kind)+' · '+esc(e.scope)+'</span>' +
        '<div class="mute">'+esc([e.city,e.country].filter(Boolean).join(', '))+(e.starts_at?' · '+new Date(e.starts_at).toLocaleDateString():'')+'</div>' +
        (e.summary?'<div class="mute">'+esc(e.summary)+'</div>':'')+'</div>' +
        '<div class="row"><button class="alt sm" onclick="pubEv('+e.id+','+(e.public?0:1)+')">'+(e.public?'Public':'Private')+'</button><button class="alt sm" style="color:var(--bad)" onclick="delEv('+e.id+')">Delete</button></div></div></div>';
    }).join('');
  }
  window.pubEv = function(id, p){ api('/events/'+id,{method:'PUT',body:JSON.stringify({public:!!p})}).then(loadAll).catch(function(e){alert(e.message);}); };
  window.delEv = function(id){ if(confirm('Delete this event?')) api('/events/'+id,{method:'DELETE'}).then(loadAll).catch(function(e){alert(e.message);}); };

  $('loginForm').onsubmit = function(e){
    e.preventDefault(); $('loginErr').hidden = true;
    api('/login', { method:'POST', body: JSON.stringify({ username: $('u').value, password: $('p').value }) })
      .then(function(d){ token = d.token; localStorage.setItem('psm_token', token); return loadAll(); })
      .catch(function(err){ $('loginErr').textContent = err.message; $('loginErr').hidden = false; });
  };
  $('logoutBtn').onclick = showLogin;
  $('refreshBtn').onclick = loadAll;
  $('searchQ').oninput = drawClients;
  $('exportBtn').onclick = function(){ window.open('/clients/export?token=' + encodeURIComponent(token), '_blank'); };
  $('addClientBtn').onclick = function(){
    var nm = prompt('Client Name:'); if(!nm || !nm.trim()) return;
    api('/clients', { method:'POST', body: JSON.stringify({ name: nm.trim() }) })
      .then(function(r){ selectedId = r.id; return loadAll(); })
      .catch(function(err){ alert(err.message); });
  };
  $('vaultForm').onsubmit = function(e){
    e.preventDefault();
    api('/sources', { method:'POST', body: JSON.stringify({ topic:$('vTopic').value, title:$('vTitle').value, url:$('vUrl').value, crawl:true }) })
      .then(function(){ $('vUrl').value=''; $('vTitle').value=''; return loadAll(); })
      .catch(function(err){ alert(err.message); });
  };
  $('vtFile').onchange = function(e){
    var f = e.target.files && e.target.files[0]; if(!f) return;
    var r = new FileReader();
    r.onload = function(){ $('vtBody').value = String(r.result || '').slice(0, 40000); if(!$('vtTitle').value) $('vtTitle').value = f.name; };
    r.readAsText(f);
  };
  $('vaultTextForm').onsubmit = function(e){
    e.preventDefault();
    api('/sources/text', { method:'POST', body: JSON.stringify({ topic:$('vtTopic').value, title:$('vtTitle').value, text:$('vtBody').value }) })
      .then(function(){ $('vtTitle').value=''; $('vtBody').value=''; $('vtFile').value=''; return loadAll(); })
      .catch(function(err){ alert(err.message); });
  };
  $('infoForm').onsubmit = function(e){
    e.preventDefault();
    api('/settings', { method:'PUT', body: JSON.stringify({ info:$('bizInfo').value }) })
      .then(function(){ alert('Business info saved!'); })
      .catch(function(err){ alert(err.message); });
  };
  $('eventForm').onsubmit = function(e){
    e.preventDefault();
    api('/events', { method:'POST', body: JSON.stringify({
      title:$('evTitle').value, kind:$('evKind').value, scope:$('evScope').value, category:$('evCat').value,
      city:$('evCity').value, country:$('evCountry').value, starts:$('evStart').value, ends:$('evEnd').value,
      url:$('evUrl').value, summary:$('evSum').value, public:$('evPub').checked
    }) }).then(function(){ $('evTitle').value=''; $('evSum').value=''; $('evUrl').value=''; return loadAll(); })
      .catch(function(err){ alert(err.message); });
  };
  $('extractEvBtn').onclick = function(){
    var topic = prompt('Enter Vault topic to scan for events (e.g. Tours & Packages):');
    if(!topic) return;
    api('/events/extract', { method:'POST', body: JSON.stringify({ topic: topic }) })
      .then(function(r){ alert(r.added + ' events extracted!'); return loadAll(); })
      .catch(function(err){ alert(err.message); });
  };
  $('teamForm').onsubmit = function(e){
    e.preventDefault();
    api('/team', { method:'POST', body: JSON.stringify({ name:$('tName').value, username:$('tUser').value, password:$('tPass').value, role:$('tRole').value }) })
      .then(function(){ $('tName').value=''; $('tUser').value=''; $('tPass').value=''; loadTeamAndBilling(); })
      .catch(function(err){ alert(err.message); });
  };
  $('metaForm').onsubmit = function(e){
    e.preventDefault();
    api('/meta/channels', { method:'PUT', body: JSON.stringify({ wa_phone_id:$('mWaPhone').value, wa_token:$('mWaTok').value, page_id:$('mPageId').value, page_token:$('mPageTok').value, ig_id:$('mIgId').value }) })
      .then(function(){ alert('Channel keys saved'); })
      .catch(function(err){ alert(err.message); });
  };
  $('brandForm').onsubmit = function(e){
    e.preventDefault();
    api('/brand', { method:'PUT', body: JSON.stringify({ color:$('brColor').value, accent:$('brAccent').value, logoUrl:$('brLogo').value, welcome:$('brWelcome').value }) })
      .then(function(){ alert('White-label branding saved!'); })
      .catch(function(err){ alert(err.message); });
  };
  var activeInvId = null;
  $('payBtn').onclick = function(){
    $('upiBox').hidden = true;
    api('/billing/checkout', { method:'POST', body: JSON.stringify({ plan:$('bPlan').value, cycle:$('bCycle').value, currency:$('bCur').value, provider:$('bProv').value }) })
      .then(function(d){
        activeInvId = d.invoiceId;
        if(d.checkoutUrl) window.open(d.checkoutUrl, '_blank');
        else if(d.esewaUrl && d.formFields){
          var f = document.createElement('form'); f.method='POST'; f.action=d.esewaUrl; f.target='_blank';
          Object.keys(d.formFields).forEach(function(k){ var i=document.createElement('input'); i.type='hidden'; i.name=k; i.value=d.formFields[k]; f.appendChild(i); });
          document.body.appendChild(f); f.submit(); f.remove();
        }
        else if(d.provider === 'upi_manual'){
          $('upiBox').hidden = false;
          $('upiInfo').innerHTML = 'Pay <b>'+d.currency+' '+d.amount+'</b> to UPI ID: <b>'+esc(d.upiId)+'</b> (Ref: '+esc(d.ref)+') · <a href="'+esc(d.upiUri)+'">Open UPI App</a>';
        }
        else if(d.demoConfirmUrl){
          if(confirm('Test Checkout: Confirm payment of ' + d.currency + ' ' + d.amount + ' to activate ' + $('bPlan').value + '?')){
            api('/billing/demo-confirm', { method:'POST', body: JSON.stringify({ invoiceId: d.invoiceId }) }).then(loadAll);
          }
        }
        $('payMsg').textContent = d.message || ('Checkout created: Invoice #' + d.invoiceId);
      }).catch(function(err){ alert(err.message); });
  };
  $('utrBtn').onclick = function(){
    var utr = $('utrInp').value.trim(); if(!utr || !activeInvId) return;
    api('/billing/submit-utr', { method:'POST', body: JSON.stringify({ invoiceId: activeInvId, utr: utr }) })
      .then(function(){ $('utrInp').value=''; $('upiBox').hidden=true; alert('UTR submitted! Plan will activate once approved.'); loadAll(); })
      .catch(function(err){ alert(err.message); });
  };
  Array.from(document.querySelectorAll('.tab')).forEach(function(t){
    t.onclick = function(){
      curTab = t.getAttribute('data-tab');
      Array.from(document.querySelectorAll('.tab')).forEach(function(x){ x.classList.toggle('on', x===t); });
      ['clients','bookings','vault','events','analytics','team','billing'].forEach(function(k){ $('tab-'+k).hidden = k !== curTab; });
    };
  });

  if(token) loadAll();
})();
</script>
</body></html>`;
}

module.exports = { dashboardPage };
