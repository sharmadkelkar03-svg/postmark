(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var M = PM.roomMood = PM.roomMood || {};
  var defs = (PM.config && PM.config.roomMoods) || [];
  var currentId = 'sunny', from = null, to = null, t = 1, duration = 0.6;
  var listeners = [], controlSet = null, liveEl = null;
  // Older journal entries used uppercase word labels. They map onto the room
  // ids so a saved page still restores an equivalent mood after the upgrade.
  var legacy = {
    BRIGHT: 'sunny', CALM: 'dusk', CURIOUS: 'city', RESTLESS: 'rain',
    TENDER: 'candle', TIRED: 'dusk', ANGRY: 'rain', LONELY: 'city',
    SUNNY: 'sunny', DUSK: 'dusk', RAIN: 'rain', HAIL: 'hail',
    CITY: 'city', CANDLE: 'candle', BEACH: 'beach'
  };

  function h() { return PM.ui.h.apply(PM.ui, arguments); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function def(id) {
    for (var i = 0; i < defs.length; i++) if (defs[i].id === id) return defs[i];
    return defs[0] || { id: 'sunny', name: 'SUNNY COUNTRYSIDE', minRank: 0 };
  }
  function xp() { return (PM.game && PM.game.state().xp) || 0; }
  function unlocked(d) { return xp() >= (d.minRank || 0); }
  function indexOf(id) {
    for (var i = 0; i < defs.length; i++) if (defs[i].id === id) return i;
    return 0;
  }
  function coerce(id) {
    var key = String(id == null ? '' : id).trim();
    if (!key) return defs[0] ? defs[0].id : 'sunny';
    for (var i = 0; i < defs.length; i++) {
      if (defs[i].id === key || defs[i].name.toUpperCase() === key.toUpperCase()) return defs[i].id;
    }
    var upper = key.toUpperCase();
    if (legacy[upper] && indexOf(legacy[upper]) >= 0) return legacy[upper];
    return defs[0] ? defs[0].id : 'sunny';
  }
  function meta(id) { return def(coerce(id)); }
  function icon(id) { return meta(id).icon || '·'; }
  function paper(id) { return meta(id).paper || '#FFF8E1'; }
  function ink(id) { return meta(id).ink || '#2A2412'; }
  function announce(text) {
    if (!liveEl) return;
    liveEl.textContent = '';
    window.setTimeout(function () { if (liveEl) liveEl.textContent = String(text || ''); }, 20);
  }

  // Warm, hand-inked palettes. Numeric fields are deliberately simple so a
  // 1.2s cross-fade can lerp without shaders or post-processing.
  function raw(id) {
    var data = {
      sunny: { skyTop: '#7FBCE0', skyBottom: '#F7E8BE', horizon: '#D9C68D', land: '#8FA862', land2: '#6F8A50',
        sun: '#FFF3B4', sunY: 8.2, skyLight: 1.15, ambient: 0.72, lamp: 0.16, interior: 0.34,
        fog: '#D7D2B6', fogNear: 22, fogFar: 62, particle: 'dust', particleColor: '#FFF0BE', particleCount: 1,
        outside: 'country', wallTint: '#E8D9BB', curtain: 0.22 },
      dusk: { skyTop: '#5B4B80', skyBottom: '#F0A45D', horizon: '#D97D4D', land: '#6E5A4B', land2: '#4B3E3B',
        sun: '#FFD070', sunY: 4.4, skyLight: 0.95, ambient: 0.48, lamp: 0.48, interior: 0.58,
        fog: '#8E6B62', fogNear: 14, fogFar: 46, particle: 'dust', particleColor: '#FFD79A', particleCount: 1,
        outside: 'country', wallTint: '#D8B894', curtain: 0.45 },
      rain: { skyTop: '#33424F', skyBottom: '#6E8088', horizon: '#5A6A71', land: '#4E6257', land2: '#36483F',
        sun: '#B7C9D0', sunY: 7.5, skyLight: 0.55, ambient: 0.38, lamp: 0.7, interior: 0.72,
        fog: '#52626A', fogNear: 10, fogFar: 36, particle: 'rain', particleColor: '#BFD9E6', particleCount: 1,
        outside: 'country', wallTint: '#B9B7A6', curtain: 0.68 },
      hail: { skyTop: '#283443', skyBottom: '#7D8B96', horizon: '#697985', land: '#45555A', land2: '#313D42',
        sun: '#D8E6ED', sunY: 9.0, skyLight: 0.48, ambient: 0.3, lamp: 0.82, interior: 0.8,
        fog: '#46555F', fogNear: 7, fogFar: 28, particle: 'hail', particleColor: '#E3F0F4', particleCount: 1.4,
        outside: 'storm', wallTint: '#B2B0A5', curtain: 0.82 },
      city: { skyTop: '#0B1533', skyBottom: '#33406B', horizon: '#26345D', land: '#141B31', land2: '#0D1224',
        sun: '#DCE8FF', sunY: 10.2, skyLight: 0.28, ambient: 0.24, lamp: 0.85, interior: 0.9,
        fog: '#1B2545', fogNear: 8, fogFar: 32, particle: 'stars', particleColor: '#FFF4C8', particleCount: 1,
        outside: 'city', wallTint: '#9FA5AE', curtain: 0.5 },
      candle: { skyTop: '#17151C', skyBottom: '#3A2E30', horizon: '#2A2225', land: '#241F22', land2: '#181519',
        sun: '#C8A46E', sunY: 9.4, skyLight: 0.12, ambient: 0.2, lamp: 1.15, interior: 1.0,
        fog: '#241E20', fogNear: 6, fogFar: 24, particle: 'dust', particleColor: '#FFDDA0', particleCount: 1,
        outside: 'dark', wallTint: '#B49A78', curtain: 0.9 },
      beach: { skyTop: '#79C6E8', skyBottom: '#F8E5C8', horizon: '#8FD0D8', land: '#D9C08D', land2: '#7FB3A4',
        sun: '#FFF6C8', sunY: 7.0, skyLight: 1.2, ambient: 0.78, lamp: 0.1, interior: 0.22,
        fog: '#D7E5D6', fogNear: 24, fogFar: 66, particle: 'spray', particleColor: '#EAFBFF', particleCount: 1.2,
        outside: 'beach', wallTint: '#EFDFC2', curtain: 0.18 }
    };
    return data[id] || data.sunny;
  }
  function clone(v) {
    var out = {};
    Object.keys(v).forEach(function (k) {
      out[k] = (THREE && v[k] && v[k].isColor) ? v[k].clone() : (typeof v[k] === 'number' ? v[k] : String(v[k]));
    });
    return out;
  }
  function mix(a, b, f) {
    var out = {};
    Object.keys(b).forEach(function (k) {
      if (THREE && ((a[k] && a[k].isColor) || typeof b[k] === 'string' && /^#/.test(b[k]))) {
        var ca = a[k] && a[k].isColor ? a[k] : new THREE.Color(a[k] || b[k]);
        var cb = b[k] && b[k].isColor ? b[k] : new THREE.Color(b[k]);
        out[k] = ca.clone().lerp(cb, f);
      } else if (typeof b[k] === 'number' && typeof a[k] === 'number') {
        out[k] = a[k] + (b[k] - a[k]) * f;
      } else out[k] = f < 0.5 ? a[k] : b[k];
    });
    out.particle = f < 0.5 ? a.particle : b.particle;
    out.outside = f < 0.5 ? a.outside : b.outside;
    return out;
  }

  var current = clone(raw(currentId));
  function emit(values) {
    var detail = { id: currentId, mood: def(currentId), values: values || current };
    try { document.dispatchEvent(new CustomEvent('pm:room:mood', { detail: detail })); } catch (e) { /* old browser */ }
    listeners.forEach(function (fn) { try { fn(detail); } catch (e) { /* listener */ } });
  }
  function applyDom() {
    var d = def(currentId), r = document.documentElement, v = current;
    if (PM.gl && PM.gl.invalidate) PM.gl.invalidate('room');
    function cssColor(x, fallback) {
      if (!x) return fallback;
      return (THREE && x.isColor) ? '#' + x.getHexString() : String(x);
    }
    r.setAttribute('data-room-mood', currentId);
    r.style.setProperty('--room-sky-a', cssColor(v.skyTop, '#7FBCE0'));
    r.style.setProperty('--room-sky-b', cssColor(v.skyBottom, '#F7E8BE'));
    r.style.setProperty('--room-fx-color', cssColor(v.particleColor, '#FFF0BE'));
    r.style.setProperty('--room-glow', cssColor(v.sun, '#FFF3B4'));
    r.setAttribute('data-room-fx', v.particle || 'dust');
    r.setAttribute('data-room-outside', v.outside || 'country');
    r.setAttribute('data-room-locked', unlocked(d) ? 'false' : 'true');
  }
  function applyRoom() {
    if (PM.room && typeof PM.room.applyMood === 'function') PM.room.applyMood(current, currentId);
  }
  function set(id, opts) {
    opts = opts || {};
    var resolved = coerce(id), d = def(resolved);
    if (!unlocked(d)) {
      var lockText = d.name + ' unlocks at ' + (d.minRank || 0) + ' XP.';
      if (PM.ui && PM.ui.toast) PM.ui.toast(lockText, { type: 'warn' });
      if (PM.sound) PM.sound.play('error');
      announce(lockText);
      syncControls();
      return false;
    }
    var changed = currentId !== resolved;
    currentId = resolved;
    from = clone(current);
    to = raw(resolved);
    t = changed ? 0 : 1;
    if (PM.game && changed && !opts.noSave) PM.game.setSetting('roomMood', resolved);
    if (opts.immediate || (PM.ui && PM.ui.reducedMotion && PM.ui.reducedMotion())) {
      current = clone(to); t = 1;
      if (changed && PM.sound) { PM.sound.play('mood'); PM.sound.ambience(resolved); }
      applyDom(); applyRoom(); emit(); syncControls();
      if (changed) announce('Room mood: ' + d.name + '.');
      return true;
    }
    current = clone(to);
    if (changed) {
      if (PM.sound) { PM.sound.play('mood'); PM.sound.ambience(resolved); }
      announce('Room mood: ' + d.name + '.');
    }
    applyDom(); syncControls(); emit(from);
    return true;
  }
  function update(dt) {
    if (t >= 1 || !to) return;
    t = Math.min(1, t + Math.max(0, Number(dt) || 0) / duration);
    var f = t * t * (3 - 2 * t);
    current = mix(from, to, f);
    applyDom(); applyRoom();
    if (t >= 1) { current = clone(to); applyDom(); applyRoom(); emit(); }
  }
  function step(dir) {
    var list = defs.filter(unlocked);
    if (!list.length) return currentId;
    var i = 0;
    list.forEach(function (d, n) { if (d.id === currentId) i = n; });
    var move = (Number(dir) || 0) < 0 ? -1 : 1;
    var picked = list[(i + move + list.length) % list.length];
    set(picked.id);
    return picked.id;
  }
  function next() { return step(1); }
  function onChange(fn) { if (typeof fn === 'function') listeners.push(fn); return function () {
    var i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1);
  }; }

  function syncControls() {
    if (!controlSet) return;
    var d = def(currentId);
    var used = (PM.game && PM.game.moodEntries) ? PM.game.moodEntries() : [];
    controlSet.readout.textContent = d.icon + ' ' + d.name;
    controlSet.chips.forEach(function (b) {
      var item = def(b.getAttribute('data-value'));
      var open = unlocked(item);
      var fresh = open && used.indexOf(item.id) === -1;
      var active = item.id === currentId;
      b.setAttribute('aria-pressed', String(active));
      b.setAttribute('aria-checked', String(active));
      b.disabled = !open;
      b.tabIndex = active ? 0 : -1;
      b.classList.toggle('is-new', !!fresh);
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-label', item.name + (open ? (fresh ? ', new mood' : '') : ', unlocks at ' + (item.minRank || 0) + ' XP'));
      var lock = b.querySelector('.room-mood-lock');
      if (lock) lock.textContent = open ? (fresh ? 'NEW' : '') : (item.minRank || 0) + ' XP';
    });
  }
  function controls(host) {
    if (!host) return null;
    if (controlSet && controlSet.element && controlSet.element.parentNode) controlSet.element.parentNode.removeChild(controlSet.element);
    var wrap = h('div', { class: 'room-mood-controls', role: 'group', 'aria-label': 'Room mood presets' });
    var readout = h('strong', { class: 'room-mood-readout mono' });
    var chips = h('div', { class: 'room-mood-chips', role: 'radiogroup', 'aria-label': 'Room mood presets' });
    var chipNodes = [];
    function focusChip(i) {
      var n = chipNodes.length;
      if (!n) return;
      var idx = (i + n) % n;
      chipNodes[idx].focus();
    }
    defs.forEach(function (d, i) {
      var btn = h('button', {
        type: 'button', class: 'chip room-mood-chip room-mood-preset', 'data-value': d.id,
        role: 'radio', 'aria-checked': 'false', 'aria-pressed': 'false',
        'aria-label': d.name,
        onclick: function () { set(d.id); },
        onkeydown: function (e) {
          var k = e.key;
          if (k === 'ArrowRight' || k === 'ArrowDown') { e.preventDefault(); focusChip(i + 1); }
          else if (k === 'ArrowLeft' || k === 'ArrowUp') { e.preventDefault(); focusChip(i - 1); }
          else if (k === 'Enter' || k === ' ') { e.preventDefault(); set(d.id); }
          else if (k === 'Home') { e.preventDefault(); focusChip(0); }
          else if (k === 'End') { e.preventDefault(); focusChip(chipNodes.length - 1); }
        }
      },
        h('span', { class: 'room-mood-icon', 'aria-hidden': 'true', text: d.icon || '·' }),
        h('span', { class: 'room-mood-name', text: d.name }),
        h('small', { class: 'room-mood-lock mono' })
      );
      btn.tabIndex = -1;
      if (!d.minRank) btn.setAttribute('title', d.name);
      chipNodes.push(btn);
      chips.appendChild(btn);
    });
    var notes = h('span', { class: 'room-mood-hint mono', text: 'ARROWS · ENTER' });
    wrap.appendChild(h('div', { class: 'room-mood-top' }, readout, notes));
    wrap.appendChild(chips);
    host.appendChild(wrap);
    controlSet = { element: wrap, input: null, readout: readout, chips: chipNodes };
    syncControls();
    return controlSet;
  }

  M.list = function () { return defs.slice(); };
  M.def = def;
  M.coerce = coerce;
  M.meta = meta;
  M.icon = icon;
  M.paper = paper;
  M.ink = ink;
  M.announce = announce;
  M.currentId = function () { return currentId; };
  M.current = function () { return def(currentId); };
  M.values = function () { return clone(current); };
  M.set = set;
  M.step = step;
  M.next = next;
  M.update = update;
  M.onChange = onChange;
  M.controls = controls;
  M.unlocked = function (id) { return unlocked(def(coerce(id))); };
  M.init = function () {
    if (!document.getElementById('pm-mood-live')) {
      liveEl = document.createElement('div');
      liveEl.id = 'pm-mood-live';
      liveEl.className = 'room-sr-status';
      liveEl.setAttribute('role', 'status');
      liveEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(liveEl);
    } else liveEl = document.getElementById('pm-mood-live');
    var saved = coerce((PM.game && PM.game.state().settings.roomMood) || 'sunny');
    if (!unlocked(def(saved))) saved = 'sunny';
    currentId = saved;
    from = clone(raw(saved)); to = clone(raw(saved)); current = clone(raw(saved));
    applyDom();
    document.addEventListener('pm:settings', function (e) {
      var key = e && e.detail && e.detail.key;
      if (key === 'roomMood') {
        var id = coerce((PM.game && PM.game.state().settings.roomMood) || 'sunny');
        if (id !== currentId) set(id, { noSave: true });
      }
      if (!key || key === 'xp') syncControls();
    });
    document.addEventListener('pm:xp', syncControls);
  };
  M.init();
})();
