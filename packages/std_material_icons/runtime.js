const std_material_icons = (function () {
  var loaded = false;
  function init(variant) {
    if (loaded || typeof document === "undefined") return;
    loaded = true;
    var fam = variant === "Rounded" ? "Material+Symbols+Rounded" : variant === "Sharp" ? "Material+Symbols+Sharp" : "Material+Symbols+Outlined";
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=" + fam + ":opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap";
    document.head.appendChild(link);
    var css = document.createElement("style");
    css.textContent = ".arx-mat-icon{font-family:'Material Symbols Outlined','Material Symbols Rounded','Material Symbols Sharp';font-weight:normal;font-style:normal;display:inline-flex;align-items:center;justify-content:center;line-height:1;letter-spacing:normal;text-transform:none;white-space:nowrap;direction:ltr;-webkit-font-smoothing:antialiased;user-select:none;}";
    document.head.appendChild(css);
  }
  function html(name, size) {
    init();
    var s = Number(size) || 20;
    return '<span class="arx-mat-icon" style="font-size:' + s + 'px">' + String(name || "star") + "</span>";
  }
  function hydrate() {
    if (typeof document === "undefined") return;
    var nodes = document.querySelectorAll("[data-material-icon]");
    if (nodes.length === 0) return;
    init();
    nodes.forEach(function (el) {
      var name = el.getAttribute("data-material-icon") || "";
      var size = Number(el.getAttribute("data-size") || 20);
      el.classList.add("arx-mat-icon");
      el.style.fontSize = size + "px";
      el.textContent = name;
    });
  }
  return { init: init, html: html, hydrate: hydrate };
})();
