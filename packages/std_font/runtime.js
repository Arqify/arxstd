const std_font = (function () {
  var loaded = {};
  function load(family, weights) {
    if (!family || loaded[family] || typeof document === "undefined") return family;
    loaded[family] = true;
    var w = Array.isArray(weights) && weights.length > 0 ? weights.join(";") : "400;500;600;700";
    var clean = String(family).trim().replace(/\s+/g, "+");
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=" + clean + ":wght@" + w + "&display=swap";
    document.head.appendChild(link);
    return family;
  }
  function loadLocal(family, url, weight) {
    if (!family || !url || typeof document === "undefined") return family;
    var key = "local:" + family + ":" + (weight || "400");
    if (loaded[key]) return family;
    loaded[key] = true;
    var ext = String(url).split(".").pop().toLowerCase();
    var fmt = ext === "woff2" ? "woff2" : ext === "woff" ? "woff" : ext === "otf" ? "opentype" : "truetype";
    var style = document.createElement("style");
    style.textContent = "@font-face{font-family:'" + family + "';src:url('" + url + "') format('" + fmt + "');font-weight:" + (weight || "100 900") + ";font-style:normal;font-display:swap;}";
    document.head.appendChild(style);
    return family;
  }
  function apply(family, role) {
    if (typeof document === "undefined") return;
    if (!loaded["local:" + family + ":400"]) load(family);
    var cssVar = role === "display" ? "--font-display" : role === "mono" ? "--font-mono" : "--font-sans";
    document.documentElement.style.setProperty(cssVar, "'" + family + "',system-ui,sans-serif");
    if (!role || role === "sans") document.body.style.fontFamily = "'" + family + "',system-ui,sans-serif";
  }
  return { load: load, loadLocal: loadLocal, apply: apply };
})();
