(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var renderer = null, canvas = null;
  var entries = {}, activeId = null, raf = 0, last = 0;
  var quality = 'high', dprCap = 2, reduced = false;
  var fpsFrames = 0, fpsTime = 0, slowStreak = 0, autoReduced = false;

  function normQuality(v) {
    return v === 'balanced' ? 'balanced' : v === 'low' ? 'low' : 'high';
  }
  function isHigh() { return quality === 'high' && !autoReduced; }
  function emit(name, detail) {
    try { document.dispatchEvent(new CustomEvent(name, { detail: detail || {} })); } catch (e) { /* old browser */ }
  }
  function ensure() {
    if (renderer) return true;
    if (!THREE) return false;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true, alpha: false, powerPreference: 'low-power',
        preserveDrawingBuffer: false
      });
      renderer.setPixelRatio(1);
      renderer.shadowMap.enabled = isHigh() && !reduced;
      if (THREE.PCFSoftShadowMap) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (renderer.outputEncoding !== undefined && THREE.sRGBEncoding) renderer.outputEncoding = THREE.sRGBEncoding;
      canvas = renderer.domElement;
      canvas.className = 'pm-gl-canvas';
      canvas.setAttribute('aria-hidden', 'true');
    } catch (e) {
      renderer = null; canvas = null;
      return false;
    }
    return true;
  }
  function rootSettings() {
    var s = PM.game && PM.game.state && PM.game.state().settings;
    reduced = !!(PM.ui && PM.ui.reducedMotion ? PM.ui.reducedMotion() : (s && s.motion));
    return s || {};
  }
  function sizeOf(id) {
    var e = entries[id], host = e && e.host;
    return {
      w: Math.max(1, (host && host.clientWidth) || e && e.width || 640),
      h: Math.max(1, (host && host.clientHeight) || e && e.height || 360)
    };
  }

  /* ------------------------------------------------------------------------
   * One custom full-screen post pass. The scene is drawn into a small target,
   * then one shader adds posterise / ordered dither / depth outline / bloom /
   * vignette / grain. No EffectComposer, no second renderer, no image files.
   * ---------------------------------------------------------------------- */
  var VERT = [
    'varying vec2 vUv;',
    'void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
  ].join('\n');
  var FRAG = [
    'precision highp float;',
    'uniform sampler2D tDiffuse;',
    '#ifdef USE_DEPTH',
    'uniform sampler2D tDepth;',
    '#endif',
    'uniform vec2 resolution;',
    'uniform float time;',
    'uniform float posterise;',
    'uniform float outline;',
    'uniform float bloom;',
    'uniform float vignette;',
    'uniform float grain;',
    'uniform float dither;',
    'uniform vec3 tint;',
    'uniform float tintAmount;',
    'varying vec2 vUv;',
    'float lum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }',
    'float ordered(vec2 p) {',
    '  vec2 q = floor(mod(p, 4.0));',
    '  float v = mod(q.x * 2.0 + q.y * 3.0 + mod(q.x * q.y, 4.0), 16.0);',
    '  return v / 16.0 - 0.5;',
    '}',
    '#ifdef USE_DEPTH',
    'float dep(vec2 uv) { return texture2D(tDepth, clamp(uv, 0.001, 0.999)).x; }',
    '#endif',
    'void main() {',
    '  vec3 c = texture2D(tDiffuse, vUv).rgb;',
    '  float levels = mix(22.0, 5.0, clamp(posterise, 0.0, 1.0));',
    '  vec3 q = floor(c * levels + 0.5) / levels;',
    '  c = mix(c, q, clamp(posterise, 0.0, 1.0) * 0.78);',
    '  c += ordered(floor(vUv * resolution)) * dither;',
    '  float edge = 0.0;',
    '#ifdef USE_DEPTH',
    '  vec2 o = 1.0 / max(resolution, vec2(1.0));',
    '  float d = dep(vUv);',
    '  float e = max(max(abs(d - dep(vUv + vec2(o.x, 0.0))), abs(d - dep(vUv - vec2(o.x, 0.0)))),',
    '                max(abs(d - dep(vUv + vec2(0.0, o.y))), abs(d - dep(vUv - vec2(0.0, o.y)))));',
    '  edge = smoothstep(0.0012, 0.006, e);',
    '#endif',
    '  c *= 1.0 - edge * outline;',
    '  vec3 glow = vec3(0.0);',
    '  vec2 b = 1.6 / max(resolution, vec2(1.0));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + vec2(b.x, 0.0), 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv - vec2(b.x, 0.0), 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + vec2(0.0, b.y), 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv - vec2(0.0, b.y), 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + b, 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv - b, 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + vec2(b.x, -b.y), 0.001, 0.999)).rgb - vec3(0.62));',
    '  glow += max(vec3(0.0), texture2D(tDiffuse, clamp(vUv + vec2(-b.x, b.y), 0.001, 0.999)).rgb - vec3(0.62));',
    '  c += glow * bloom * 0.22;',
    '  c = mix(c, c * tint, tintAmount);',
    '  float v = smoothstep(0.84, 0.26, length(vUv - 0.5));',
    '  c *= mix(1.0, v, vignette);',
    '  float g = fract(sin(dot(gl_FragCoord.xy + floor(time * 24.0), vec2(12.9898, 78.233))) * 43758.5453);',
    '  c += (g - 0.5) * grain;',
    '  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);',
    '}'
  ].join('\n');

  function createPost(e) {
    if (!renderer || !THREE || !e || e._pmPost) return e && e._pmPost;
    var target = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat, depthBuffer: true, stencilBuffer: false
    });
    var hasDepth = !!THREE.DepthTexture;
    if (hasDepth) {
      try {
        target.depthTexture = new THREE.DepthTexture(1, 1);
        target.depthTexture.type = THREE.UnsignedShortType;
      } catch (err) { hasDepth = false; }
    }
    var uniforms = {
      tDiffuse: { value: target.texture },
      resolution: { value: new THREE.Vector2(1, 1) },
      time: { value: 0 },
      posterise: { value: 0.55 },
      outline: { value: 0.34 },
      bloom: { value: 0.6 },
      vignette: { value: 0.62 },
      grain: { value: 0.055 },
      dither: { value: 0.04 },
      tint: { value: new THREE.Color('#FFF3D0') },
      tintAmount: { value: 0.12 }
    };
    if (hasDepth) uniforms.tDepth = { value: target.depthTexture };
    var material = new THREE.ShaderMaterial({
      uniforms: uniforms, vertexShader: VERT, fragmentShader: FRAG,
      defines: hasDepth ? { USE_DEPTH: 1 } : {},
      depthTest: false, depthWrite: false
    });
    var geometry = new THREE.PlaneGeometry(2, 2);
    var quad = new THREE.Mesh(geometry, material);
    var scene = new THREE.Scene();
    scene.add(quad);
    var camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    e._pmPost = { target: target, material: material, geometry: geometry, quad: quad, scene: scene, camera: camera, hasDepth: hasDepth };
    return e._pmPost;
  }
  function disposePost(e) {
    var p = e && e._pmPost;
    if (!p) return;
    try { if (p.target) p.target.dispose(); } catch (err) {}
    try { if (p.material) p.material.dispose(); } catch (err) {}
    try { if (p.geometry) p.geometry.dispose(); } catch (err) {}
    e._pmPost = null;
  }
  function scaleFor(e) {
    var base = e && e.post && e.post.pixelScale ? Number(e.post.pixelScale) : 3;
    if (!isFinite(base)) base = 3;
    var q = quality === 'low' ? 1 : quality === 'balanced' ? 0.5 : 0;
    return Math.max(1, Math.min(6, Math.ceil(base + q)));
  }
  function resizePost(e, s) {
    if (!e || !e.post) return;
    var p = createPost(e);
    if (!p) return;
    var scale = scaleFor(e);
    var w = Math.max(1, Math.ceil(s.w / scale)), h = Math.max(1, Math.ceil(s.h / scale));
    p.target.setSize(w, h);
    p.material.uniforms.resolution.value.set(w, h);
    e.post.resolution = { w: w, h: h, scale: scale };
  }
  function syncPost(e, time) {
    var p = e && e._pmPost, src = e && e.post;
    if (!p || !src) return;
    var u = p.material.uniforms;
    u.time.value = Number(time) || 0;
    ['posterise', 'outline', 'bloom', 'vignette', 'grain', 'dither', 'tintAmount'].forEach(function (k) {
      if (src[k] != null) u[k].value = Number(src[k]);
    });
    if (src.tint && u.tint.value.set) {
      try { u.tint.value.set(src.tint); } catch (err) { /* keep last tint */ }
    }
  }

  function resize(id) {
    if (!renderer || !entries[id]) return null;
    var e = entries[id], s = sizeOf(id);
    var ratio = Math.min(window.devicePixelRatio || 1, dprCap);
    // Crisp scenes (the depot) keep the full capped DPR regardless of the
    // shared quality tier; the lo-fi room keeps its quality-based pixel scale.
    if (!e.fullDpr) {
      if (quality === 'low') ratio = Math.min(ratio, 1);
      else if (quality === 'balanced') ratio = Math.min(ratio, 1.5);
    }
    if (e.pixelRatio) ratio = Math.min(ratio, e.pixelRatio);
    renderer.setPixelRatio(ratio);
    renderer.setSize(s.w, s.h, false);
    renderer.shadowMap.enabled = isHigh() && !reduced && e.shadows !== false;
    if (e.post) resizePost(e, s);
    if (typeof e.resize === 'function') e.resize(s.w, s.h, ratio);
    e.stillRendered = false;
    return s;
  }
  function resizeAll() { Object.keys(entries).forEach(resize); }
  function invalidate(id) {
    if (id) { if (entries[id]) entries[id].stillRendered = false; return; }
    Object.keys(entries).forEach(function (key) { entries[key].stillRendered = false; });
  }

  function register(id, opts) {
    if (entries[id]) disposePost(entries[id]);
    entries[id] = opts || {};
    entries[id].stillRendered = false;
    if (opts && opts.quality) quality = normQuality(opts.quality);
    return entries[id];
  }
  function mount(id, host) {
    if (!host || !ensure()) return false;
    var e = entries[id];
    if (!e) return false;
    e.host = host;
    // Crisp scenes opt out of the room's pixel-art filter with a dedicated class.
    canvas.className = e.fullDpr ? 'pm-gl-canvas depot-canvas' : 'pm-gl-canvas';
    if (canvas.parentNode !== host) host.appendChild(canvas);
    canvas.hidden = false;
    resize(id);
    return true;
  }
  function renderEntry(e, time) {
    if (!renderer || !e || !e.scene || !e.camera) return;
    var p = e.post && e._pmPost;
    try {
      if (p) {
        syncPost(e, time);
        renderer.setRenderTarget(p.target);
        renderer.clear();
        renderer.render(e.scene, e.camera);
        renderer.setRenderTarget(null);
        renderer.render(p.scene, p.camera);
      } else {
        renderer.setRenderTarget(null);
        renderer.render(e.scene, e.camera);
      }
    } catch (err) {
      try { renderer.setRenderTarget(null); } catch (ignore) {}
      // Surface render/shader failures instead of silently showing a blank canvas.
      if (window.console && console.error) console.error('[PM.gl] render failed', err);
    }
  }
  function renderStill(id) {
    var e = entries[id];
    if (!e) return;
    if (typeof e.frame === 'function') e.frame(0, 0);
    renderEntry(e, 0);
    e.stillRendered = true;
  }
  function start() {
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop); }
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function autoLower(id) {
    var e = entries[id];
    slowStreak = 0;
    // The depot owns its own quality tier and keeps full DPR; don't fight it.
    if (e && e.fullDpr) return;
    if (e && e.post) {
      var before = scaleFor(e);
      e.post.pixelScale = Math.min(6, (Number(e.post.pixelScale) || 3) + 1);
      if (e.host) resize(id);
      if (scaleFor(e) !== before || e.post.pixelScale >= 5) emit('pm:pixel', { pixelScale: e.post.pixelScale, auto: true });
      if (e.post.pixelScale >= 5 && quality === 'high') setQuality('balanced');
      return;
    }
    if (!autoReduced) {
      autoReduced = true;
      quality = quality === 'high' ? 'balanced' : 'low';
      resizeAll();
      emit('pm:quality', { quality: quality, auto: true });
    }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop);
    if (!activeId || !renderer || document.hidden) return;
    var e = entries[activeId];
    if (!e || !e.host || !document.body.contains(e.host)) return;
    var dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    rootSettings();
    if (reduced || e.still) {
      if (!e.stillRendered) renderStill(activeId);
      return;
    }
    if (typeof e.frame === 'function') e.frame(dt, now / 1000);
    renderEntry(e, now / 1000);
    fpsFrames++; fpsTime += dt;
    if (fpsTime >= 2) {
      var fps = fpsFrames / fpsTime;
      fpsFrames = 0; fpsTime = 0;
      if (fps < 30 && !autoReduced) autoLower(activeId);
      else if (fps >= 34) slowStreak = 0;
    }
  }
  function activate(id) {
    if (!entries[id]) return false;
    if (activeId && activeId !== id && entries[activeId] && typeof entries[activeId].onDeactivate === 'function') {
      entries[activeId].onDeactivate();
    }
    activeId = id;
    entries[id].stillRendered = false;
    if (typeof entries[id].onActivate === 'function') entries[id].onActivate();
    resize(id);
    start();
    return true;
  }
  function deactivate(id) {
    if (!id || activeId !== id) return false;
    if (entries[id] && typeof entries[id].onDeactivate === 'function') entries[id].onDeactivate();
    activeId = null;
    stop();
    return true;
  }
  function unregister(id, dispose) {
    var e = entries[id];
    if (!e) return;
    deactivate(id);
    if (dispose !== false && typeof e.dispose === 'function') {
      try { e.dispose(); } catch (err) { /* keep navigating */ }
    }
    disposePost(e);
    delete entries[id];
    if (canvas && e.host && canvas.parentNode === e.host && activeId === null) {
      try { canvas.parentNode.removeChild(canvas); } catch (err) { /* already gone */ }
    }
  }
  function setQuality(value) {
    quality = normQuality(value);
    autoReduced = false; slowStreak = 0;
    rootSettings();
    resizeAll();
    emit('pm:quality', { quality: quality, auto: false });
  }
  function disposeObject(root) {
    if (!root || !THREE) return;
    var geos = [], mats = [], tex = [];
    root.traverse(function (o) {
      if (o.geometry && geos.indexOf(o.geometry) === -1) geos.push(o.geometry);
      if (o.material) {
        var list = Array.isArray(o.material) ? o.material : [o.material];
        list.forEach(function (m) {
          if (mats.indexOf(m) === -1) mats.push(m);
          ['map', 'alphaMap', 'emissiveMap', 'normalMap'].forEach(function (key) {
            if (m[key] && tex.indexOf(m[key]) === -1) tex.push(m[key]);
          });
        });
      }
    });
    geos.forEach(function (g) { try { g.dispose(); } catch (e) {} });
    mats.forEach(function (m) { try { m.dispose(); } catch (e) {} });
    tex.forEach(function (t) { try { t.dispose(); } catch (e) {} });
  }

  // Free the shared renderer only when no scene still needs it. A route can
  // leave the depot while the room is mounting, so active entries win here.
  function disposeIfIdle() {
    if (Object.keys(entries).length || !renderer) return false;
    stop();
    try { renderer.dispose(); } catch (err) { /* already disposed */ }
    if (typeof renderer.forceContextLoss === 'function') {
      try { renderer.forceContextLoss(); } catch (err) { /* driver refused */ }
    }
    renderer = null;
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    return true;
  }

  PM.gl = {
    ensure: ensure,
    canvas: function () { return canvas; },
    renderer: function () { return renderer; },
    register: register,
    mount: mount,
    activate: activate,
    deactivate: deactivate,
    unregister: unregister,
    resize: resize,
    resizeAll: resizeAll,
    invalidate: invalidate,
    renderStill: renderStill,
    setQuality: setQuality,
    getQuality: function () { return autoReduced ? 'low' : quality; },
    setReduced: function (v) { reduced = !!v; resizeAll(); },
    active: function () { return activeId; },
    size: sizeOf,
    disposeObject: disposeObject,
    disposeIfIdle: disposeIfIdle,
    setPixelScale: function (id, scale) {
      var e = entries[id];
      if (!e || !e.post) return null;
      e.post.pixelScale = Math.max(1, Math.min(6, Math.round(Number(scale) || 3)));
      if (e.host) resize(id);
      emit('pm:pixel', { pixelScale: e.post.pixelScale, auto: false });
      return e.post.pixelScale;
    },
    postSize: function (id) { var e = entries[id]; return e && e.post ? e.post.resolution : null; }
  };

  window.addEventListener('resize', resizeAll);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { last = performance.now(); resizeAll(); }
  });
  document.addEventListener('pm:settings', function (e) {
    var s = rootSettings(), key = e && e.detail && e.detail.key;
    if (!key || key === 'motion') { reduced = !!(s.motion); resizeAll(); }
    if (!key || key === 'roomQuality') setQuality(s.roomQuality === 'high' ? 'high' : s.roomQuality === 'balanced' ? 'balanced' : 'low');
    if (!key || key === 'roomPixels') {
      Object.keys(entries).forEach(function (id) {
        if (!entries[id].post) return;
        entries[id].post.pixelScale = s.roomPixels === 'chunky' ? 4 : s.roomPixels === 'fine' ? 2 : 3;
        if (entries[id].host) resize(id);
      });
    }
  });
})();
