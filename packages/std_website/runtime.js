const std_website = (function () {
  function smoothScroll(selector) {
    var el = document.querySelector(selector);
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function copyText(text) {
    if (navigator && navigator.clipboard) return navigator.clipboard.writeText(String(text || ""));
    return Promise.resolve();
  }
  function toast(msg, durationMs) {
    var div = document.createElement("div");
    div.textContent = String(msg || "");
    div.style.cssText = "position:fixed;bottom:24px;right:24px;z-index:9999;background:#111111;color:#ffffff;padding:12px 18px;border-radius:4px;font-size:13px;font-family:Inter,system-ui,sans-serif;box-shadow:0 12px 32px rgba(0,0,0,0.25);";
    document.body.appendChild(div);
    setTimeout(function () { if (div.parentNode) div.parentNode.removeChild(div); }, durationMs || 2400);
  }
  function setMeta(opts) {
    var o = opts || {};
    if (o.title) document.title = String(o.title);
    if (o.description) {
      var m = document.querySelector('meta[name="description"]');
      if (!m) { m = document.createElement("meta"); m.setAttribute("name", "description"); document.head.appendChild(m); }
      m.setAttribute("content", String(o.description));
    }
  }
  return { smoothScroll: smoothScroll, copyText: copyText, toast: toast, setMeta: setMeta };
})();
