(function () {
  var PM = window.PM = window.PM || {};
  var initialized = false;

  function root(id) { return document.getElementById(id) || document.body; }
  function reducedMotion() {
    var mq = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return !!mq || !!(PM.game && PM.game.state().settings.motion);
  }
  function applySettings() {
    var s = PM.game.state().settings, root = document.documentElement;
    root.setAttribute('data-theme', s.theme || 'midnight');
    root.setAttribute('data-reduce-motion', s.motion ? 'true' : 'false');
    root.setAttribute('data-grain', s.grain ? 'true' : 'false');
    root.setAttribute('data-scanlines', s.scanlines ? 'true' : 'false');
    root.setAttribute('data-density', s.artDensity || 'chunky');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', getComputedStyle(document.body).backgroundColor);
    if (PM.redrawArt) PM.redrawArt();
  }
  var TONE_MAP = { chime: 'chime', badge: 'chime', thunk: 'seal', click: 'click' };
  function tone(kind) {
    if (PM.sound) PM.sound.play(TONE_MAP[kind] || 'click');
  }
  function countUp(node, to, format) {
    if (!node) return;
    to = Number(to) || 0;
    format = format || function (v) { return String(Math.round(v)); };
    if (node._pmCountFrame) cancelAnimationFrame(node._pmCountFrame);
    var from = Number(node._pmCountValue) || 0;
    if (reducedMotion() || from === to) {
      node._pmCountValue = to; node.textContent = format(to); return;
    }
    var start = performance.now(), dur = 620;
    function step(now) {
      var t = Math.min(1, (now - start) / dur);
      t = Math.floor(t * 12) / 12;
      var v = from + (to - from) * t;
      node.textContent = format(v);
      node._pmCountValue = v;
      if (t < 1) node._pmCountFrame = requestAnimationFrame(step);
      else { node._pmCountFrame = 0; node._pmCountValue = to; node.textContent = format(to); }
    }
    node._pmCountFrame = requestAnimationFrame(step);
  }

  function h(tag, attrs, children) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class' || k === 'className') { node.className = v; return; }
      if (k === 'text') { node.textContent = v; return; }
      if (k === 'html') { node.innerHTML = v; return; }
      if (k === 'style') {
        if (typeof v === 'string') node.style.cssText = v;
        else Object.keys(v).forEach(function (s) {
          if (s.indexOf('--') === 0) node.style.setProperty(s, v[s]);
          else node.style[s] = v[s];
        });
        return;
      }
      if (k === 'dataset') { Object.keys(v).forEach(function (d) { node.dataset[d] = v[d]; }); return; }
      if (k === 'aria') { Object.keys(v).forEach(function (a) { node.setAttribute('aria-' + a, v[a]); }); return; }
      if (k.indexOf('on') === 0 && typeof v === 'function') { node.addEventListener(k.slice(2).toLowerCase(), v); return; }
      if (v === true) { node.setAttribute(k, ''); return; }
      node.setAttribute(k, v);
    });
    var list = Array.prototype.slice.call(arguments, 2);
    function append(c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) { c.forEach(append); return; }
      node.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    list.forEach(append);
    return node;
  }

  function toast(msg, opts) {
    opts = opts || {};
    var host = root('toast-root');
    var node = h('div', { class: 'toast toast-' + (opts.type || 'info') },
      h('span', { class: 'toast-glyph', 'aria-hidden': 'true', text: opts.type === 'warn' ? '!' : opts.type === 'good' ? '+' : '>' }),
      h('span', { text: String(msg) })
    );
    host.appendChild(node);
    while (host.children.length > 4) host.removeChild(host.firstChild);
    var life = opts.duration || 3200;
    window.setTimeout(function () {
      node.classList.add('out');
      window.setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 240);
    }, life);
    return node;
  }

  var dialogQueue = [], dialogOpen = false;
  function dialog(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      function launch() {
        dialogOpen = true;
        var host = root('dialog-root');
        var settled = false;
        var backdrop = h('div', { class: 'dlg-backdrop' });
        var panel = h('div', {
          class: 'dlg panel' + (opts.className ? ' ' + opts.className : ''), role: 'dialog', 'aria-modal': 'true',
          'aria-label': typeof opts.title === 'string' ? opts.title.replace(/[<>]/g, '') : 'Dialog'
        });
        var title = h('h2');
        if (typeof opts.title === 'string') title.textContent = opts.title; else title.appendChild(opts.title);
        var body = h('div', { class: 'dlg-body' });
        if (typeof opts.body === 'string') body.innerHTML = opts.body;
        else if (opts.body) body.appendChild(opts.body);
        var actions = h('div', { class: 'dlg-actions' });
        function focusables() {
          var nodes = panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
          return Array.prototype.slice.call(nodes).filter(function (n) {
            return !n.disabled && n.getAttribute('aria-hidden') !== 'true' && n.offsetParent !== null;
          });
        }
        var onKey = function (e) {
          if (settled) return;
          if (e.key === 'Escape') { e.preventDefault(); close(null); }
          if (e.key === 'Tab') {
            var list = focusables();
            if (!list.length) return;
            var first = list[0], last = list[list.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
          }
        };
        function close(value) {
          if (settled) return;
          settled = true;
          document.removeEventListener('keydown', onKey);
          panel.classList.add('closing');
          window.setTimeout(function () {
            if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
            dialogOpen = false;
            if (dialogQueue.length) dialogQueue.shift()();
          }, reducedMotion() ? 0 : 180);
          resolve(value);
        }
        (opts.actions || [{ label: 'Close', value: false }]).forEach(function (a) {
          actions.appendChild(h('button', {
            type: 'button',
            class: 'btn ' + (a.kind === 'primary' ? 'btn-primary' : a.kind === 'ghost' ? 'btn-ghost' : ''),
            disabled: !!a.disabled,
            onclick: function () { close(a.value); }
          }, a.label));
        });
        backdrop.appendChild(panel);
        panel.appendChild(title); panel.appendChild(body); panel.appendChild(actions);
        backdrop.addEventListener('mousedown', function (e) { if (e.target === backdrop) close(null); });
        document.addEventListener('keydown', onKey);
        var trigger = document.activeElement;
        host.appendChild(backdrop);
        if (trigger && trigger.getBoundingClientRect && trigger !== document.body && !backdrop.contains(trigger)) {
          var tr = trigger.getBoundingClientRect(), pr = panel.getBoundingClientRect();
          function pct(v, size) { return Math.max(0, Math.min(100, v / Math.max(1, size) * 100)) + '%'; }
          panel.style.setProperty('--dlg-ox', pct(tr.left + tr.width / 2 - pr.left, pr.width));
          panel.style.setProperty('--dlg-oy', pct(tr.top + tr.height / 2 - pr.top, pr.height));
        }
        var focusTarget = panel.querySelector('[data-autofocus]') || panel.querySelector('button, input, select, [tabindex]') || panel;
        focusTarget.focus && focusTarget.focus();
        if (typeof opts.onOpen === 'function') opts.onOpen(panel);
      }
      if (dialogOpen) dialogQueue.push(launch); else launch();
    });
  }

  function celebrate(kind, data) {
    data = data || {};
    var quick = reducedMotion();
    if (kind === 'rankup') {
      if (PM.sound) PM.sound.play('fanfare');
      var rankBody = h('div', {},
        h('p', { text: 'You now hold the rank of ' + data.to.name + '.' }),
        h('p', { class: 'rank-unlock', text: data.to.unlock })
      );
      dialog({ title: '<RANK_UP>_', body: rankBody, actions: [{ label: 'Carry on', kind: 'primary', value: true }] });
      return;
    }
    if (kind === 'badge') {
      if (PM.sound) PM.sound.play('chime');
      var badge = data.badge || data;
      var badgeBody = h('div', { class: 'badge-celebrate' },
        h('div', { class: 'medal is-earned', html: badge.icon || '' }),
        h('h2', { text: badge.name || 'Badge earned' }),
        h('p', { text: badge.hint || 'A new mark for your passport.' })
      );
      dialog({ title: '<BADGE_UNLOCKED>_', body: badgeBody, actions: [{ label: 'Nice', kind: 'primary', value: true }] });
      return;
    }
    if (kind === 'seal') {
      if (PM.sound) PM.sound.play('seal');
      if (!quick) {
        document.body.classList.add('screen-shake');
        window.setTimeout(function () { document.body.classList.remove('screen-shake'); }, 300);
      }
      var overlay = h('div', { class: 'celebrate', role: 'presentation' });
      var wrap = h('div', { class: 'seal-wrap' });
      var stamp = h('div', { class: 'stamp-frame seal-slam' },
        h('span', { class: 'seal-stamp-word', text: 'SEALED' }),
        h('span', { class: 'seal-sub', text: 'POSTMARK / DISPATCH' })
      );
      var ripple = h('span', { class: 'ink-ripple' });
      var xpNode = h('strong', { class: 'xp-roll', text: '+0 XP' });
      wrap.appendChild(stamp); wrap.appendChild(xpNode); wrap.appendChild(ripple);
      var cute = PM.game.state().settings.theme === 'cute';
      for (var i = 0; i < 16; i++) {
        var a = (i / 16) * Math.PI * 2;
        wrap.appendChild(h('span', {
          class: cute ? (i % 2 ? 'particle-heart' : 'particle-spark') : 'particle',
          style: {
            '--dx': Math.cos(a) * (80 + (i % 4) * 28) + 'px',
            '--dy': Math.sin(a) * (70 + (i % 3) * 30) + 'px',
            background: cute ? null : (i % 3 === 0 ? 'var(--accent)' : 'var(--accent2)')
          }
        }));
      }
      overlay.appendChild(wrap);
      document.body.appendChild(overlay);
      var rollTo = Number(data.gained) || 0, rollStart = performance.now();
      function roll(now) {
        var t = quick ? 1 : Math.min(1, (now - rollStart) / 780);
        xpNode.textContent = '+' + Math.round(rollTo * t) + ' XP';
        if (t < 1) requestAnimationFrame(roll);
      }
      requestAnimationFrame(roll);
      var life = quick ? 550 : 1500;
      window.setTimeout(function () {
        overlay.classList.add('out');
        window.setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 260);
      }, life);
      return overlay;
    }
  }

  function settingsDialog() {
    var settings = PM.game.state().settings;
    var body = h('div', { class: 'settings-grid' });
    var themeRow = h('div', { class: 'setting-row' }, h('span', { text: 'Theme' }));
    var themeWrap = h('div', { class: 'theme-options' });
    PM.config.themes.forEach(function (t) {
      themeWrap.appendChild(h('button', {
        type: 'button', class: 'theme-btn', 'aria-pressed': String(settings.theme === t.id),
        style: { '--sw-bg': t.bg, '--sw-surface': t.surface, '--sw-accent': t.accent },
        onclick: function () {
          PM.game.setSetting('theme', t.id);
          themeWrap.querySelectorAll('.theme-btn').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
        }
      },
        h('span', { class: 'theme-swatch', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
        t.label
      ));
    });
    themeRow.appendChild(themeWrap);

    var cursorWrap = h('div', { class: 'option-row' });
    function syncCursor() {
      var current = PM.game.state().settings.cursorStyle;
      cursorWrap.querySelectorAll('.option-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.value === current));
      });
      var box = body.querySelector('[data-cursor-toggle]');
      if (box) box.checked = PM.game.state().settings.cursor;
    }
    PM.config.cursorStyles.forEach(function (o) {
      cursorWrap.appendChild(h('button', {
        type: 'button', class: 'option-btn', 'data-value': o.id,
        'aria-pressed': String(settings.cursorStyle === o.id),
        onclick: function () { PM.game.setSetting('cursorStyle', o.id); syncCursor(); }
      }, o.label));
    });
    var cursorRow = h('div', { class: 'setting-row' }, h('span', { text: 'Cursor style' }), cursorWrap);

    var densityWrap = h('div', { class: 'option-row' });
    PM.config.densities.forEach(function (o) {
      densityWrap.appendChild(h('button', {
        type: 'button', class: 'option-btn', 'aria-pressed': String(settings.artDensity === o.id),
        onclick: function () {
          PM.game.setSetting('artDensity', o.id);
          densityWrap.querySelectorAll('.option-btn').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
        }
      }, o.label));
    });

    var depotQualityWrap = h('div', { class: 'option-row' });
    function syncDepotQuality() {
      var current = PM.game.state().settings.depotQuality || 'low';
      depotQualityWrap.querySelectorAll('.option-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.value === current));
      });
    }
    (PM.config.depotQualities || []).forEach(function (o) {
      depotQualityWrap.appendChild(h('button', {
        type: 'button', class: 'option-btn', 'data-value': o.id,
        'aria-pressed': String((settings.depotQuality || 'low') === o.id),
        onclick: function () { PM.game.setSetting('depotQuality', o.id); syncDepotQuality(); }
      }, o.label));
    });

    var roomQualityWrap = h('div', { class: 'option-row' });
    function syncRoomQuality() {
      var current = PM.game.state().settings.roomQuality || 'low';
      roomQualityWrap.querySelectorAll('.option-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.value === current));
      });
    }
    (PM.config.roomQualities || []).forEach(function (o) {
      roomQualityWrap.appendChild(h('button', {
        type: 'button', class: 'option-btn', 'data-value': o.id,
        'aria-pressed': String((settings.roomQuality || 'low') === o.id),
        onclick: function () { PM.game.setSetting('roomQuality', o.id); syncRoomQuality(); }
      }, o.label));
    });

    var roomPixelsWrap = h('div', { class: 'option-row' });
    function syncRoomPixels() {
      var current = PM.game.state().settings.roomPixels || 'medium';
      roomPixelsWrap.querySelectorAll('.option-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.value === current));
      });
    }
    (PM.config.pixelModes || []).forEach(function (o) {
      roomPixelsWrap.appendChild(h('button', {
        type: 'button', class: 'option-btn', 'data-value': o.id,
        'aria-pressed': String((settings.roomPixels || 'medium') === o.id),
        onclick: function () { PM.game.setSetting('roomPixels', o.id); syncRoomPixels(); }
      }, o.label));
    });

    var depotDensityWrap = h('div', { class: 'option-row' });
    function syncDepotDensity() {
      var current = PM.game.state().settings.depotDensity || 'balanced';
      depotDensityWrap.querySelectorAll('.option-btn').forEach(function (b) {
        b.setAttribute('aria-pressed', String(b.dataset.value === current));
      });
    }
    (PM.config.depotDensities || []).forEach(function (o) {
      depotDensityWrap.appendChild(h('button', {
        type: 'button', class: 'option-btn', 'data-value': o.id,
        'aria-pressed': String((settings.depotDensity || 'balanced') === o.id),
        onclick: function () { PM.game.setSetting('depotDensity', o.id); syncDepotDensity(); }
      }, o.label));
    });

    var toggleInputs = [];
    function toggle(label, key, extra) {
      var input = h('input', {
        type: 'checkbox', checked: !!settings[key],
        onchange: function () {
          PM.game.setSetting(key, this.checked);
          if (extra === 'cursor') syncCursor();
          if (key === 'sound' && this.checked && PM.sound) {
            PM.sound.unlock();
            PM.sound.play('pop');
          }
        }
      });
      if (extra === 'cursor') input.setAttribute('data-cursor-toggle', '');
      toggleInputs.push({ key: key, input: input });
      return h('label', { class: 'toggle' }, h('span', { text: label }), input, h('span', { class: 'toggle-track' }));
    }
    function syncAll() {
      var cur = PM.game.state().settings;
      themeWrap.querySelectorAll('.theme-btn').forEach(function (b, i) {
        b.setAttribute('aria-pressed', String(PM.config.themes[i].id === cur.theme));
      });
      densityWrap.querySelectorAll('.option-btn').forEach(function (b, i) {
        b.setAttribute('aria-pressed', String(PM.config.densities[i].id === cur.artDensity));
      });
      syncDepotQuality();
      syncRoomQuality();
      syncRoomPixels();
      syncDepotDensity();
      syncCursor();
      toggleInputs.forEach(function (t) { t.input.checked = !!cur[t.key]; });
      volumeInput.value = String(cur.volume == null ? 40 : cur.volume);
      volumeReadout.textContent = volumeInput.value + '%';
      ambienceInput.value = String(cur.ambience == null ? 45 : cur.ambience);
      ambienceReadout.textContent = ambienceInput.value + '%';
    }

    function slider(label, key, fallback, ariaLabel) {
      var input = h('input', {
        type: 'range', min: '0', max: '100', step: '5',
        value: String(settings[key] == null ? fallback : settings[key]),
        'aria-label': ariaLabel
      });
      var readout = h('strong', { class: 'volume-readout mono', text: input.value + '%' });
      input.addEventListener('input', function () {
        PM.game.setSetting(key, Number(this.value));
        readout.textContent = this.value + '%';
      });
      return { input: input, readout: readout, row: h('div', { class: 'setting-row volume-row' },
        h('span', { text: label }), h('div', { class: 'volume-wrap' }, input, readout)) };
    }
    var volume = slider('Master volume', 'volume', 40, 'Master volume');
    var volumeInput = volume.input, volumeReadout = volume.readout, volumeRow = volume.row;
    var ambience = slider('Ambience', 'ambience', 45, 'Ambience volume');
    var ambienceInput = ambience.input, ambienceReadout = ambience.readout, ambienceRow = ambience.row;

    function textSetting(label, key, placeholder, hint) {
      var input = h('input', {
        type: 'text', class: 'j-field', maxlength: key === 'senderName' ? '80' : '300',
        placeholder: placeholder, 'aria-label': label,
        value: String(settings[key] || ''),
        onchange: function () { PM.game.setSetting(key, this.value.trim()); }
      });
      return h('div', { class: 'setting-row setting-text-row' },
        h('span', {}, h('span', { text: label }), hint ? h('small', { class: 'setting-hint mono', text: hint }) : null),
        input);
    }

    var actionsRow = h('div', { class: 'settings-actions-row' });
    var demoBtn = h('button', {
      type: 'button', class: 'btn',
      onclick: function () {
        if (PM.demo && PM.demo.load) PM.demo.load();
        else toast('Demo album is unavailable.', { type: 'warn' });
      }
    }, 'Load demo album');
    var clearDemoBtn = h('button', {
      type: 'button', class: 'btn',
      onclick: function () {
        if (PM.demo && PM.demo.clear) PM.demo.clear();
        else toast('Demo album is unavailable.', { type: 'warn' });
      }
    }, 'Clear demo stamps');
    var resetBtn = h('button', { type: 'button', class: 'btn' }, 'Reset progress');
    var armed = false;
    resetBtn.addEventListener('click', function () {
      if (!armed) { armed = true; resetBtn.textContent = 'Click again to confirm'; return; }
      PM.game.reset(); applySettings(); syncAll(); toast('Progress reset.', { type: 'good' });
      resetBtn.textContent = 'Reset progress'; armed = false;
    });
    var rebuildBtn = h('button', {
      type: 'button', class: 'btn', text: 'Rebuild village',
      onclick: function () {
        if (PM.depot && PM.depot.rebuild) { PM.depot.rebuild(); toast('The village was rebuilt.', { type: 'good' }); }
        else toast('The depot is not ready yet.', { type: 'warn' });
      }
    });
    actionsRow.appendChild(demoBtn); actionsRow.appendChild(clearDemoBtn); actionsRow.appendChild(rebuildBtn); actionsRow.appendChild(resetBtn);

    body.appendChild(themeRow);
    body.appendChild(cursorRow);
    body.appendChild(toggle('Custom cursor', 'cursor', 'cursor'));
    body.appendChild(toggle('Film grain', 'grain'));
    body.appendChild(toggle('Scanlines', 'scanlines'));
    body.appendChild(h('div', { class: 'setting-row' }, h('span', { text: 'Pixel density of UI art' }), densityWrap));
    body.appendChild(toggle('Live depot preview', 'depotPreview'));
    body.appendChild(h('div', { class: 'setting-row' }, h('span', { text: 'Depot quality' }), depotQualityWrap));
    body.appendChild(h('div', { class: 'setting-row' }, h('span', { text: 'Study room quality' }), roomQualityWrap));
    body.appendChild(h('div', { class: 'setting-row' }, h('span', { text: 'Room pixel size' }), roomPixelsWrap));
    body.appendChild(h('div', { class: 'setting-row' },
      h('span', {}, h('span', { text: 'Depot density' }), h('small', { class: 'setting-hint mono', text: 'Open keeps the lanes clear; Balanced fills the village.' })),
      depotDensityWrap));
    body.appendChild(textSetting('Your name', 'senderName', 'Name on shared parcels', 'Saved on this device'));
    body.appendChild(textSetting('Public site URL', 'publicUrl', location.href.split('#')[0], 'Needed for share links when hosted'));
    if (/^file:/i.test(String(location.protocol || '')) || /^file:/i.test(String(settings.publicUrl || ''))) {
      body.appendChild(h('p', { class: 'dock-privacy setting-warning', text:
        'This link only opens for others once the site is hosted. Host the folder (for example Netlify Drop) and paste the public URL in Settings.' }));
    }
    body.appendChild(h('p', { class: 'dock-privacy setting-privacy', text:
      'Share links contain the stamps, pages and notes you send. Anyone with the link can read them.' }));
    body.appendChild(toggle('Sound effects', 'sound'));
    body.appendChild(volumeRow);
    body.appendChild(ambienceRow);
    body.appendChild(toggle('Reduce motion', 'motion'));
    body.appendChild(actionsRow);
    return dialog({ title: '<SETTINGS>_', body: body, actions: [{ label: 'Done', kind: 'primary', value: true }] });
  }

  function init() {
    if (initialized) return;
    initialized = true;
    applySettings();
    document.addEventListener('pm:xp', function (e) {
      if (e.detail && e.detail.gained > 0) toast('+' + e.detail.gained + ' XP · ' + e.detail.event, { type: 'good' });
    });
    document.addEventListener('pm:rankup', function (e) { celebrate('rankup', e.detail); });
    document.addEventListener('pm:badge', function (e) {
      var data = e.detail || {};
      var id = data.badge && data.badge.id;
      if (PM._quietBadges && id && PM._quietBadges[id]) { delete PM._quietBadges[id]; return; }
      celebrate('badge', data);
    });
    document.addEventListener('pm:settings', applySettings);
    if (PM._dbToast) { toast(PM._dbToast, { type: 'warn', duration: 7000 }); PM._dbToast = null; }
  }

  PM.ui = {
    h: h, toast: toast, dialog: dialog, celebrate: celebrate,
    settings: settingsDialog, openSettings: settingsDialog,
    applyTheme: applySettings, applySettings: applySettings,
    reducedMotion: reducedMotion, tone: tone, countUp: countUp, init: init
  };
  init();
})();
