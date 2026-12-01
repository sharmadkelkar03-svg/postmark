(function () {
  var PM = window.PM = window.PM || {};
  var ctx = null, master = null, ambienceMaster = null, noiseBuf = null, longNoiseBuf = null, lastHover = 0;

  function setting() { return PM.game && PM.game.state().settings; }
  function enabled() {
    var s = setting();
    return !!(s && s.sound && ctx && master);
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function volume() {
    var s = setting(), v = s && Number(s.volume);
    return clamp((isNaN(v) ? 40 : v) / 100, 0, 1) * 0.5;
  }
  function ambienceVolume() {
    var s = setting(), v = s && Number(s.ambience);
    return clamp((isNaN(v) ? 45 : v) / 100, 0, 1) * 0.42;
  }
  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} } return ctx; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume();
      master.connect(ctx.destination);
      ambienceMaster = ctx.createGain();
      ambienceMaster.gain.value = 1;
      ambienceMaster.connect(master);
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { ctx = null; master = null; ambienceMaster = null; }
    return ctx;
  }
  function syncVolume() {
    if (!master || !ctx) return;
    try { master.gain.setTargetAtTime(volume(), ctx.currentTime, 0.02); } catch (e) { master.gain.value = volume(); }
    syncAmbienceGain();
  }
  function envelope(gain, at, peak, dur, attack) {
    var a = attack || 0.006;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  }
  function tone(freq, delay, dur, type, peak, endFreq, dest) {
    if (!enabled()) return;
    var at = ctx.currentTime + (delay || 0), osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), at + dur);
    envelope(g, at, peak == null ? 0.16 : peak, dur);
    osc.connect(g); g.connect(dest || master);
    osc.start(at); osc.stop(at + dur + 0.02);
  }
  function noise(delay, dur, peak, filterType, freq, endFreq, dest) {
    if (!enabled()) return;
    if (!noiseBuf) {
      var len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    var at = ctx.currentTime + (delay || 0), src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf;
    filter.type = filterType || 'bandpass';
    filter.frequency.setValueAtTime(freq || 1200, at);
    if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), at + dur);
    filter.Q.value = 0.7;
    envelope(g, at, peak == null ? 0.1 : peak, dur, 0.002);
    src.connect(filter); filter.connect(g); g.connect(dest || master);
    src.start(at); src.stop(at + dur + 0.02);
  }
  function seq(freqs, gap, dur, type, peak) {
    freqs.forEach(function (f, i) { tone(f, i * (gap || 0.07), dur || 0.18, type || 'sine', peak); });
  }

  var engineNodes = null;
  function engine(on, ratio) {
    if (!enabled()) { stopEngine(); return; }
    ratio = Math.max(0, Math.min(1, Number(ratio) || 0));
    if (!on) { stopEngine(); return; }
    if (!engineNodes) {
      try {
        var osc = ctx.createOscillator(), sub = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
        osc.type = 'sawtooth'; sub.type = 'triangle';
        filter.type = 'lowpass'; filter.frequency.value = 420;
        gain.gain.value = 0.0001;
        osc.connect(filter); sub.connect(filter); filter.connect(gain); gain.connect(master);
        osc.start(); sub.start();
        engineNodes = { osc: osc, sub: sub, filter: filter, gain: gain };
      } catch (e) { return; }
    }
    var at = ctx.currentTime, freq = 46 + ratio * 96;
    try {
      engineNodes.osc.frequency.setTargetAtTime(freq, at, 0.05);
      engineNodes.sub.frequency.setTargetAtTime(freq * 0.5, at, 0.05);
      engineNodes.filter.frequency.setTargetAtTime(300 + ratio * 900, at, 0.06);
      engineNodes.gain.gain.setTargetAtTime(0.016 + ratio * 0.032, at, 0.07);
    } catch (e) { /* older audio API */ }
  }
  function stopEngine() {
    if (!engineNodes || !ctx) return;
    try { engineNodes.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04); }
    catch (e) { try { engineNodes.gain.gain.value = 0.0001; } catch (err) {} }
  }

  var sounds = {
    click: function () { tone(880, 0, 0.032, 'square', 0.07, 620); },
    hover: function () { tone(1320, 0, 0.014, 'sine', 0.022); },
    nav: function () { seq([620, 930], 0.06, 0.11, 'triangle', 0.12); },
    seal: function () { tone(112, 0, 0.19, 'triangle', 0.32, 74); noise(0.045, 0.13, 0.18, 'lowpass', 1100, 420); },
    chime: function () { seq([660, 880, 1320], 0.065, 0.3, 'sine', 0.12); },
    fanfare: function () { seq([523, 659, 784, 1047], 0.13, 0.32, 'triangle', 0.15); },
    shutter: function () { noise(0, 0.07, 0.26, 'highpass', 1800); tone(760, 0, 0.035, 'square', 0.08, 320); },
    flip: function () { noise(0, 0.2, 0.13, 'bandpass', 380, 2200); },
    pop: function () { tone(420, 0, 0.075, 'sine', 0.16, 940); },
    key: function () {
      var j = 1 + (Math.random() * 0.12 - 0.06);
      tone(168 * j, 0, 0.055, 'triangle', 0.14, 100 * j);
      noise(0, 0.028, 0.11, 'bandpass', 1900 * j);
    },
    ding: function () { tone(1320, 0, 0.42, 'sine', 0.13); tone(2640, 0.01, 0.3, 'sine', 0.05); },
    error: function () { seq([190, 150], 0.13, 0.13, 'square', 0.11); },
    page: function () {
      noise(0, 0.1, 0.08, 'lowpass', 2400);
      noise(0.09, 0.14, 0.06, 'bandpass', 900, 1700);
    },
    horn: function () {
      tone(392, 0, 0.36, 'sawtooth', 0.11, 370);
      tone(494, 0.01, 0.34, 'triangle', 0.08, 470);
      tone(196, 0, 0.38, 'sine', 0.06, 185);
    },
    door: function () { seq([784, 988, 1175], 0.055, 0.22, 'sine', 0.1); },
    bridge: function () {
      noise(0, 0.52, 0.15, 'lowpass', 280, 110);
      tone(74, 0, 0.42, 'triangle', 0.1, 56);
      noise(0.12, 0.3, 0.06, 'bandpass', 180, 90);
    },
    bump: function () { tone(115, 0, 0.09, 'triangle', 0.13, 72); noise(0, 0.06, 0.09, 'lowpass', 700, 280); },
    lamp: function () { tone(330, 0, 0.06, 'square', 0.09, 620); tone(660, 0.04, 0.12, 'sine', 0.07); },
    tick: function () { tone(1480, 0, 0.012, 'square', 0.035, 980); },
    clockRing: function () {
      tone(784, 0.035, 0.5, 'sine', 0.075);
      tone(1176, 0.045, 0.42, 'sine', 0.045);
      tone(392, 0.035, 0.58, 'triangle', 0.04);
    },
    meow: function () { tone(560, 0, 0.18, 'sawtooth', 0.09, 380); tone(480, 0.12, 0.22, 'triangle', 0.07, 720); },
    squeak: function () { tone(1120, 0, 0.075, 'sine', 0.08, 1680); tone(1480, 0.07, 0.09, 'sine', 0.055, 980); },
    radio: function () { noise(0, 0.16, 0.1, 'bandpass', 900, 1800); tone(220, 0.06, 0.12, 'square', 0.06, 440); },
    tune: function () {
      noise(0, 0.24, 0.13, 'bandpass', 420, 2600);
      noise(0.1, 0.12, 0.07, 'highpass', 3000, 1200);
      tone(330, 0.16, 0.1, 'square', 0.035, 520);
    },
    mood: function () { seq([392, 523, 659, 784], 0.07, 0.28, 'sine', 0.09); },
    bookSlide: function () { noise(0, 0.22, 0.1, 'lowpass', 1600, 500); tone(180, 0.02, 0.12, 'triangle', 0.06, 120); },
    drawer: function () { noise(0, 0.14, 0.09, 'lowpass', 700, 220); },
    window: function () { noise(0, 0.2, 0.05, 'lowpass', 900, 320); tone(180, 0, 0.16, 'sine', 0.03, 120); },
    crumple: function () { noise(0, 0.24, 0.13, 'bandpass', 1100, 350); noise(0.13, 0.16, 0.08, 'highpass', 1800); },
    // Period typewriter mechanics: a carriage clack, a sheet filed away and a
    // exposed-mechanism ratchet. Kept short so they layer under the ambience.
    carriage: function () { noise(0, 0.1, 0.1, 'lowpass', 1500, 520); tone(240, 0, 0.07, 'triangle', 0.07, 130); },
    file: function () { noise(0, 0.13, 0.08, 'bandpass', 700, 1500); tone(520, 0.05, 0.09, 'sine', 0.055, 760); },
    mechanism: function () { noise(0, 0.09, 0.09, 'bandpass', 2300, 850); tone(190, 0, 0.09, 'square', 0.045, 110); }
  };

  function play(name) {
    if (!enabled()) return false;
    var fn = sounds[name] || sounds.click;
    try { fn(); return true; } catch (e) { return false; }
  }
  function closest(el, sel) {
    return el && el.closest ? el.closest(sel) : null;
  }

  /* -------------------------------------------------------------------------
   * Procedural ambience. Every layer is synthesised in WebAudio — no files.
   * A mood owns a bus, a set of looping sources and a few scheduled events;
   * mood changes cross-fade the buses over ~1.1s.
   * ---------------------------------------------------------------------- */
  var ambState = {
    scene: false, muted: false, currentId: 'sunny', active: null,
    fading: [], boost: 1
  };

  function longNoise() {
    if (longNoiseBuf) return longNoiseBuf;
    var len = Math.floor(ctx.sampleRate * 2);
    longNoiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = longNoiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return longNoiseBuf;
  }
  function ramp(param, to, dur) {
    var at = ctx.currentTime;
    try {
      param.cancelScheduledValues(at);
      param.setValueAtTime(Math.max(0.0001, param.value), at);
      param.linearRampToValueAtTime(Math.max(0.0001, to), at + Math.max(0.01, dur));
    } catch (e) { try { param.value = to; } catch (err) {} }
  }
  function busGain() { return Math.max(0.0001, ambienceVolume() * ambState.boost); }

  function newGraph(id) {
    var bus = ctx.createGain();
    bus.gain.value = 0.0001;
    if (ambienceMaster) bus.connect(ambienceMaster); else bus.connect(master);
    return { id: id, bus: bus, live: true, sources: [], cancels: [], timers: [] };
  }
  function trackSource(g, node) {
    g.sources.push(node);
    try { node.start(); } catch (e) {}
    return node;
  }
  function loopNoise(g, type, freq, q, level) {
    var src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    src.buffer = longNoise(); src.loop = true;
    filter.type = type || 'lowpass';
    filter.frequency.value = freq || 900;
    filter.Q.value = q == null ? 0.7 : q;
    gain.gain.value = level;
    src.connect(filter); filter.connect(gain); gain.connect(g.bus);
    trackSource(g, src);
    return { source: src, filter: filter, gain: gain };
  }
  function lfo(g, target, param, depth, rate) {
    var osc = ctx.createOscillator(), amt = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = rate || 0.1;
    amt.gain.value = depth;
    osc.connect(amt); amt.connect(param);
    trackSource(g, osc);
    return osc;
  }
  function repeat(g, min, max, fn) {
    var timer = null;
    function arm() {
      timer = window.setTimeout(function () {
        timer = null;
        if (!g.live || !enabled()) return;
        try { fn(); } catch (e) { /* one bad event must not stop the ambience */ }
        arm();
      }, (min + Math.random() * Math.max(0, max - min)) * 1000);
    }
    g.cancels.push(function () { if (timer !== null) window.clearTimeout(timer); });
    arm();
  }
  function tinyTone(g, freq, dur, peak, endFreq, type, delay) {
    tone(freq, delay || 0, dur || 0.06, type || 'sine', peak, endFreq, g.bus);
  }
  function tinyNoise(g, dur, peak, type, freq, endFreq, delay) {
    noise(delay || 0, dur || 0.03, peak, type || 'bandpass', freq, endFreq, g.bus);
  }

  function buildGraph(id) {
    var g = newGraph(id);
    if (id === 'sunny') {
      var wind = loopNoise(g, 'lowpass', 820, 0.6, 0.055);
      lfo(g, wind, wind.filter.frequency, 260, 0.07);
      lfo(g, wind, wind.gain.gain, 0.018, 0.11);
      repeat(g, 1.6, 4.2, function () {
        var base = 1600 + Math.random() * 900;
        tinyTone(g, base, 0.09, 0.022, base * 1.28);
        tinyTone(g, base * 1.1, 0.07, 0.014, base * 0.82, 'sine', 0.12);
      });
    } else if (id === 'dusk') {
      loopNoise(g, 'lowpass', 320, 0.6, 0.014);
      repeat(g, 0.5, 1.2, function () {
        var f = 3800 + Math.random() * 900;
        for (var i = 0; i < 3; i++) tinyTone(g, f, 0.035, 0.018, f * 0.94, 'sine', i * 0.075);
      });
    } else if (id === 'rain') {
      loopNoise(g, 'bandpass', 1900, 0.5, 0.085);
      var roof = loopNoise(g, 'lowpass', 480, 0.7, 0.032);
      lfo(g, roof, roof.gain.gain, 0.01, 0.08);
      repeat(g, 0.25, 1.1, function () {
        tinyTone(g, 780 + Math.random() * 500, 0.055, 0.018, 380);
      });
    } else if (id === 'hail') {
      loopNoise(g, 'highpass', 2800, 0.8, 0.05);
      loopNoise(g, 'lowpass', 280, 0.6, 0.035);
      repeat(g, 0.1, 0.34, function () {
        tinyNoise(g, 0.022, 0.05, 'bandpass', 3200 + Math.random() * 2400);
        tinyTone(g, 1200 + Math.random() * 800, 0.018, 0.018, 700, 'square');
      });
    } else if (id === 'city') {
      var hum = ctx.createOscillator(), sub = ctx.createOscillator(), filter = ctx.createBiquadFilter(), hg = ctx.createGain();
      hum.type = 'sine'; sub.type = 'triangle';
      hum.frequency.value = 56; sub.frequency.value = 59;
      filter.type = 'lowpass'; filter.frequency.value = 190;
      hg.gain.value = 0.02;
      hum.connect(filter); sub.connect(filter); filter.connect(hg); hg.connect(g.bus);
      trackSource(g, hum); trackSource(g, sub);
      repeat(g, 8, 17, function () {
        tinyTone(g, 186, 0.48, 0.014, 172, 'sawtooth');
        tinyTone(g, 248, 0.4, 0.009, 234, 'triangle', 0.03);
      });
      repeat(g, 13, 26, function () {
        tinyTone(g, 640, 0.55, 0.012, 980, 'sine');
        tinyTone(g, 980, 0.4, 0.009, 520, 'sine', 0.55);
      });
    } else if (id === 'candle') {
      loopNoise(g, 'lowpass', 190, 0.7, 0.012);
      repeat(g, 0.1, 0.46, function () {
        tinyNoise(g, 0.014 + Math.random() * 0.02, 0.022 + Math.random() * 0.02,
          'bandpass', 1800 + Math.random() * 3200);
      });
    } else if (id === 'beach') {
      var waves = loopNoise(g, 'lowpass', 720, 0.6, 0.06);
      lfo(g, waves, waves.gain.gain, 0.038, 0.13);
      lfo(g, waves, waves.filter.frequency, 260, 0.13);
      repeat(g, 3.2, 8, function () {
        tinyTone(g, 880 + Math.random() * 240, 0.28, 0.02, 1400, 'sine');
        tinyTone(g, 1320, 0.22, 0.012, 720, 'sine', 0.3);
      });
    } else {
      loopNoise(g, 'lowpass', 700, 0.6, 0.02);
    }
    return g;
  }

  function stopGraph(g) {
    if (!g) return;
    g.live = false;
    g.cancels.forEach(function (off) { try { off(); } catch (e) {} });
    g.cancels = []; g.timers = [];
    g.sources.forEach(function (src) { try { src.stop(); } catch (e) {} });
    g.sources = [];
    try { g.bus.disconnect(); } catch (e) {}
  }
  function fadeOut(g, dur) {
    if (!g) return;
    g.live = false;
    g.cancels.forEach(function (off) { try { off(); } catch (e) {} });
    g.cancels = []; g.timers = [];
    ramp(g.bus.gain, 0.0001, dur);
    g.sources.forEach(function (src) { try { src.stop(ctx.currentTime + dur + 0.1); } catch (e) {} });
    g.sources = [];
    var timer = window.setTimeout(function () {
      stopGraph(g);
      var i = ambState.fading.indexOf(g);
      if (i >= 0) ambState.fading.splice(i, 1);
    }, (dur + 0.2) * 1000);
    g.cancels.push(function () { window.clearTimeout(timer); });
    ambState.fading.push(g);
  }
  function stopAmbience(immediate) {
    var list = [];
    if (ambState.active) { list.push(ambState.active); ambState.active = null; }
    ambState.fading.forEach(function (g) { if (list.indexOf(g) === -1) list.push(g); });
    ambState.fading = [];
    list.forEach(function (g) { if (immediate) stopGraph(g); else fadeOut(g, 0.22); });
  }
  function syncAmbienceGain() {
    if (!ctx || !ambState.active || !ambState.active.bus) return;
    ramp(ambState.active.bus.gain, busGain(), 0.12);
  }
  function ambienceScene(on) {
    ambState.scene = !!on;
    if (!ambState.scene) { stopAmbience(true); return false; }
    return setAmbience(ambState.currentId);
  }
  function setAmbience(id, opts) {
    opts = opts || {};
    if (id) ambState.currentId = id;
    if (!ambState.scene || ambState.muted || !enabled() || !ctx) { stopAmbience(!!opts.immediate); return false; }
    if (ambState.active && ambState.active.id === id && !opts.force) { syncAmbienceGain(); return true; }
    var prev = ambState.active;
    var g = buildGraph(id);
    ambState.active = g;
    ramp(g.bus.gain, busGain(), opts.immediate ? 0.01 : 1.1);
    if (prev) fadeOut(prev, opts.immediate ? 0.01 : 1.1);
    return true;
  }
  function ambienceToggle() {
    ambState.muted = !ambState.muted;
    if (ambState.muted) stopAmbience(false);
    else setAmbience(ambState.currentId, { force: true });
    return !ambState.muted;
  }
  function ambienceEnabled() { return !ambState.muted && !!ambState.active; }
  function ambienceBoost(on) {
    ambState.boost = on ? 1.5 : 1;
    syncAmbienceGain();
    return ambState.boost;
  }
  function thunder() {
    if (!enabled() || !ctx || !ambState.active || ambState.muted) return false;
    var dest = ambState.active.bus;
    noise(0, 1.7, 0.4, 'lowpass', 130, 38, dest);
    tone(52, 0.02, 1.5, 'sine', 0.2, 27, dest);
    tone(41, 0.24, 1.2, 'triangle', 0.1, 24, dest);
    return true;
  }

  document.addEventListener('pointerdown', function () { unlock(); }, true);
  document.addEventListener('keydown', function () { unlock(); }, true);
  document.addEventListener('pm:settings', function (e) {
    var key = e && e.detail && e.detail.key;
    if (!key || key === 'volume' || key === 'sound' || key === 'ambience' || key === 'all') syncVolume();
    if (key === 'ambience' || !key || key === 'all') syncAmbienceGain();
    if (key === 'sound' && !(e && e.detail && e.detail.value)) stopAmbience(true);
    if (!enabled()) stopAmbience(true);
    else if (ambState.scene && (key === 'sound' || !key || key === 'all')) setAmbience(ambState.currentId, { force: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { stopEngine(); stopAmbience(false); }
    else if (ambState.scene && !ambState.muted) setAmbience(ambState.currentId, { force: true });
  });
  document.addEventListener('click', function (e) {
    if (!enabled()) return;
    var t = e.target;
    if (closest(t, 'input,select,textarea')) return;
    var named = closest(t, '[data-sound]');
    if (named) { play(named.getAttribute('data-sound')); return; }
    if (closest(t, 'a[href], [data-route]')) { play('nav'); return; }
    if (closest(t, 'button, label.btn, .chip, .seg-btn, .cam-preset, .rank-chip')) play('click');
  });
  document.addEventListener('pointerover', function (e) {
    if (!enabled()) return;
    var now = performance.now();
    if (now - lastHover < 60) return;
    if (!closest(e.target, 'button, a[href], .chip, .tab, .nav-link, .cam-preset, label.btn')) return;
    lastHover = now;
    play('hover');
  }, { passive: true });

  PM.sound = {
    play: play, unlock: unlock, ready: enabled, syncVolume: syncVolume,
    engine: engine, stopEngine: stopEngine, names: Object.keys(sounds),
    ambience: setAmbience, ambienceScene: ambienceScene, ambienceToggle: ambienceToggle,
    ambienceEnabled: ambienceEnabled, ambienceBoost: ambienceBoost,
    ambienceMuted: function () { return ambState.muted; },
    ambienceCurrent: function () { return ambState.currentId; },
    stopAmbience: stopAmbience, thunder: thunder
  };
})();
