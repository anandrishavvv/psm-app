// The public talk page: https://YOUR-SERVER/b/<business-slug>
// People open it in any browser, no app. Voice uses the browser's own speech tools.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page({ org, brand = {}, blurb, topics, voice, url }) {
  const bColor = /^#[0-9a-f]{3,8}$/i.test(brand.color || '') ? brand.color : '#12343B';
  const bAccent = /^#[0-9a-f]{3,8}$/i.test(brand.accent || '') ? brand.accent : '#E8A317';
  const bWelcome = brand.welcome || ('Hello! Ask me anything about ' + org.name + '.');
  const bLogo = brand.logoUrl ? `<img src="${esc(brand.logoUrl)}" alt="" style="width:34px;height:34px;border-radius:8px;object-fit:cover">` : '';
  const cfg = JSON.stringify({ slug: org.slug, name: org.name, topics, voice, welcome: bWelcome }).replace(/</g, '\\u003c');
  const desc = blurb || 'Ask in your language, by voice or text. Leave your question and the team will reply.';
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Talk to ${esc(org.name)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:title" content="Talk to ${esc(org.name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<style>
:root{--ink:${bColor};--mist:#EAF2F1;--paper:#fff;--gold:${bAccent};--line:#CFE0DE;--mute:#5F7B7F;--text:#12343B}
@media (prefers-color-scheme:dark){:root{--ink:#0B2227;--mist:#10282D;--paper:#16363C;--line:#2A4B52;--mute:#9DB6BA;--text:#EAF2F1}}
*{box-sizing:border-box}html,body{height:100%;margin:0}
body{font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:var(--mist);color:var(--text);display:flex;flex-direction:column;padding-top:env(safe-area-inset-top)}
header{background:var(--ink);color:#fff;padding:14px 16px}header b{font-size:19px}header small{display:block;opacity:.75}
main{flex:1;overflow:auto;max-width:680px;width:100%;margin:0 auto;padding:12px 14px}
.row{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
.chip{border:1px solid var(--line);background:var(--paper);color:var(--text);border-radius:18px;padding:7px 13px;font:inherit;font-weight:600;cursor:pointer}
.chip.on{background:var(--ink);color:#fff;border-color:var(--ink)}
input,textarea{width:100%;font:inherit;padding:12px;border:1px solid var(--line);border-radius:10px;background:var(--paper);color:var(--text)}
button.go{width:100%;margin-top:10px;background:var(--ink);color:#fff;border:0;border-radius:10px;padding:13px;font:inherit;font-weight:700;cursor:pointer}
.b{max-width:85%;padding:11px 13px;border-radius:14px;margin:8px 0;white-space:pre-wrap;word-wrap:break-word}
.me{margin-left:auto;background:var(--ink);color:#fff}.bot{background:var(--paper);border:1px solid var(--line)}.note{color:var(--mute);font-size:14px;text-align:center}
form{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--paper);border-top:1px solid var(--line);max-width:680px;width:100%;margin:0 auto}
form input{flex:1}.ic{width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--mist);font-size:18px;cursor:pointer}
.ic.on{background:var(--gold)}.send{background:var(--ink);color:#fff;border:0}[hidden]{display:none!important}
</style></head>
<body>
<header style="display:flex;align-items:center;gap:10px">${bLogo}<div><b>${esc(org.name)}</b><small>Ask by voice or text. We answer in your language.</small></div></header>
<main id="main">
  <div class="row" id="langs"></div>
  <div id="start">
    <p>Tell us who you are, then ask your question. If we can't answer, the team will contact you.</p>
    <input id="name" placeholder="Your name" autocomplete="name">
    <input id="phone" placeholder="Phone or WhatsApp (optional)" inputmode="tel" autocomplete="tel" style="margin-top:8px">
    <button class="go" id="begin" type="button">Start</button>
  </div>
  <div id="chat" hidden>
    <div class="row" id="topics"></div>
    <div id="log"></div>
  </div>
</main>
<form id="f" hidden>
  <button type="button" class="ic" id="spk" hidden title="Spoken replies">🔊</button>
  <input id="q" placeholder="Type your question" autocomplete="off">
  <button type="button" class="ic" id="mic" hidden title="Speak">🎤</button>
  <button class="ic send" type="submit">➤</button>
</form>
<p class="note" id="hint" hidden>For voice, open this page in Chrome or Safari.</p>
<script>
(function () {
  var CFG = ${cfg};
  var LANGS = [["English","en-US","English"],["नेपाली","ne-NP","Nepali"],["हिन्दी","hi-IN","Hindi"],["Español","es-ES","Spanish"],["Français","fr-FR","French"],["العربية","ar-SA","Arabic"],["中文","zh-CN","Chinese"],["ދިވެހި","dv-MV","Dhivehi"]];
  var $ = function (id) { return document.getElementById(id); };
  var lang = LANGS[0], topic = null, speak = true, busy = false, sess = null, rec = null, lastId = 0, poller = null;
  var KEY = "td:" + CFG.slug;
  try { sess = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) {}

  function chips(el, items, isOn, pick) {
    el.innerHTML = "";
    items.forEach(function (it) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip" + (isOn(it) ? " on" : ""); b.textContent = it.label;
      b.onclick = function () { pick(it); }; el.appendChild(b);
    });
  }
  function drawLangs() { chips($("langs"), LANGS.map(function (l) { return { label: l[0], l: l }; }), function (i) { return i.l === lang; }, function (i) { lang = i.l; drawLangs(); }); }
  function drawTopics() {
    if (!CFG.topics.length) return;
    var items = [{ label: "Everything", t: null }].concat(CFG.topics.map(function (t) { return { label: t, t: t }; }));
    chips($("topics"), items, function (i) { return i.t === topic; }, function (i) { topic = i.t; drawTopics(); });
  }
  function say(text, me, id) {
    if (id && id > lastId) lastId = id;
    var d = document.createElement("div"); d.className = "b " + (me ? "me" : "bot"); d.textContent = text;
    if (id) d.setAttribute("data-mid", String(id));
    $("log").appendChild(d); d.scrollIntoView({ block: "end" }); return d;
  }
  function post(path, body) {
    body.slug = CFG.slug;
    return fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "Something went wrong"); return j; }); });
  }
  function poll() {
    if (!sess || busy) return;
    fetch("/web/messages?slug=" + encodeURIComponent(CFG.slug) + "&id=" + sess.id + "&key=" + encodeURIComponent(sess.key) + "&after=" + lastId)
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        (rows || []).forEach(function (m) {
          if (m.id > lastId) lastId = m.id;
          if ($("log").querySelector('[data-mid="' + m.id + '"]')) return;
          var pend = $("log").querySelector('[data-pending="' + m.role + '"]');
          if (pend) { pend.removeAttribute("data-pending"); pend.setAttribute("data-mid", String(m.id)); return; }
          if (m.role === "staff" || m.role === "bot") say((m.role === "staff" ? "Team: " : "") + m.text, false, m.id);
          else if (m.role === "user") say(m.text, true, m.id);
        });
      }).catch(function () {});
  }
  function open() {
    $("start").hidden = true; $("chat").hidden = false; $("f").hidden = false; drawTopics();
    if (!$("log").children.length) say(CFG.welcome || ("Hello! Ask me anything about " + CFG.name + "."), false);
    poll();
    if (!poller) poller = setInterval(poll, 4000);
  }
  $("begin").onclick = function () {
    var name = $("name").value.trim(); if (!name) { $("name").focus(); return; }
    post("/web/start", { name: name, phone: $("phone").value.trim() }).then(function (r) {
      sess = r; try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) {} open();
    }).catch(function (e) { alert(e.message); });
  };
  $("f").onsubmit = function (e) { e.preventDefault(); send(); };
  function send() {
    var q = $("q").value.trim(); if (!q || busy) return;
    $("q").value = ""; busy = true;
    var uEl = say(q, true); uEl.setAttribute("data-pending", "user");
    var wait = say("…", false); wait.setAttribute("data-pending", "bot");
    post("/web/talk", { id: sess.id, key: sess.key, message: q, language: lang[2], topic: topic }).then(function (r) {
      wait.textContent = r.reply;
      if (r.handover) say("The team has your message and will contact you.", false).className = "b bot note";
      if (CFG.voice && speak && window.speechSynthesis) { var u = new SpeechSynthesisUtterance(r.reply); u.lang = lang[1]; speechSynthesis.cancel(); speechSynthesis.speak(u); }
    }).catch(function (e) {
      if (/start again/i.test(e.message)) { try { localStorage.removeItem(KEY); } catch (x) {} location.reload(); }
      wait.textContent = e.message;
    }).then(function () { busy = false; poll(); });
  }
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (CFG.voice && SR) { $("mic").hidden = false; $("spk").hidden = false; } else if (CFG.voice) { $("hint").hidden = false; }
  $("spk").onclick = function () { speak = !speak; $("spk").textContent = speak ? "🔊" : "🔇"; if (!speak && window.speechSynthesis) speechSynthesis.cancel(); };
  $("mic").onclick = function () {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = lang[1]; rec.interimResults = true; $("mic").classList.add("on");
    rec.onresult = function (e) { $("q").value = e.results[0][0].transcript; };
    rec.onerror = function () { rec = null; $("mic").classList.remove("on"); };
    rec.onend = function () { rec = null; $("mic").classList.remove("on"); send(); }; // talk, pause, and it sends
    rec.start();
  };
  drawLangs();
  if (sess) open();
})();
</script>
</body></html>`;
}

module.exports = { page };
