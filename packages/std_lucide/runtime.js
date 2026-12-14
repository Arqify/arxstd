const std_lucide = (function () {
  var scriptLoading = false;
  var FALLBACK = {
    "arrow-right": "M5 12h14M13 5l7 7-7 7",
    "arrow-up-right": "M7 17L17 7M7 7h10v10",
    "check": "M20 6L9 17l-5-5",
    "x": "M18 6L6 18M6 6l12 12",
    "menu": "M4 6h16M4 12h16M4 18h16",
    "search": "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zm10 2l-4.35-4.35",
    "shopping-bag": "M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0",
    "star": "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
  };

  function svg(name, size, color) {
    var d = FALLBACK[name] || FALLBACK.star;
    var s = Number(size) || 18;
    var c = color || "currentColor";
    return '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="' + c + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  }

  function hydrate() {
    if (typeof document === "undefined") return;
    var nodes = document.querySelectorAll("[data-lucide],[data-std-icon]");
    if (nodes.length === 0) return;
    nodes.forEach(function (el) {
      if (!el.getAttribute("data-lucide") && el.getAttribute("data-std-icon")) {
        el.setAttribute("data-lucide", el.getAttribute("data-std-icon"));
      }
      var size = el.getAttribute("data-size");
      if (size) { el.style.width = size + "px"; el.style.height = size + "px"; }
    });
    if (typeof window !== "undefined" && window.lucide && window.lucide.createIcons) {
      window.lucide.createIcons();
      return;
    }
    if (!scriptLoading && typeof document !== "undefined") {
      scriptLoading = true;
      var sc = document.createElement("script");
      sc.src = "https://unpkg.com/lucide@latest/dist/umd/lucide.min.js";
      sc.async = true;
      sc.onload = function () { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); };
      document.head.appendChild(sc);
    }
  }

  function loadLocal(selector, url) {
    if (!url) return Promise.resolve();
    return fetch(String(url)).then(function (r) { return r.text(); }).then(function (raw) {
      var safe = raw
        .replace(new RegExp("<script[\\\\s\\\\S]*?</script>", "gi"), "")
        .replace(new RegExp("<foreignObject[\\\\s\\\\S]*?</foreignObject>", "gi"), "")
        .replace(new RegExp("\\\\son[a-z]+\\\\s*=\\\\s*[\\\"'][^\\\"']*[\\\"']", "gi"), "");
      document.querySelectorAll(selector).forEach(function (el) { el.innerHTML = safe; });
    }).catch(function () {});
  }

  return { svg: svg, hydrate: hydrate, loadLocal: loadLocal };
})();
const std_icon = std_lucide;
