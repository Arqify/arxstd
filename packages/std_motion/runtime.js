const std_motion = (function () {
  var EASINGS = {
    "linear": "linear",
    "ease": "ease",
    "in-quad": "cubic-bezier(0.11, 0, 0.5, 0)",
    "out-quad": "cubic-bezier(0.5, 1, 0.89, 1)",
    "in-out-quad": "cubic-bezier(0.45, 0, 0.55, 1)",
    "in-cubic": "cubic-bezier(0.32, 0, 0.67, 0)",
    "out-cubic": "cubic-bezier(0.33, 1, 0.68, 1)",
    "in-out-cubic": "cubic-bezier(0.65, 0, 0.35, 1)",
    "in-quart": "cubic-bezier(0.5, 0, 0.75, 0)",
    "out-quart": "cubic-bezier(0.25, 1, 0.5, 1)",
    "in-out-quart": "cubic-bezier(0.76, 0, 0.24, 1)",
    "in-expo": "cubic-bezier(0.7, 0, 0.84, 0)",
    "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
    "in-out-expo": "cubic-bezier(0.87, 0, 0.13, 1)",
    "out-back": "cubic-bezier(0.34, 1.56, 0.64, 1)",
    "in-back": "cubic-bezier(0.36, 0, 0.66, -0.56)",
    "spring": "cubic-bezier(0.22, 1.4, 0.36, 1)",
    "snappy": "cubic-bezier(0.2, 0.9, 0.2, 1)"
  };

  var PRESETS = {
    fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
    fadeUp: { from: { opacity: "0", transform: "translate3d(0,32px,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    fadeDown: { from: { opacity: "0", transform: "translate3d(0,-32px,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    fadeLeft: { from: { opacity: "0", transform: "translate3d(36px,0,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    fadeRight: { from: { opacity: "0", transform: "translate3d(-36px,0,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    glideUp: { from: { opacity: "0", transform: "translate3d(0,64px,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    glideDown: { from: { opacity: "0", transform: "translate3d(0,-64px,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    glideLeft: { from: { opacity: "0", transform: "translate3d(64px,0,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    glideRight: { from: { opacity: "0", transform: "translate3d(-64px,0,0)" }, to: { opacity: "1", transform: "translate3d(0,0,0)" } },
    zoomIn: { from: { opacity: "0", transform: "scale(0.86)" }, to: { opacity: "1", transform: "scale(1)" } },
    zoomOut: { from: { opacity: "0", transform: "scale(1.14)" }, to: { opacity: "1", transform: "scale(1)" } },
    scaleUp: { from: { opacity: "0", transform: "scale(0.92) translate3d(0,20px,0)" }, to: { opacity: "1", transform: "scale(1) translate3d(0,0,0)" } },
    scaleDown: { from: { opacity: "0", transform: "scale(1.08) translate3d(0,-16px,0)" }, to: { opacity: "1", transform: "scale(1) translate3d(0,0,0)" } },
    popIn: { from: { opacity: "0", transform: "scale(0.65)" }, to: { opacity: "1", transform: "scale(1)" }, ease: "out-back" },
    bounceIn: { from: { opacity: "0", transform: "scale(0.7) translate3d(0,24px,0)" }, to: { opacity: "1", transform: "scale(1) translate3d(0,0,0)" }, ease: "spring" },
    elasticIn: { from: { opacity: "0", transform: "scale(0.8) translate3d(0,32px,0)" }, to: { opacity: "1", transform: "scale(1) translate3d(0,0,0)" }, ease: "spring" },
    blurIn: { from: { opacity: "0", filter: "blur(14px)", transform: "translate3d(0,16px,0)" }, to: { opacity: "1", filter: "blur(0px)", transform: "translate3d(0,0,0)" } },
    blurZoom: { from: { opacity: "0", filter: "blur(16px)", transform: "scale(1.08)" }, to: { opacity: "1", filter: "blur(0px)", transform: "scale(1)" } },
    flipX: { from: { opacity: "0", transform: "perspective(800px) rotateX(24deg)" }, to: { opacity: "1", transform: "perspective(800px) rotateX(0deg)" } },
    flipY: { from: { opacity: "0", transform: "perspective(800px) rotateY(-24deg)" }, to: { opacity: "1", transform: "perspective(800px) rotateY(0deg)" } },
    rotateIn: { from: { opacity: "0", transform: "rotate(-8deg) scale(0.94)" }, to: { opacity: "1", transform: "rotate(0deg) scale(1)" } },
    skewUp: { from: { opacity: "0", transform: "skewY(4deg) translate3d(0,36px,0)" }, to: { opacity: "1", transform: "skewY(0deg) translate3d(0,0,0)" } },
    clipRevealUp: { from: { clipPath: "inset(100% 0% 0% 0%)", opacity: "0.2" }, to: { clipPath: "inset(0% 0% 0% 0%)", opacity: "1" } },
    clipRevealDown: { from: { clipPath: "inset(0% 0% 100% 0%)", opacity: "0.2" }, to: { clipPath: "inset(0% 0% 0% 0%)", opacity: "1" } },
    clipRevealLeft: { from: { clipPath: "inset(0% 0% 0% 100%)", opacity: "0.2" }, to: { clipPath: "inset(0% 0% 0% 0%)", opacity: "1" } },
    clipRevealRight: { from: { clipPath: "inset(0% 100% 0% 0%)", opacity: "0.2" }, to: { clipPath: "inset(0% 0% 0% 0%)", opacity: "1" } },
    clipCircle: { from: { clipPath: "circle(0% at 50% 50%)", opacity: "0.4" }, to: { clipPath: "circle(100% at 50% 50%)", opacity: "1" } },
    unfoldX: { from: { opacity: "0", transform: "scaleX(0.2)" }, to: { opacity: "1", transform: "scaleX(1)" } },
    unfoldY: { from: { opacity: "0", transform: "scaleY(0.2)" }, to: { opacity: "1", transform: "scaleY(1)" } },
    curtainUp: { from: { clipPath: "inset(100% 0 0 0)", transform: "translate3d(0,24px,0)" }, to: { clipPath: "inset(0 0 0 0)", transform: "translate3d(0,0,0)" } },
    fadeOut: { from: { opacity: "1" }, to: { opacity: "0" } },
    fadeOutUp: { from: { opacity: "1", transform: "translate3d(0,0,0)" }, to: { opacity: "0", transform: "translate3d(0,-28px,0)" } },
    fadeOutDown: { from: { opacity: "1", transform: "translate3d(0,0,0)" }, to: { opacity: "0", transform: "translate3d(0,28px,0)" } },
    fadeOutLeft: { from: { opacity: "1", transform: "translate3d(0,0,0)" }, to: { opacity: "0", transform: "translate3d(-32px,0,0)" } },
    fadeOutRight: { from: { opacity: "1", transform: "translate3d(0,0,0)" }, to: { opacity: "0", transform: "translate3d(32px,0,0)" } },
    zoomOutExit: { from: { opacity: "1", transform: "scale(1)" }, to: { opacity: "0", transform: "scale(0.84)" } },
    blurOut: { from: { opacity: "1", filter: "blur(0px)" }, to: { opacity: "0", filter: "blur(14px)" } },
    shrinkOut: { from: { opacity: "1", transform: "scale(1)" }, to: { opacity: "0", transform: "scale(0.6)" } }
  };

  var LOOP_KEYFRAMES_INJECTED = false;
  function ensureLoopStyles() {
    if (LOOP_KEYFRAMES_INJECTED || typeof document === "undefined") return;
    LOOP_KEYFRAMES_INJECTED = true;
    var s = document.createElement("style");
    s.textContent = [
      "@keyframes arxFloat{0%,100%{transform:translate3d(0,0,0)}50%{transform:translate3d(0,-10px,0)}}",
      "@keyframes arxPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.04)}}",
      "@keyframes arxBreathe{0%,100%{opacity:1;transform:scale(1)}50%{opacity:0.78;transform:scale(0.97)}}",
      "@keyframes arxShakeX{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}",
      "@keyframes arxSpin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}",
      "@keyframes arxSway{0%,100%{transform:rotate(-2.5deg)}50%{transform:rotate(2.5deg)}}"
    ].join("");
    document.head.appendChild(s);
  }

  function els(target) {
    if (typeof target === "string") return Array.prototype.slice.call(document.querySelectorAll(target));
    if (target && target.nodeType === 1) return [target];
    return Array.isArray(target) ? target : [];
  }

  function to(target, props, opts) {
    var o = opts || {};
    var dur = o.duration != null ? o.duration : 650;
    var delay = o.delay != null ? o.delay : 0;
    var ease = EASINGS[o.ease || "out-expo"] || o.ease || EASINGS["out-expo"];
    els(target).forEach(function (el, idx) {
      var d = delay + (o.stagger ? idx * o.stagger : 0);
      el.style.transition = "all " + dur + "ms " + ease + " " + d + "ms";
      Object.keys(props || {}).forEach(function (k) { el.style[k] = String(props[k]); });
    });
  }

  function fromTo(target, fromProps, toProps, opts) {
    els(target).forEach(function (el) {
      el.style.transition = "none";
      Object.keys(fromProps || {}).forEach(function (k) { el.style[k] = String(fromProps[k]); });
    });
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { to(target, toProps, opts); });
    });
  }

  function preset(target, name, opts) {
    var def = PRESETS[name] || PRESETS.fadeUp;
    var merged = Object.assign({ ease: def.ease || "out-expo", duration: 680 }, opts || {});
    fromTo(target, def.from, def.to, merged);
  }

  function loop(target, name, durationMs) {
    ensureLoopStyles();
    var map = { float: "arxFloat", pulse: "arxPulse", breathe: "arxBreathe", shakeX: "arxShakeX", spin: "arxSpin", sway: "arxSway" };
    var anim = map[name] || "arxFloat";
    var dur = durationMs || 2800;
    els(target).forEach(function (el) {
      el.style.animation = anim + " " + dur + "ms ease-in-out infinite";
    });
  }

  function scrollReveal(selector, opts) {
    var o = opts || {};
    var def = PRESETS[o.preset || "fadeUp"] || PRESETS.fadeUp;
    var dur = o.duration != null ? o.duration : 700;
    var ease = EASINGS[o.ease || def.ease || "out-expo"] || EASINGS["out-expo"];
    var list = els(selector);
    list.forEach(function (el, idx) {
      var d = (o.delay || 0) + (o.stagger ? idx * o.stagger : 0);
      Object.keys(def.from).forEach(function (k) { el.style[k] = def.from[k]; });
      el.style.transition = "all " + dur + "ms " + ease + " " + d + "ms";
    });
    if (typeof IntersectionObserver === "undefined") {
      list.forEach(function (el) { Object.keys(def.to).forEach(function (k) { el.style[k] = def.to[k]; }); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          Object.keys(def.to).forEach(function (k) { entry.target.style[k] = def.to[k]; });
          if (o.once !== false) io.unobserve(entry.target);
        }
      });
    }, { threshold: o.threshold || 0.12 });
    list.forEach(function (el) { io.observe(el); });
  }

  function parallax(selector, speed) {
    var s = typeof speed === "number" ? speed : 0.25;
    var list = els(selector);
    if (list.length === 0) return;
    var ticking = false;
    function update() {
      ticking = false;
      var sy = window.scrollY || window.pageYOffset || 0;
      list.forEach(function (el) {
        el.style.transform = "translate3d(0," + (sy * s).toFixed(2) + "px,0)";
        el.style.willChange = "transform";
      });
    }
    window.addEventListener("scroll", function () { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  function tilt3d(selector, maxDeg) {
    var deg = typeof maxDeg === "number" ? maxDeg : 10;
    els(selector).forEach(function (el) {
      el.style.transition = "transform 180ms ease-out";
      el.addEventListener("mousemove", function (e) {
        var r = el.getBoundingClientRect();
        var px = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
        var py = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
        el.style.transform = "perspective(900px) rotateX(" + (-py * deg).toFixed(2) + "deg) rotateY(" + (px * deg).toFixed(2) + "deg)";
      });
      el.addEventListener("mouseleave", function () { el.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg)"; });
    });
  }

  function magnetic(selector, strength) {
    var k = typeof strength === "number" ? strength : 0.3;
    els(selector).forEach(function (el) {
      el.style.transition = "transform 180ms cubic-bezier(0.16, 1, 0.3, 1)";
      el.addEventListener("mousemove", function (e) {
        var r = el.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) * k;
        var dy = (e.clientY - (r.top + r.height / 2)) * k;
        el.style.transform = "translate3d(" + dx.toFixed(1) + "px," + dy.toFixed(1) + "px,0)";
      });
      el.addEventListener("mouseleave", function () { el.style.transform = "translate3d(0,0,0)"; });
    });
  }

  function counter(selector, endValue, durationMs) {
    var dur = durationMs || 1200;
    var targetVal = Number(endValue) || 0;
    els(selector).forEach(function (el) {
      var start = performance.now();
      function step(now) {
        var t = Math.min(1, (now - start) / dur);
        var eased = 1 - Math.pow(1 - t, 3);
        el.textContent = String(Math.round(targetVal * eased));
        if (t < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    });
  }

  function timeline() {
    var steps = [];
    var api = {
      to: function (t, p, o) { steps.push({ type: "to", t: t, p: p, o: o || {} }); return api; },
      preset: function (t, name, o) { steps.push({ type: "preset", t: t, name: name, o: o || {} }); return api; },
      play: function () {
        var acc = 0;
        steps.forEach(function (s) {
          var delay = (s.o.delay || 0) + acc;
          if (s.type === "preset") preset(s.t, s.name, Object.assign({}, s.o, { delay: delay }));
          else to(s.t, s.p, Object.assign({}, s.o, { delay: delay }));
          acc += (s.o.duration || 550);
        });
      }
    };
    return api;
  }

  function listPresets() { return Object.keys(PRESETS); }
  function listEasings() { return Object.keys(EASINGS); }

  return {
    to: to, fromTo: fromTo, preset: preset, loop: loop,
    scrollReveal: scrollReveal, parallax: parallax, tilt3d: tilt3d,
    magnetic: magnetic, counter: counter, timeline: timeline,
    listPresets: listPresets, listEasings: listEasings,
    EASINGS: EASINGS, PRESETS: PRESETS
  };
})();
