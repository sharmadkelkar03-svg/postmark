(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var active = null;

  var EMOJI = {
    Travel: ['🚆', '🚇', '🚌', '🚗', '🚕', '✈️', '🛫', '🛬', '🚢', '⛴️', '🚲', '🛵', '🗺️', '🧭', '🏕️', '🏨', '🗼', '🗽', '🌉', '🏖️', '🎒', '🧳', '🛂', '🛃', '📍'],
    Food: ['☕', '🍵', '🍜', '🍛', '🍲', '🍔', '🍕', '🍞', '🧀', '🍎', '🍌', '🍇', '🍓', '🍪', '🍰', '🍦', '🌶️', '🧂', '🍯', '🥤', '🍺', '🍷', '🍱', '🍙', '🍢'],
    Faces: ['😀', '😃', '😄', '😁', '😆', '😅', '😊', '😇', '🥰', '😍', '🤩', '😘', '😎', '🤓', '🧐', '😕', '🙄', '😴', '🤗', '😭', '😂', '😉', '🤔', '😌', '😤'],
    Nature: ['🌞', '🌝', '🌈', '☁️', '⛅', '🌧️', '⛈️', '❄️', '🌊', '🌲', '🌳', '🌴', '🍃', '🍁', '🌸', '🌻', '🌷', '🪴', '🐦', '🐠', '🐝', '🦋', '🏔️', '🌙', '⭐'],
    Objects: ['📷', '📔', '✒️', '✏️', '📌', '📎', '🧵', '🪡', '📫', '✉️', '📮', '🕰️', '⏳', '🔑', '🔔', '🪑', '🛏️', '🪞', '🧦', '🎩', '🕶️', '🎫', '💌', '🧧', '🎞️'],
    Symbols: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '✨', '⭐', '🌟', '💫', '⚡', '🔥', '💧', '✅', '✔️', '❌', '⚠️', '❓', '‼️', '🎯', '🚩', '♻️', '🔒', '🔓']
  };

  function svg(inner) {
    return '<svg viewBox="0 0 24 24" shape-rendering="crispEdges" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var BUILTINS = [
    { id: 'pin', name: 'Pin', svg: svg('<path d="M10 2h4v2h2v3h1v4h-2v3h-2v3h-2v3h-2v-3H7v-3H5v-3H4V7h1V4h2V2z" fill="var(--accent)"/><rect x="9" y="6" width="6" height="6" fill="var(--stamp-paper)"/>') },
    { id: 'plane', name: 'Plane', svg: svg('<path d="M2 11h7V8h3v3h4V6h2v5h4v2h-4v5h-2v-5h-4v3h-3v-3H2z" fill="currentColor"/><rect x="11" y="10" width="2" height="2" fill="var(--accent2)"/>') },
    { id: 'camera', name: 'Camera', svg: svg('<path d="M3 7h4l2-2h6l2 2h4v12H3z" fill="currentColor"/><rect x="6" y="10" width="12" height="7" fill="var(--stamp-paper)"/><rect x="10" y="11" width="4" height="5" fill="var(--accent)"/>') },
    { id: 'sun', name: 'Sun', svg: svg('<rect x="9" y="9" width="6" height="6" fill="var(--accent)"/><path d="M11 1h2v5h-2zM11 18h2v5h-2zM1 11h5v2H1zM18 11h5v2h-5zM4 4h2l3 3-2 2L4 4zM18 4l2 2-3 3-2-2 3-3zM4 18l3-3 2 2-3 3-2-2zM18 18l-2-2 3-3 2 2-3 3z" fill="var(--accent2)"/>') },
    { id: 'cloud', name: 'Cloud', svg: svg('<path d="M6 18h12v-2h3V9h-3V6h-4V4h-5v2H7v3H4v5h2z" fill="currentColor"/><rect x="8" y="11" width="8" height="4" fill="var(--accent3)"/>') },
    { id: 'chai', name: 'Chai cup', svg: svg('<path d="M5 9h12v8H5zM17 11h2v4h-2zM4 18h14v2H4z" fill="var(--accent)"/><path d="M8 6h2v2H8zM12 4h2v4h-2z" fill="currentColor"/><rect x="7" y="11" width="8" height="4" fill="var(--stamp-paper)"/>') },
    { id: 'train', name: 'Local train', svg: svg('<path d="M6 3h12v14H6z" fill="currentColor"/><rect x="8" y="5" width="3" height="4" fill="var(--stamp-paper)"/><rect x="13" y="5" width="3" height="4" fill="var(--stamp-paper)"/><rect x="8" y="11" width="8" height="3" fill="var(--accent3)"/><path d="M7 17h2v2H7zM15 17h2v2h-2z" fill="var(--accent)"/>') },
    { id: 'anchor', name: 'Anchor', svg: svg('<path d="M11 2h2v15h-2zM6 7h12v2H6zM4 12h3v6h10v-6h3v9H4z" fill="currentColor"/><rect x="9" y="2" width="6" height="2" fill="var(--accent3)"/>') },
    { id: 'heart', name: 'Heart', svg: svg('<path d="M6 3h4v2h4V3h4v2h2v5h-2v3h-2v3h-2v2h-4v-2H8v-3H6v-3H4V5h2z" fill="var(--accent)"/><rect x="9" y="6" width="3" height="3" fill="var(--stamp-paper)"/>') },
    { id: 'star', name: 'Star', svg: svg('<path d="M11 2h2v6h5v2h-5v2h4v2h-4v6h-2v-6H7v-2h4v-2H6v-2h5z" fill="var(--accent2)"/>') },
    { id: 'ticket', name: 'Ticket', svg: svg('<path d="M3 7h18v3h-2v4h2v3H3v-3h2v-4H3z" fill="var(--accent)"/><path d="M11 8h2v1h-2zM11 11h2v1h-2zM11 14h2v1h-2z" fill="var(--stamp-paper)"/>') },
    { id: 'compass', name: 'Compass', svg: svg('<path d="M8 2h8v2h3v3h2v8h-2v3h-3v2H8v-2H5v-3H3V7h2V4h3z" fill="currentColor"/><path d="M12 5l3 7-3 7-3-7z" fill="var(--stamp-paper)"/><path d="M12 5l3 7h-3z" fill="var(--accent)"/>') },
    { id: 'suitcase', name: 'Suitcase', svg: svg('<path d="M9 2h6v3h3v15H6V5h3z" fill="currentColor"/><rect x="8" y="8" width="8" height="8" fill="var(--stamp-paper)"/><rect x="11" y="8" width="2" height="8" fill="var(--accent)"/>') },
    { id: 'palm', name: 'Palm', svg: svg('<path d="M11 10h2v12h-2z" fill="var(--accent)"/><path d="M3 5h8v2H5zM13 4h8v2h-7zM4 8h7v2H6zM14 7h6v2h-5zM8 2h3v4H8z" fill="var(--accent2)"/>') },
    { id: 'mountain', name: 'Mountain', svg: svg('<path d="M2 19h20L14 5l-6 10-3-4z" fill="currentColor"/><path d="M14 5l3 6h-3l-2-3z" fill="var(--stamp-paper)"/><path d="M2 19h20v2H2z" fill="var(--accent3)"/>') },
    { id: 'wave', name: 'Wave', svg: svg('<path d="M2 9h5v2h4v-2h5v2h6v3h-6v-2h-5v2H7v-2H2zM4 15h6v2h6v-2h4v3H4z" fill="var(--accent3)"/>') },
    { id: 'bike', name: 'Bike', svg: svg('<path d="M5 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" fill="currentColor"/><path d="M5 18l5-8h5l4 8h-3l-3-5h-3l-3 5z" fill="var(--accent)"/><path d="M9 8h6v2H9z" fill="var(--accent2)"/>') },
    { id: 'lantern', name: 'Lantern', svg: svg('<path d="M10 2h4v2h3v16H7V4h3z" fill="currentColor"/><rect x="9" y="7" width="6" height="9" fill="var(--accent2)"/><path d="M8 4h8v2H8zM7 20h10v2H7z" fill="var(--accent)"/>') },
    { id: 'kite', name: 'Kite', svg: svg('<path d="M12 2l8 8-8 8-8-8z" fill="var(--accent)"/><path d="M12 2l8 8h-8z" fill="var(--accent2)"/><path d="M12 18v2l3 2-3 2" fill="none" stroke="currentColor" stroke-width="2"/>') },
    { id: 'fish', name: 'Fish', svg: svg('<path d="M4 10h12l4-4v12l-4-4H4z" fill="var(--accent3)"/><rect x="7" y="11" width="2" height="2" fill="var(--stamp-ink)"/><path d="M9 14h5v2H9z" fill="var(--stamp-paper)"/>') },
    { id: 'coffee', name: 'Coffee', svg: svg('<path d="M4 9h13v8H4zM17 11h3v4h-3zM3 18h15v2H3z" fill="currentColor"/><rect x="7" y="3" width="2" height="4" fill="var(--accent)"/><rect x="12" y="3" width="2" height="4" fill="var(--accent)"/><rect x="6" y="11" width="9" height="4" fill="var(--accent2)"/>') },
    { id: 'sparkle', name: 'Sparkle', svg: svg('<path d="M11 1h2v8h8v2h-8v8h-2v-8H1v-2h10z" fill="var(--accent2)"/><rect x="10" y="10" width="4" height="4" fill="var(--stamp-paper)"/>') },
    { id: 'wave-hand', name: 'Hand wave', svg: svg('<path d="M8 2h3v8h1V4h3v6h1V5h3v7h2v5h-3v4H9v-4H6v-5h2z" fill="var(--accent)"/><path d="M9 16h7v2H9z" fill="var(--stamp-paper)"/>') },
    { id: 'thumbs-up', name: 'Thumbs up', svg: svg('<path d="M8 9h4V3h3v6h5v11H6v-9h2z" fill="currentColor"/><rect x="2" y="10" width="4" height="10" fill="var(--accent)"/><rect x="13" y="4" width="2" height="5" fill="var(--accent2)"/>') }
  ];

  var urlCache = {};
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function builtin(src) {
    for (var i = 0; i < BUILTINS.length; i++) if (BUILTINS[i].id === src) return BUILTINS[i];
    return null;
  }
  function parse(src) {
    var s = String(src || '');
    if (s.indexOf('builtin:') === 0) return { kind: 'builtin', value: s.slice(8) };
    if (s.indexOf('asset:') === 0) return { kind: 'asset', value: s.slice(6) };
    if (s.indexOf('upload:') === 0) return { kind: 'upload', value: s.slice(7) };
    return { kind: 'asset', value: s };
  }
  function resolve(src) {
    var p = parse(src);
    if (p.kind === 'asset') return Promise.resolve(p.value);
    if (p.kind === 'upload') {
      if (urlCache[src]) return Promise.resolve(urlCache[src]);
      return PM.db.getSticker(p.value).then(function (rec) {
        if (!rec || !rec.blob) return '';
        try {
          urlCache[src] = URL.createObjectURL(rec.blob);
          return urlCache[src];
        } catch (e) { return ''; }
      }).catch(function () { return ''; });
    }
    return Promise.resolve('');
  }

  function insertAtCaret(el, text) {
    if (!el) return false;
    var value = String(el.value || ''), start = typeof el.selectionStart === 'number' ? el.selectionStart : value.length;
    var end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start;
    if (el.setRangeText) {
      el.setRangeText(text, start, end, 'end');
    } else {
      el.value = value.slice(0, start) + text + value.slice(end);
      start = start + text.length;
    }
    if (!el.setRangeText) {
      try { el.setSelectionRange(start, start); } catch (e) { /* field may be hidden */ }
    }
    if (el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
    return true;
  }

  function popover(opts) {
    opts = opts || {};
    if (active) active.close();
    var el = h('div', { class: 'pm-popover ' + (opts.cls || ''), role: 'dialog', 'aria-label': opts.title || 'Panel' });
    var head = h('div', { class: 'pm-popover-head' },
      h('span', { class: 'eyebrow', text: opts.title || 'PANEL' }),
      h('button', {
        type: 'button', class: 'btn btn-icon pm-popover-close', 'data-sound': 'pop',
        'aria-label': 'Close panel', text: '×', onclick: function () { close(); }
      })
    );
    var body = h('div', { class: 'pm-popover-body' });
    el.appendChild(head); el.appendChild(body);
    document.body.appendChild(el);
    var closed = false, anchor = opts.anchor || null;

    function place() {
      var pad = 8, r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
      var w = el.offsetWidth || 340, ht = el.offsetHeight || 360;
      var left = r ? clamp(r.left, pad, Math.max(pad, window.innerWidth - w - pad)) : clamp(window.innerWidth - w - 16, pad, window.innerWidth - w - pad);
      var top;
      if (r && r.bottom + ht + pad <= window.innerHeight) top = r.bottom + pad;
      else if (r && r.top - ht - pad >= pad) top = r.top - ht - pad;
      else top = clamp(window.innerHeight - ht - pad, pad, Math.max(pad, window.innerHeight - ht - pad));
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
    }
    function onDoc(e) {
      if (closed) return;
      if (el.contains(e.target)) return;
      if (anchor && anchor.contains && anchor.contains(e.target)) return;
      close();
    }
    function onKey(e) {
      if (closed) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var nodes = el.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])');
      var list = [];
      nodes.forEach(function (n) { if (!n.disabled && n.offsetParent !== null) list.push(n); });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('pointerdown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', place);
      if (el.parentNode) el.parentNode.removeChild(el);
      if (active === api) active = null;
      var back = null;
      if (typeof opts.onClose === 'function') back = opts.onClose();
      else if (opts.onClose && opts.onClose.focus) back = opts.onClose;
      var focusTo = (back && back.focus) ? back : anchor;
      if (focusTo && focusTo.focus) { try { focusTo.focus({ preventScroll: true }); } catch (e) { focusTo.focus(); } }
    }
    var api = { element: el, body: body, close: close, isOpen: function () { return !closed; } };
    active = api;
    place();
    requestAnimationFrame(place);
    window.setTimeout(function () { if (!closed) document.addEventListener('pointerdown', onDoc); }, 0);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', place);
    return api;
  }

  function emoji(opts) {
    opts = opts || {};
    var panel = popover({
      anchor: opts.anchor, title: 'EMOJI', cls: 'emoji-panel', onClose: opts.returnFocus
    });
    var tabs = h('div', { class: 'emoji-tabs', role: 'tablist', 'aria-label': 'Emoji categories' });
    var grid = h('div', { class: 'emoji-grid', role: 'group', 'aria-label': 'Emoji choices' });
    panel.body.appendChild(tabs);
    panel.body.appendChild(grid);
    function show(category) {
      tabs.querySelectorAll('.emoji-tab').forEach(function (b) {
        var on = b.getAttribute('data-cat') === category;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
      });
      grid.innerHTML = '';
      EMOJI[category].forEach(function (glyph) {
        grid.appendChild(h('button', {
          type: 'button', class: 'emoji-btn', text: glyph,
          'aria-label': 'Insert ' + category.slice(0, -1).toLowerCase() + ' emoji ' + glyph,
          onclick: function () {
            if (PM.sound) PM.sound.play('pop');
            if (typeof opts.onPick === 'function') opts.onPick(glyph);
          }
        }));
      });
    }
    Object.keys(EMOJI).forEach(function (category) {
      tabs.appendChild(h('button', {
        type: 'button', role: 'tab', class: 'emoji-tab', 'data-cat': category,
        'aria-selected': 'false', text: category.toUpperCase(),
        onclick: function () { show(category); }
      }));
    });
    show(Object.keys(EMOJI)[0]);
    return panel;
  }

  function stickerButton(src, name, onPick) {
    return h('button', {
      type: 'button', class: 'sticker-choice', 'aria-label': 'Place ' + name + ' sticker',
      onclick: function () {
        if (PM.sound) PM.sound.play('pop');
        if (typeof onPick === 'function') onPick(src);
      }
    }, PM.stickers.node(src, 'sticker-swatch'), h('span', { class: 'sticker-choice-name', text: name }));
  }

  function stickers(opts) {
    opts = opts || {};
    var panel = popover({ anchor: opts.anchor, title: 'STICKERS', cls: 'sticker-panel', onClose: opts.returnFocus });
    var grid = h('div', { class: 'sticker-grid', role: 'group', 'aria-label': 'Sticker choices' });
    var file = h('input', {
      type: 'file', class: 'screen-reader-only', accept: 'image/png,image/svg+xml,image/*',
      'aria-label': 'Upload a sticker image'
    });
    var upload = h('button', {
      type: 'button', class: 'btn sticker-upload', text: 'Upload sticker',
      onclick: function () { file.click(); }
    });
    panel.body.appendChild(grid);
    panel.body.appendChild(h('div', { class: 'sticker-panel-foot' }, upload, file));

    function renderGrid() {
      grid.innerHTML = '';
      var groups = {};
      function label(text, key) {
        if (groups[key]) return;
        groups[key] = 1;
        grid.appendChild(h('span', { class: 'eyebrow sticker-group-label', text: text }));
      }
      PM.stickers.list().then(function (items) {
        if (!panel.isOpen()) return;
        items.forEach(function (item) {
          var src = String(item.src || '');
          if (src.indexOf('builtin:') === 0) label('BUILT IN / 24', 'builtin');
          else if (src.indexOf('asset:') === 0) label('YOUR ART', 'asset');
          else if (src.indexOf('upload:') === 0) label('UPLOADED', 'upload');
          grid.appendChild(stickerButton(src, item.name, opts.onPick));
        });
      }).catch(function () {
        if (panel.isOpen()) grid.appendChild(h('p', { class: 'sticker-empty', text: 'Stickers could not be listed.' }));
      });
    }
    file.addEventListener('change', function () {
      var f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      PM.stickers.upload(f).then(function () {
        renderGrid();
        PM.ui.toast('Sticker saved to your collection.', { type: 'good' });
      }).catch(function () {
        PM.ui.toast('Could not save that sticker.', { type: 'warn' });
      });
    });
    renderGrid();
    return panel;
  }

  function nameOf(src) {
    var p = parse(src);
    if (p.kind === 'builtin') {
      var b = builtin(p.value);
      return b ? b.name : 'Sticker';
    }
    if (p.kind === 'asset') return p.value.split('/').pop().replace(/\.[a-z]+$/i, '');
    return 'Uploaded sticker';
  }

  function fileToBlob(canvas, type) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) { canvas.toBlob(function (blob) { resolve(blob || null); }, type || 'image/png', .92); return; }
      try {
        var data = canvas.toDataURL(type || 'image/png', .92);
        var parts = data.split(','), mime = parts[0].match(/:(.*?);/)[1], bin = atob(parts[1] || ''), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: mime }));
      } catch (e) { resolve(null); }
    });
  }
  function prepareSticker(file) {
    var MAX = 4 * 1024 * 1024, LIMIT = 1200;
    if (file.size > MAX) return Promise.reject(new Error('Stickers must be 4 MB or smaller.'));
    if (String(file.type || '').indexOf('svg') >= 0) return Promise.resolve(file);
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth || img.width || 0, ht = img.naturalHeight || img.height || 0;
        if (!w || !ht) { resolve(file); return; }
        var ratio = Math.min(1, LIMIT / Math.max(w, ht));
        if (ratio === 1) { resolve(file); return; }
        var nw = Math.max(1, Math.round(w * ratio)), nh = Math.max(1, Math.round(ht * ratio));
        var c = document.createElement('canvas'); c.width = nw; c.height = nh;
        var ctx = c.getContext('2d'); if (!ctx) { resolve(file); return; }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, nw, nh);
        fileToBlob(c, String(file.type || 'image/png') === 'image/jpeg' ? 'image/jpeg' : 'image/png').then(function (blob) {
          resolve(blob || file);
        });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
      img.src = url;
    });
  }

  PM.stickers = {
    builtins: BUILTINS,
    list: function () {
      var items = BUILTINS.map(function (b) { return { src: 'builtin:' + b.id, name: b.name }; });
      (PM.config.stickerFiles || []).forEach(function (path) {
        items.push({ src: 'asset:' + path, name: nameOf('asset:' + path) });
      });
      return PM.db.allStickers().then(function (uploads) {
        (uploads || []).forEach(function (rec) {
          if (rec && rec.id) items.push({ src: 'upload:' + rec.id, name: rec.name || 'Uploaded sticker' });
        });
        return items;
      }).catch(function () { return items; });
    },
    node: function (src, cls) {
      var p = parse(src);
      if (p.kind === 'builtin') {
        var b = builtin(p.value);
        return h('span', { class: 'pm-sticker-art ' + (cls || ''), html: b ? b.svg : '' });
      }
      var img = h('img', { class: 'pm-sticker-art ' + (cls || ''), alt: '', draggable: 'false' });
      var cached = urlCache[src];
      if (cached) img.src = cached;
      else resolve(src).then(function (url) { if (url) img.src = url; });
      img.onerror = function () { img.classList.add('is-broken'); };
      return img;
    },
    upload: function (file) {
      if (!file) return Promise.resolve(null);
      return prepareSticker(file).then(function (blob) {
        var rec = {
          id: 'stk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7),
          name: String(file.name || 'Sticker').replace(/\.[a-z]+$/i, '').slice(0, 40),
          type: String(blob.type || file.type || 'image/png'),
          blob: blob,
          createdAt: Date.now()
        };
        return PM.db.putSticker(rec).then(function () { return rec; });
      });
    },
    nameOf: nameOf,
    insertAtCaret: insertAtCaret
  };

  PM.panels = {
    emoji: emoji,
    stickers: stickers,
    emojiCategories: function () { return EMOJI; },
    insertAtCaret: insertAtCaret,
    closeAll: function () { if (active) active.close(); }
  };
})();
