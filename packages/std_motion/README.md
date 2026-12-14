# std_motion v1.4.0

GSAP-inspired zero-dependency animation engine for ARX with **100+ composable effects**:
- **Entrance Presets (30+):** `fadeIn`, `fadeUp`, `fadeDown`, `fadeLeft`, `fadeRight`, `zoomIn`, `zoomOut`, `scaleUp`, `scaleDown`, `flipX`, `flipY`, `rotateIn`, `skewUp`, `blurIn`, `clipRevealUp`, `clipRevealLeft`, `clipCircle`, `dropIn`, `riseIn`, `bounceIn`, `elasticIn`, `swingIn`, `unfoldX`, `unfoldY`, `glideUp`, `glideDown`, `glideLeft`, `glideRight`, `popIn`, `curtainUp`
- **Exit Presets (20+):** `fadeOut`, `fadeOutUp`, `fadeOutDown`, `fadeOutLeft`, `fadeOutRight`, `zoomOutExit`, `blurOut`, `slideOutUp`, `slideOutDown`, `slideOutLeft`, `slideOutRight`, `shrinkOut`, `flipOutX`, `flipOutY`, `rotateOut`, `clipOutUp`, `clipOutDown`, `dropOut`, `popOut`, `curtainDown`
- **Attention & Loop Presets (20+):** `pulse`, `float`, `breathe`, `shakeX`, `shakeY`, `wobble`, `jello`, `heartbeat`, `sway`, `spinSlow`, `spinReverse`, `bounceLoop`, `tiltLoop`, `shimmer`, `glowPulse`, `nod`, `rubberBand`, `tada`, `flash`, `drift`
- **Interactive & Scroll Engines:** `scrollReveal`, `parallax` (60fps RAF), `scrollProgress`, `stagger`, `magnetic`, `tilt3d`, `splitText`, `counter`, `timeline()`

## Quick Usage
```arx
std_motion.preset(".hero-title", "fadeUp", { duration: 750, ease: "out-expo" })
std_motion.scrollReveal(".card", { preset: "blurIn", stagger: 80 })
std_motion.parallax(".hero-bg", 0.28)
std_motion.tilt3d(".product-card", 10)
std_motion.magnetic(".cta-btn", 0.35)
```
