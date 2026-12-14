const std_video_fx = (function () {
  var PRESETS = {
    fade: { from: { opacity: "0" }, to: { opacity: "1" }, duration: 600 },
    zoomIn: { from: { opacity: "0", transform: "scale(0.86)" }, to: { opacity: "1", transform: "scale(1)" }, duration: 700 },
    zoomOut: { from: { opacity: "0", transform: "scale(1.18)" }, to: { opacity: "1", transform: "scale(1)" }, duration: 720 },
    slideUp: { from: { opacity: "0", transform: "translate3d(0,44px,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" }, duration: 650 },
    slideLeft: { from: { opacity: "0", transform: "translate3d(48px,0,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" }, duration: 650 },
    blurIn: { from: { opacity: "0", filter: "blur(16px)" }, to: { opacity: "1", filter: "blur(0px)" }, duration: 750 },
    kineticPop: { from: { opacity: "0", transform: "scale(0.72) translate3d(0,22px,0)" }, to: { opacity: "1", transform: "scale(1) translate3d(0,0,0)" }, duration: 560 },
    wipeUp: { from: { clipPath: "inset(100% 0 0 0)" }, to: { clipPath: "inset(0 0 0 0)" }, duration: 680 },
    wipeLeft: { from: { clipPath: "inset(0 0 0 100%)" }, to: { clipPath: "inset(0 0 0 0)" }, duration: 680 },
    irisOpen: { from: { clipPath: "circle(0% at 50% 50%)" }, to: { clipPath: "circle(100% at 50% 50%)" }, duration: 820 }
  };
  var GRADES = {
    cinematic: "contrast(1.12) saturate(1.08) brightness(0.96)",
    noir: "grayscale(1) contrast(1.38) brightness(0.92)",
    warm: "sepia(0.18) saturate(1.24) contrast(1.05)",
    cool: "hue-rotate(-12deg) saturate(1.14) contrast(1.08)",
    vintage: "sepia(0.32) contrast(1.08) brightness(0.95)",
    vivid: "saturate(1.38) contrast(1.1)",
    muted: "saturate(0.65) contrast(1.04)",
    clean: "none"
  };
  function applyPreset(selector, presetName, delayMs) {
    var p = PRESETS[presetName] || PRESETS.fade;
    document.querySelectorAll(selector).forEach(function (el) {
      el.style.transition = "none";
      Object.keys(p.from).forEach(function (k) { el.style[k] = p.from[k]; });
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          el.style.transition = "all " + p.duration + "ms cubic-bezier(0.16,1,0.3,1) " + (delayMs || 0) + "ms";
          Object.keys(p.to).forEach(function (k) { el.style[k] = p.to[k]; });
        });
      });
    });
  }
  function colorGrade(selector, gradeName) {
    var f = GRADES[gradeName] || GRADES.clean;
    document.querySelectorAll(selector).forEach(function (el) { el.style.filter = f; });
  }
  function vignette(selector, strength) {
    var a = typeof strength === "number" ? strength : 0.55;
    document.querySelectorAll(selector).forEach(function (el) {
      el.style.boxShadow = "inset 0 0 140px rgba(0,0,0," + a + ")";
    });
  }
  function letterbox(selector, barPx) {
    var px = Number(barPx) || 44;
    document.querySelectorAll(selector).forEach(function (el) {
      el.style.borderTop = px + "px solid #000000";
      el.style.borderBottom = px + "px solid #000000";
    });
  }
  return { PRESETS: PRESETS, GRADES: GRADES, applyPreset: applyPreset, colorGrade: colorGrade, vignette: vignette, letterbox: letterbox };
})();
