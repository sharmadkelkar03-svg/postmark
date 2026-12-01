(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var TABS = [
    { id: 'size', label: 'SIZE' }, { id: 'shape', label: 'SHAPE' }, { id: 'type', label: 'TYPE' },
    { id: 'perforation', label: 'PERF' }, { id: 'ink', label: 'INK' }, { id: 'background', label: 'BG' },
    { id: 'texture', label: 'TEXTURE' }, { id: 'print', label: 'PRINT' }, { id: 'border', label: 'BORDER' },
    { id: 'colour', label: 'COLOUR' }, { id: 'treatment', label: 'TREAT' }, { id: 'paper', label: 'PAPER' },
    { id: 'text', label: 'TEXT' }, { id: 'overlay', label: 'OVERLAY' }, { id: 'presets', label: 'PRESETS' }
  ];
  var rootEl = null, mounted = false, seq = 0, urls = [];
  var stamp = null, source = null, settings = null, saved = null;
  var history = [], hIndex = -1, activeTab = 'border', zoom = 1, panX = 0, panY = 0;
  var preview = null, original = null, stage = null, wrap = null, list = [];
  var drag = null, fileInput = null;

  function clone(o) {
    var out = {};
    Object.keys(o || {}).forEach(function (k) { out[k] = o[k]; });
    return out;
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function defaults() { return PM.stamp.settingsFor('mono-dither'); }
  function xp() { return PM.game.state().xp; }
  function rankName(min) {
    var ranks = PM.config.ranks, out = ranks[0];
    ranks.forEach(function (r) { if (min >= r.min) out = r; });
    return out.name;
  }
  function sound(name) { if (PM.sound) PM.sound.play(name || 'click'); }
  function toast(msg, type) { PM.ui.toast(msg, { type: type || 'warn' }); }

  function decodeBlob(blob) {
    if (!blob) return Promise.resolve(null);
    if (window.createImageBitmap) {
      try {
        return window.createImageBitmap(blob).then(function (bmp) { return canvasFrom(bmp); })
          .catch(function () { return imageDecode(blob); });
      } catch (e) { /* fall through */ }
    }
    return imageDecode(blob);
  }
  function canvasFrom(img) {
    var w = img.width || img.naturalWidth || 720, ht = img.height || img.naturalHeight || 720;
    var c = document.createElement('canvas');
    c.width = w; c.height = ht;
    var ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(img, 0, 0, w, ht);
    return c;
  }
  function imageDecode(blob) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(canvasFrom(img)); };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  }
  function blobOf(s) { return (s && (s.png || s.src || s.thumb)) || null; }
  function urlOf(s) {
    var blob = blobOf(s);
    if (!blob) return '';
    try { var u = URL.createObjectURL(blob); urls.push(u); return u; } catch (e) { return ''; }
  }
  function revokeUrls() {
    urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    urls = [];
  }

  function skeletonStrip() {
    var host = rootEl && rootEl.querySelector('#editor-strip');
    if (!host) return;
    host.innerHTML = '';
    for (var i = 0; i < 4; i++) host.appendChild(h('span', { class: 'skeleton editor-thumb-skeleton' }));
  }
  function loadStrip() {
    skeletonStrip();
    var token = ++seq;
    return PM.db.allStamps().then(function (all) {
      if (!mounted || token !== seq) return;
      list = (all || []).filter(Boolean);
      renderStrip();
    }).catch(function () {
      if (!mounted || token !== seq) return;
      list = [];
      renderStrip();
    });
  }
  function renderStrip() {
    var host = rootEl && rootEl.querySelector('#editor-strip');
    if (!host) return;
    revokeUrls();
    host.innerHTML = '';
    var label = h('label', { class: 'editor-tile editor-new', for: 'editor-file', title: 'New from photo' },
      h('span', { class: 'editor-tile-plus', 'aria-hidden': 'true', text: '+' }),
      h('span', { text: 'New from photo' }));
    host.appendChild(label);
    host.appendChild(h('a', { class: 'editor-tile editor-camera', href: '#/camera', title: 'Open camera' },
      h('span', { class: 'editor-tile-icon', html: PM.config.icons.camera }),
      h('span', { text: 'Camera' })));
    list.slice().sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); }).forEach(function (s) {
      var url = urlOf(s);
      var thumb = url ? h('img', { src: url, alt: '', loading: 'lazy' }) : h('span', { class: 'editor-tile-fallback mono', text: 'PM' });
      var tile = h('button', {
        type: 'button', class: 'editor-tile' + (stamp && stamp.id === s.id ? ' is-active' : ''),
        'aria-label': 'Edit ' + String((s.meta && s.meta.title) || 'stamp'),
        onclick: function () { openStamp(s); }
      }, h('span', { class: 'editor-tile-thumb' }, thumb));
      host.appendChild(tile);
    });
  }
  function openStamp(s) {
    decodeBlob(blobOf(s)).then(function (canvas) {
      if (!mounted) return;
      stamp = s; source = canvas;
      settings = clone(clone(s.settings || defaults()));
      saved = clone(settings);
      resetHistory();
      renderStrip();
      renderAll();
    });
  }

  function resetHistory() {
    history = [clone(settings)]; hIndex = 0; syncHistoryButtons();
  }
  function pushHistory() {
    if (history[hIndex] && same(history[hIndex], settings)) return;
    history = history.slice(0, hIndex + 1);
    history.push(clone(settings));
    if (history.length > 21) history.shift();
    hIndex = history.length - 1;
    syncHistoryButtons();
  }
  function undo() {
    if (hIndex <= 0) return;
    hIndex--; settings = clone(history[hIndex]); syncHistoryButtons(); renderAll();
  }
  function redo() {
    if (hIndex >= history.length - 1) return;
    hIndex++; settings = clone(history[hIndex]); syncHistoryButtons(); renderAll();
  }
  function syncHistoryButtons() {
    if (!rootEl) return;
    var u = rootEl.querySelector('#editor-undo'), r = rootEl.querySelector('#editor-redo');
    if (u) u.disabled = hIndex <= 0;
    if (r) r.disabled = hIndex >= history.length - 1;
  }
  function set(key, value) {
    settings[key] = value;
    pushHistory();
    renderAll();
  }

  function renderPlaceholder() {
    if (!preview) return;
    var ctx = preview.getContext('2d');
    preview.width = 720; preview.height = 720;
    ctx.clearRect(0, 0, 720, 720);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface2').trim() || '#1E2128';
    ctx.fillRect(0, 0, 720, 720);
    ctx.strokeStyle = 'rgba(128,128,128,.4)'; ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, 656, 656);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#FFFFFF';
    ctx.font = '600 34px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LOAD A PHOTO', 360, 360);
  }
  function draw() {
    if (!preview) return;
    if (source) PM.stamp.render(preview, source, { settings: settings, width: 720, height: 720 });
    else renderPlaceholder();
    if (wrap) wrap.style.transform = 'translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')';
    if (stage) stage.classList.toggle('is-empty', !source);
    preview.setAttribute('aria-label', source ? 'Live stamp preview' : 'Load a photo');
    var z = rootEl && rootEl.querySelector('#editor-zoom-value');
    if (z) z.textContent = Math.round(zoom * 100) + '%';
  }
  function updateTabArrows() {
    if (!rootEl) return;
    var host = rootEl.querySelector('#editor-tabs');
    var prev = rootEl.querySelector('#editor-tabs-prev'), next = rootEl.querySelector('#editor-tabs-next');
    if (!host || !prev || !next) return;
    prev.disabled = host.scrollLeft <= 2;
    next.disabled = host.scrollLeft + host.clientWidth >= host.scrollWidth - 2;
  }
  function scrollTabs(dir) {
    var host = rootEl && rootEl.querySelector('#editor-tabs');
    if (!host) return;
    var left = host.scrollLeft + dir * Math.max(120, host.clientWidth * 0.6);
    if (host.scrollTo) host.scrollTo({ left: left, behavior: PM.ui.reducedMotion() ? 'auto' : 'smooth' });
    else host.scrollLeft = left;
  }
  function renderTabs() {
    var host = rootEl && rootEl.querySelector('#editor-tabs');
    if (!host) return;
    host.innerHTML = '';
    TABS.forEach(function (t) {
      host.appendChild(h('button', {
        type: 'button', role: 'tab', class: 'editor-tab' + (activeTab === t.id ? ' is-active' : ''),
        'aria-selected': String(activeTab === t.id),
        onclick: function () {
          activeTab = t.id; sound('click'); renderTabs(); renderOptions();
          var active = host.querySelector('.editor-tab.is-active');
          if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          updateTabArrows();
        }
      }, t.label));
    });
    updateTabArrows();
  }
  function locked(item) { return xp() < (item.minRank || 0); }
  function option(item, key) {
    var isLocked = locked(item), active = settings[key] === item.id;
    return h('button', {
      type: 'button',
      class: 'editor-option' + (active ? ' is-active' : '') + (isLocked ? ' is-locked' : ''),
      'aria-pressed': String(active),
      'aria-label': item.name + (isLocked ? ' — locked, rank ' + rankName(item.minRank) : ''),
      onclick: function () {
        if (isLocked) {
          sound('error');
          toast(item.name + ' unlocks at ' + (item.minRank || 0) + ' XP (' + rankName(item.minRank) + ').');
          return;
        }
        sound('click'); set(key, item.id);
      }
    },
      isLocked ? h('span', { class: 'editor-lock', 'aria-hidden': 'true', text: '▣' }) : null,
      h('span', { class: 'editor-option-name', text: item.name }),
      isLocked ? h('span', { class: 'editor-option-rank', text: rankName(item.minRank) }) : null
    );
  }
  function grid(items, key) {
    var wrap = h('div', { class: 'editor-option-grid' });
    items.forEach(function (item) { wrap.appendChild(option(item, key)); });
    return wrap;
  }
  function colourInput(key, label) {
    var fallback = key === 'colour2' ? '#EDE7D6' : '#16181D';
    var input = h('input', { type: 'color', value: settings[key] || fallback, 'aria-label': label });
    input.addEventListener('change', function () { set(key, this.value); });
    return h('label', { class: 'editor-colour' }, h('span', { text: label }), input,
      h('span', { class: 'mono editor-colour-value', text: settings[key] || fallback }));
  }
  function slider(key, label, min, max, step) {
    var row = h('label', { class: 'editor-slider' }, h('span', { text: label }));
    var input = h('input', { type: 'range', min: String(min), max: String(max), step: String(step || 1), value: String(settings[key] == null ? min : settings[key]), 'aria-label': label });
    var val = h('span', { class: 'mono editor-slider-value', text: String(input.value) });
    input.addEventListener('input', function () { settings[key] = Number(this.value); val.textContent = this.value; draw(); });
    input.addEventListener('change', function () { pushHistory(); });
    row.appendChild(input); row.appendChild(val);
    return row;
  }
  function textField(key, label, maxLen, ph) {
    var input = h('input', { class: 'editor-text-input', type: 'text', 'aria-label': label, placeholder: ph || label, maxlength: String(maxLen || 22) });
    input.value = settings[key] || '';
    input.addEventListener('input', function () { settings[key] = this.value.slice(0, maxLen || 22); draw(); });
    input.addEventListener('change', function () { pushHistory(); });
    return h('label', { class: 'editor-field' }, h('span', { class: 'eyebrow', text: label.toUpperCase() }), input);
  }
  function renderOptions() {
    var host = rootEl && rootEl.querySelector('#editor-options');
    if (!host) return;
    host.innerHTML = '';
    if (activeTab === 'size') host.appendChild(grid(PM.stamp.sizes, 'size'));
    else if (activeTab === 'shape') host.appendChild(grid(PM.stamp.shapes || [], 'shape'));
    else if (activeTab === 'type') host.appendChild(grid(PM.stamp.types || [], 'type'));
    else if (activeTab === 'perforation') host.appendChild(grid(PM.stamp.perforations || [], 'perforation'));
    else if (activeTab === 'ink') host.appendChild(grid(PM.stamp.inks || [], 'ink'));
    else if (activeTab === 'background') host.appendChild(grid(PM.stamp.backgrounds || [], 'background'));
    else if (activeTab === 'texture') {
      host.appendChild(grid(PM.stamp.textures || [], 'texture'));
      host.appendChild(slider('textureScale', 'Texture scale', 10, 100, 1));
      host.appendChild(slider('textureOpacity', 'Texture opacity', 0, 60, 1));
    }
    else if (activeTab === 'print') host.appendChild(grid(PM.stamp.prints || [], 'print'));
    else if (activeTab === 'border') host.appendChild(grid(PM.stamp.borders, 'border'));
    else if (activeTab === 'paper') host.appendChild(grid(PM.stamp.papers, 'paper'));
    else if (activeTab === 'treatment') host.appendChild(grid(PM.stamp.treatments, 'treatment'));
    else if (activeTab === 'overlay') host.appendChild(grid(PM.stamp.overlays, 'overlay'));
    else if (activeTab === 'colour') {
      host.appendChild(colourInput('colour', 'Ink'));
      host.appendChild(colourInput('colour2', 'Paper / second ink'));
      host.appendChild(slider('wear', 'Ink wear / distress', 0, 60, 1));
      host.appendChild(slider('rotation', 'Rotation', -15, 15, 1));
      host.appendChild(h('p', { class: 'editor-hint hand', text: '↳ colours tint every preset live' }));
    } else if (activeTab === 'text') {
      host.appendChild(grid(PM.stamp.texts, 'textMode'));
      host.appendChild(textField('city', 'City', 20, 'City'));
      host.appendChild(textField('country', 'Country', 20, 'Country'));
      host.appendChild(textField('date', 'Date (dd|mm|yy)', 8, (function(){var d=new Date(),p=function(n){return n<10?'0'+n:String(n);};return p(d.getDate())+'|'+p(d.getMonth()+1)+'|'+String(d.getFullYear()).slice(-2);})()));
      host.appendChild(textField('denomination', 'Denomination', 10, '25¢ / 1ST'));
      host.appendChild(textField('text', 'Caption', 22, 'Caption'));
      host.appendChild(textField('place', 'Place / location', 22, 'Place'));
      var fontRow = h('div', { class: 'editor-option-grid' });
      [{ id: 'mono', name: 'Mono' }, { id: 'serif', name: 'Serif' }, { id: 'display', name: 'Display' }].forEach(function (f) {
        fontRow.appendChild(h('button', {
          type: 'button', class: 'editor-option' + (settings.font === f.id ? ' is-active' : ''),
          'aria-pressed': String(settings.font === f.id), text: f.name,
          onclick: function () { settings.font = f.id; pushHistory(); renderAll(); }
        }));
      });
      host.appendChild(h('div', { class: 'editor-field' }, h('span', { class: 'eyebrow', text: 'FONT' }), fontRow));
    } else if (activeTab === 'presets') {
      var wrap = h('div', { class: 'editor-preset-grid' });
      PM.stamp.presets.forEach(function (p) {
        var isLocked = locked(p), active = settings.preset === p.id;
        var thumb = h('span', { class: 'editor-preset-thumb', 'aria-hidden': 'true' });
        if (source) thumb.appendChild(PM.stamp.presetThumb(p, source, 56));
        else thumb.style.background = 'linear-gradient(135deg,' + p.colors[0] + ' 50%,' + p.colors[1] + ' 50%)';
        wrap.appendChild(h('button', {
          type: 'button',
          class: 'editor-preset' + (active ? ' is-active' : '') + (isLocked ? ' is-locked' : ''),
          'aria-pressed': String(active),
          'aria-label': p.name + (isLocked ? ' — locked, rank ' + rankName(p.minRank) : ''),
          onclick: function () {
            if (isLocked) { sound('error'); toast(p.name + ' unlocks at ' + p.minRank + ' XP (' + rankName(p.minRank) + ').'); return; }
            sound('pop');
            settings = PM.stamp.settingsFor(p.id);
            pushHistory(); renderAll();
          }
        }, thumb, h('span', { class: 'editor-preset-name', text: p.name }),
          isLocked ? h('span', { class: 'editor-preset-lock', text: '▣ ' + rankName(p.minRank) }) : null));
      });
      host.appendChild(wrap);
    }
  }
  function renderReward() {
    var host = rootEl && rootEl.querySelector('#editor-reward');
    if (!host) return;
    host.innerHTML = '';
    var next = PM.game.nextRank();
    if (!next) {
      host.appendChild(h('div', { class: 'editor-reward-card' },
        h('span', { class: 'bracket-label', text: '<ALL_UNLOCKED>_' }),
        h('p', { text: 'Every route is open. Keep collecting.' })));
      return;
    }
    var items = PM.stamp.PARTS.filter(function (p) { return p.minRank === next.min; });
    var names = items.length ? items.map(function (p) { return p.type + ': ' + p.name; }) : [next.unlock];
    host.appendChild(h('div', { class: 'editor-reward-card' },
      h('span', { class: 'bracket-label', text: '<NEXT_REWARD>_' }),
      h('strong', { text: 'Next unlock at ' + next.name + ' (' + next.min + ' XP)' }),
      h('p', { class: 'editor-reward-list', text: names.slice(0, 8).join(' · ') + (names.length > 8 ? ' · more' : '') })));
  }
  function renderAll() {
    draw(); renderTabs(); renderOptions(); renderReward(); syncHistoryButtons();
  }

  function stampFromCanvas(id, c, copy) {
    return new Promise(function (resolve) {
      var full = document.createElement('canvas'), thumb = document.createElement('canvas');
      PM.stamp.render(full, c, { settings: settings, width: 1080, height: 1080 });
      PM.stamp.render(thumb, c, { settings: settings, width: 320, height: 320 });
      var toBlob = function (canvas) {
        return new Promise(function (r) { canvas.toBlob(function (b) { r(b); }, 'image/png'); });
      };
      Promise.all([toBlob(full), toBlob(thumb)]).then(function (blobs) {
        if (!blobs[0] || !blobs[1]) { resolve(null); return; }
        var oldMeta = (stamp && stamp.meta) || {};
        resolve({
          id: id,
          createdAt: copy || !stamp ? Date.now() : stamp.createdAt,
          png: blobs[0], thumb: blobs[1], src: blobs[0],
          settings: clone(settings),
          meta: clone(oldMeta),
          demo: copy ? false : !!(stamp && stamp.demo)
        });
      });
    });
  }
  function save(copy) {
    if (!source) { sound('error'); toast('Load a photo first.', 'warn'); return; }
    var id = copy || !stamp ? 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8) : stamp.id;
    stampFromCanvas(id, source, copy).then(function (record) {
      if (!record) { sound('error'); toast('Could not render that stamp.', 'warn'); return; }
      var rarity = PM.stamp.rarityFor(settings);
      record.meta.rarity = rarity;
      record.meta.title = record.meta.title || (settings.text || 'Edited stamp');
      record.meta.code = record.meta.code || 'PM-' + id.toUpperCase().slice(-6);
      record.meta.buildCode = PM.stamp.buildCode ? PM.stamp.buildCode(settings) : '';
      PM.db.putStamp(record).then(function () {
        stamp = record; saved = clone(settings);
        if (!copy) PM.game.award('tryPart', { type: 'border', id: settings.border });
        sound('seal');
        PM.ui.toast(copy ? 'Saved as a new copy.' : 'Changes saved.', { type: 'good' });
        loadStrip();
      }).catch(function () { sound('error'); toast('Could not save changes.', 'warn'); });
    });
  }
  function download() {
    if (!source) { sound('error'); toast('Load a photo first.', 'warn'); return; }
    var out = document.createElement('canvas');
    PM.stamp.render(out, source, { settings: settings, width: 1080, height: 1080 });
    out.toBlob(function (blob) {
      if (!blob) { sound('error'); toast('Download failed.', 'warn'); return; }
      try {
        var url = URL.createObjectURL(blob), a = h('a', { href: url, download: 'postmark-edited.png' });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        PM.game.award('downloadFirst'); sound('pop');
      } catch (e) { sound('error'); toast('Download failed.', 'warn'); }
    }, 'image/png');
  }
  function loadFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        source = canvasFrom(img); stamp = null;
        settings = defaults(); saved = clone(settings); resetHistory(); renderAll();
        sound('pop'); PM.ui.toast('Photo loaded into the light table.', { type: 'good' });
      };
      img.onerror = function () { sound('error'); toast('Could not load that image.', 'warn'); };
      img.src = String(e.target.result || '');
    };
    reader.readAsDataURL(file);
  }
  function zoomBy(delta) {
    zoom = Math.max(0.5, Math.min(4, Math.round((zoom + delta) * 10) / 10));
    draw();
  }
  function showCompare(on) {
    if (!rootEl) return;
    original = rootEl.querySelector('#editor-original');
    if (!original) return;
    if (!on) { original.hidden = true; return; }
    if (saved && source) PM.stamp.render(original, source, { settings: saved, width: 720, height: 720 });
    original.hidden = false;
    sound('flip');
  }

  PM.router.register('editor', {
    mount: function (root, params) {
      mounted = true; rootEl = root; stamp = null; source = null; drag = null;
      zoom = 1; panX = 0; panY = 0; activeTab = 'border'; list = [];
      settings = defaults(); saved = clone(settings); resetHistory();
      root.innerHTML =
        '<section class="page editor-page">' +
          '<header class="editor-head">' +
            '<div><span class="bracket-label">&lt;STAMP_WORKBENCH&gt;_</span><h1 data-main-heading>EDITOR</h1></div>' +
            '<p class="hand">↳ every press detail, one light table</p>' +
          '</header>' +
          '<div class="editor-workbench">' +
            '<aside class="editor-strip panel" id="editor-strip" aria-label="Saved stamps"></aside>' +
            '<div class="editor-stage panel">' +
              '<div class="editor-toolbar">' +
                '<button type="button" class="btn btn-icon" id="editor-undo" aria-label="Undo">↶</button>' +
                '<button type="button" class="btn btn-icon" id="editor-redo" aria-label="Redo">↷</button>' +
                '<button type="button" class="btn" id="editor-zoom-out" aria-label="Zoom out">−</button>' +
                '<span class="mono editor-zoom-value" id="editor-zoom-value">100%</span>' +
                '<button type="button" class="btn" id="editor-zoom-in" aria-label="Zoom in">+</button>' +
                '<button type="button" class="btn" id="editor-compare" aria-label="Hold to compare with original">Compare</button>' +
              '</div>' +
              '<div class="editor-lighttable" id="editor-lighttable">' +
                '<div class="editor-canvas-wrap" id="editor-canvas-wrap">' +
                  '<canvas id="editor-preview" class="editor-preview" width="720" height="720" aria-label="Live stamp preview"></canvas>' +
                  '<canvas id="editor-original" class="editor-preview editor-original" width="720" height="720" hidden></canvas>' +
                '</div>' +
              '</div>' +
              '<div class="editor-savebar" role="group" aria-label="Save and export">' +
                '<button type="button" class="btn btn-primary editor-action" id="editor-save" aria-label="Save changes">' +
                  '<span class="editor-action-icon" aria-hidden="true">▣</span>' +
                  '<span class="editor-action-long">Save changes</span><span class="editor-action-short">Save</span>' +
                '</button>' +
                '<button type="button" class="btn editor-action" id="editor-copy" aria-label="Save as copy">' +
                  '<span class="editor-action-icon" aria-hidden="true">⧉</span>' +
                  '<span class="editor-action-long">Save as copy</span><span class="editor-action-short">Copy</span>' +
                '</button>' +
                '<button type="button" class="btn editor-action" id="editor-revert" aria-label="Revert">' +
                  '<span class="editor-action-icon" aria-hidden="true">↶</span>' +
                  '<span class="editor-action-long">Revert</span><span class="editor-action-short">Revert</span>' +
                '</button>' +
                '<button type="button" class="btn editor-action" id="editor-download" aria-label="Download PNG">' +
                  '<span class="editor-action-icon" aria-hidden="true">⇩</span>' +
                  '<span class="editor-action-long">PNG</span><span class="editor-action-short">PNG</span>' +
                '</button>' +
              '</div>' +
              '<p class="editor-stage-note mono">wheel to zoom · drag to pan</p>' +
            '</div>' +
            '<section class="editor-panel panel">' +
              '<div class="editor-tabs-wrap">' +
                '<button type="button" class="editor-tab-arrow" id="editor-tabs-prev" aria-label="Scroll settings tabs left">‹</button>' +
                '<div class="editor-tabs" id="editor-tabs" role="tablist" aria-label="Stamp settings"></div>' +
                '<button type="button" class="editor-tab-arrow" id="editor-tabs-next" aria-label="Scroll settings tabs right">›</button>' +
              '</div>' +
              '<div class="editor-options" id="editor-options"></div>' +
              '<div id="editor-reward"></div>' +
            '</section>' +
          '</div>' +
          '<input id="editor-file" class="screen-reader-only" type="file" accept="image/*">' +
        '</section>';

      preview = root.querySelector('#editor-preview');
      original = root.querySelector('#editor-original');
      stage = root.querySelector('#editor-lighttable');
      wrap = root.querySelector('#editor-canvas-wrap');
      fileInput = root.querySelector('#editor-file');

      var tabsHost = root.querySelector('#editor-tabs');
      root.querySelector('#editor-tabs-prev').addEventListener('click', function () { scrollTabs(-1); });
      root.querySelector('#editor-tabs-next').addEventListener('click', function () { scrollTabs(1); });
      tabsHost.addEventListener('scroll', updateTabArrows);
      preview.addEventListener('click', function () { if (!source) fileInput.click(); });

      root.querySelector('#editor-undo').addEventListener('click', undo);
      root.querySelector('#editor-redo').addEventListener('click', redo);
      root.querySelector('#editor-zoom-in').addEventListener('click', function () { zoomBy(.1); });
      root.querySelector('#editor-zoom-out').addEventListener('click', function () { zoomBy(-.1); });
      root.querySelector('#editor-save').addEventListener('click', function () { save(false); });
      root.querySelector('#editor-copy').addEventListener('click', function () { save(true); });
      root.querySelector('#editor-revert').addEventListener('click', function () {
        if (!saved) return;
        settings = clone(saved); pushHistory(); renderAll(); sound('flip'); PM.ui.toast('Reverted to last saved version.', { type: 'good' });
      });
      root.querySelector('#editor-download').addEventListener('click', download);
      fileInput.addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) loadFile(f);
        e.target.value = '';
      });
      var compareBtn = root.querySelector('#editor-compare');
      ['pointerdown', 'touchstart'].forEach(function (evt) {
        compareBtn.addEventListener(evt, function () { showCompare(true); });
      });
      ['pointerup', 'pointercancel', 'pointerleave', 'touchend'].forEach(function (evt) {
        compareBtn.addEventListener(evt, function () { showCompare(false); });
      });
      stage.addEventListener('wheel', function (e) {
        e.preventDefault(); zoomBy(e.deltaY < 0 ? .1 : -.1);
      }, { passive: false });
      stage.addEventListener('pointerdown', function (e) {
        if (!source || (e.target.closest && e.target.closest('button, input'))) return;
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: panX, py: panY };
        stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
      });
      stage.addEventListener('pointermove', function (e) {
        if (!drag || drag.id !== e.pointerId) return;
        panX = drag.px + e.clientX - drag.x;
        panY = drag.py + e.clientY - drag.y;
        draw();
      });
      ['pointerup', 'pointercancel'].forEach(function (evt) {
        stage.addEventListener(evt, function () { drag = null; });
      });

      renderAll();
      var id = params && params.id;
      if (PM.handoff && PM.handoff.canvas) {
        source = PM.handoff.canvas;
        settings = clone(PM.handoff.settings || defaults());
        saved = clone(settings); resetHistory(); PM.handoff = null;
        renderAll();
        loadStrip();
      } else if (id) {
        PM.db.getStamp(id).then(function (s) {
          if (mounted && s) openStamp(s); else if (mounted) { toast('That stamp was not found.', 'warn'); loadStrip(); }
        }).catch(function () { if (mounted) loadStrip(); });
      } else loadStrip();
    },
    unmount: function () {
      mounted = false; rootEl = null; preview = null; original = null; stage = null; wrap = null;
      stamp = null; source = null; drag = null; revokeUrls();
    }
  });
})();
