// Embeddable floating chat widget:
// <script src="https://YOUR-SERVER/widget.js" data-slug="swaa-holidays"></script>
function widgetScript(origin) {
  return `(function(){
  var s = document.currentScript;
  if (!s) return;
  var slug = s.getAttribute('data-slug') || '';
  if (!slug) return;
  var base = ${JSON.stringify(origin)} || (new URL(s.src)).origin;
  var open = false;

  var wrap = document.createElement('div');
  wrap.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:2147483000;font-family:system-ui,-apple-system,sans-serif';

  var box = document.createElement('div');
  box.style.cssText = 'display:none;width:360px;max-width:calc(100vw - 24px);height:520px;max-height:calc(100vh - 96px);margin-bottom:12px;border-radius:16px;overflow:hidden;box-shadow:0 12px 36px rgba(0,0,0,.22);border:1px solid #CFE0DE;background:#fff';

  var iframe = document.createElement('iframe');
  iframe.src = base + '/b/' + encodeURIComponent(slug) + '?embed=1';
  iframe.allow = 'microphone';
  iframe.style.cssText = 'width:100%;height:100%;border:0';
  box.appendChild(iframe);

  var btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Chat with AI Assistant');
  btn.textContent = '💬 Chat with us';
  btn.style.cssText = 'background:#0F2D34;color:#fff;border:2px solid #E8A317;border-radius:999px;padding:12px 18px;font-size:14px;font-weight:700;cursor:pointer;box-shadow:0 6px 20px rgba(15,45,52,.35);display:flex;align-items:center;gap:8px;margin-left:auto';

  btn.onclick = function(){
    open = !open;
    box.style.display = open ? 'block' : 'none';
    btn.textContent = open ? '✕ Close' : '💬 Chat with us';
  };

  wrap.appendChild(box);
  wrap.appendChild(btn);
  document.body.appendChild(wrap);
})();`;
}

module.exports = { widgetScript };
