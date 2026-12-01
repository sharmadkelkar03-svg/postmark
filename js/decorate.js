/* PM Decorate — page decoration tray, transforms and item renderer. */
(function () {
  'use strict';
  var DEFAULTS = { type: 'sticker', ref: '', x: 50, y: 50, scale: 1, rot: 0, z: 1, opacity: 1, flip: 1 };
  var SHEET_CACHE = Object.create(null);
  var stampCache = {};
  var stampsLoaded = null;
  var current = null;
  var live = [];

  function clamp(value, min, max) { return Math.min(max, Math.max(min, Number(value) || 0)); }
  function uid(prefix) {
    return (prefix || 'item') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }
  function baseName(name) { return String(name || '').toLowerCase().replace(/^stamp[_-]?/, '').replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-'); }
  function escapeText(text) { return String(text || '').replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function svgUrl(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }

  function itemType(item) {
    var type = String(item && (item.kind || item.type) || '').toLowerCase();
    var ref = String(item && item.ref || item.src || '').toLowerCase();
    if (item && item.stampId) return 'stamp';
    if (type === 'stamp') return 'stamp';
    if (type === 'sticker') return 'sticker';
    if (type === 'shape' || type === 'tape' || type === 'emoji' || type === 'label') return type;
    if (ref.indexOf('stamp:') === 0 || /^s\d+\.png$/.test(ref)) return 'stamp';
    if (/^pm-/.test(ref) || /^(washi|torn|polaroid|clip|pin|splat|arrow|circle|heart|star|sparkle)/.test(ref)) return 'shape';
    return 'sticker';
  }

  function normalize(item) {
    var out = {};
    Object.keys(DEFAULTS).forEach(function (key) { out[key] = DEFAULTS[key]; });
    if (!item || typeof item !== 'object') return out;
    out.id = String(item.id || uid('item'));
    out.type = itemType(item);
    out.kind = String(item.kind || item.type || out.type);
    out.page = item.page || null;
    out.ref = String(item.ref || item.src || '');
    if (item.src) out.src = String(item.src);
    if (item.stampId) out.stampId = String(item.stampId);
    if (item.dataURL && typeof item.dataURL === 'string') out.dataURL = item.dataURL;
    if (item.thumb && typeof item.thumb === 'string') out.thumb = item.thumb;
    if (item.pageId) out.pageId = item.pageId;
    if (item.name) out.name = String(item.name);
    if (item.side) out.side = String(item.side);
    ['x', 'y', 'scale', 'rot', 'z', 'opacity', 'flip'].forEach(function (key) {
      if (item[key] !== undefined && item[key] !== null && item[key] !== '') out[key] = Number(item[key]);
    });
    out.x = clamp(out.x, 0, 100);
    out.y = clamp(out.y, 0, 100);
    out.scale = clamp(out.scale, .25, 6);
    out.rot = clamp(out.rot, -180, 180);
    out.z = Math.round(clamp(out.z, 0, 999));
    out.opacity = clamp(out.opacity, .15, 1);
    out.flip = out.flip < 0 ? -1 : 1;
    if (item.postmarked) out.postmarked = true;
    return out;
  }

  function items(page) {
    if (!page) return [];
    if (!Array.isArray(page.items)) page.items = [];
    page.items = page.items.map(normalize);
    return page.items;
  }
  function snapshot(page) { return JSON.parse(JSON.stringify(items(page))); }
  function restore(page, snap) { page.items = snap.map(normalize); }
  function saveHook(state) {
    var own = state && state.saveHook;
    if (typeof own === 'function') own();
    else if (typeof PM.decor.saveHook === 'function') PM.decor.saveHook();
    else if (PM.ui && PM.ui.save) PM.ui.save();
  }

  function albumRecord(id) {
    var all = (PM.journal && PM.journal.stamps) ? PM.journal.stamps() : {};
    return (id && all[id]) || stampCache[id] || null;
  }
  function stampName(def, i) {
    return String((def && def.meta && def.meta.title) || (def && def.title) || (def && def.label) || (def && def.name) || ('Stamp ' + (i + 1)));
  }
  function loadStamps() {
    if (stampsLoaded) return stampsLoaded;
    // PM.journal.getAlbumStamps() is the one album reader for this route. It
    // returns plain {id, dataURL} entries with transparent perforated edges.
    var reader = (PM.journal && PM.journal.getAlbumStamps)
      ? PM.journal.getAlbumStamps
      : function () { return Promise.resolve([]); };
    stampsLoaded = Promise.resolve().then(function () { return reader(); }).then(function (list) {
      stampCache = {};
      (list || []).forEach(function (s) { if (s && s.id) stampCache[s.id] = s; });
      return list || [];
    }).catch(function () { return []; });
    return stampsLoaded;
  }

  function stampList() {
    return loadStamps().then(function (list) {
      return list.filter(Boolean).map(function (entry, i) {
        var def = albumRecord(entry.id);
        return {
          ref: 'stamp:' + entry.id,
          name: stampName(def, i),
          type: 'stamp', stampId: entry.id, dataURL: entry.dataURL,
          def: def
        };
      });
    });
  }

  function sheetFor(colour) {
    if (SHEET_CACHE[colour]) return SHEET_CACHE[colour];
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">' +
      '<defs><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed="7"/>' +
      '<feDisplacementMap in="SourceGraphic" scale="3"/></filter></defs>' +
      '<rect width="128" height="128" fill="' + colour + '"/>' +
      '<g opacity=".24" filter="url(#n)" fill="#fff"><rect y="8" width="128" height="2"/><rect y="22" width="128" height="1"/>' +
      '<rect y="44" width="128" height="2"/><rect y="76" width="128" height="1"/><rect y="108" width="128" height="2"/></g></svg>';
    return (SHEET_CACHE[colour] = svgUrl(svg));
  }

  var SHAPES = {
    'tape-lemon': { name: 'Lemon washi', svg: '<path d="M2 14 Q10 3 18 14 T34 14 T50 14 T66 14 T82 14 T98 14 T114 14 L114 36 Q104 45 96 36 T80 36 T64 36 T48 36 T32 36 T16 36 T2 36Z" fill="#f4d35e" opacity=".92"/>' },
    'tape-rose': { name: 'Rose washi', svg: '<path d="M2 14 Q10 3 18 14 T34 14 T50 14 T66 14 T82 14 T98 14 T114 14 L114 36 Q104 45 96 36 T80 36 T64 36 T48 36 T32 36 T16 36 T2 36Z" fill="#e8879f" opacity=".92"/>' },
    'tape-mint': { name: 'Mint washi', svg: '<path d="M2 14 Q10 3 18 14 T34 14 T50 14 T66 14 T82 14 T98 14 T114 14 L114 36 Q104 45 96 36 T80 36 T64 36 T48 36 T32 36 T16 36 T2 36Z" fill="#9ed8c1" opacity=".92"/>' },
    'tape-sky': { name: 'Sky washi', svg: '<path d="M2 14 Q10 3 18 14 T34 14 T50 14 T66 14 T82 14 T98 14 T114 14 L114 36 Q104 45 96 36 T80 36 T64 36 T48 36 T32 36 T16 36 T2 36Z" fill="#9fc5e8" opacity=".92"/>' },
    'tape-lilac': { name: 'Lilac washi', svg: '<path d="M2 14 Q10 3 18 14 T34 14 T50 14 T66 14 T82 14 T98 14 T114 14 L114 36 Q104 45 96 36 T80 36 T64 36 T48 36 T32 36 T16 36 T2 36Z" fill="#c9b6e4" opacity=".92"/>' },
    'tape-kraft': { name: 'Kraft washi', svg: '<path d="M2 14 Q10 3 18 14 T34 14 T50 14 T66 14 T82 14 T98 14 T114 14 L114 36 Q104 45 96 36 T80 36 T64 36 T48 36 T32 36 T16 36 T2 36Z" fill="#c8a27a" opacity=".92"/>' },
    'torn-paper': { name: 'Torn paper scrap', svg: '<path d="M5 8 L22 5 L33 10 L49 6 L64 11 L80 6 L97 10 L115 7 L112 24 L116 40 L111 55 L115 70 L110 86 L114 103 L96 100 L80 105 L64 100 L47 105 L31 101 L10 104 L14 86 L9 70 L13 54 L8 38 L12 22Z" fill="#f5efe1" stroke="#c8baa1" stroke-width="1"/>' },
    'polaroid': { name: 'Polaroid frame', svg: '<rect x="8" y="5" width="104" height="118" rx="2" fill="#fdfaf3" stroke="#d8cdb8"/><rect x="16" y="13" width="88" height="82" fill="#c9c2b5"/><path d="M16 78 L42 52 L60 68 L78 45 L104 72 L104 95 L16 95Z" fill="#8fa79a"/><circle cx="82" cy="30" r="8" fill="#f2d98a"/>' },
    'paper-clip': { name: 'Paper clip', svg: '<path d="M42 30 V92 Q42 108 58 108 Q74 108 74 92 V38 Q74 28 64 28 Q54 28 54 38 V88" fill="none" stroke="#8c9099" stroke-width="6" stroke-linecap="round"/>' },
    'pin': { name: 'Push pin', svg: '<circle cx="60" cy="34" r="18" fill="#d94f4f"/><circle cx="54" cy="28" r="6" fill="#ff9c8f" opacity=".8"/><path d="M60 50 L68 112" stroke="#555b66" stroke-width="4"/>' },
    'ink-splat': { name: 'Ink splat', svg: '<path d="M58 10 Q66 36 77 20 Q80 42 102 34 Q90 52 110 62 Q86 66 98 88 Q76 78 68 106 Q58 84 42 100 Q48 76 24 78 Q40 60 18 50 Q40 44 34 22 Q52 36 58 10Z" fill="#35415c" opacity=".85"/><circle cx="94" cy="100" r="5" fill="#35415c"/><circle cx="24" cy="104" r="3" fill="#35415c"/>' },
    'arrow-right': { name: 'Arrow', svg: '<path d="M10 48 H82 M58 24 L86 48 L58 72" fill="none" stroke="#34495e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' },
    'circle': { name: 'Circle', svg: '<circle cx="60" cy="60" r="46" fill="none" stroke="#34495e" stroke-width="5" stroke-dasharray="9 6"/>' },
    'heart-shape': { name: 'Heart', svg: '<path d="M60 100 C10 68 20 28 46 30 C56 31 60 40 60 40 C60 40 66 30 78 30 C104 28 110 70 60 100Z" fill="#d94f6d"/>' },
    'torn-label': { name: 'Torn typewriter label', svg: '<path d="M4 34 L12 28 L20 34 L28 28 L36 34 L44 28 L116 32 L112 88 L104 94 L96 88 L88 94 L80 88 L72 94 L64 88 L56 94 L48 88 L40 94 L32 88 L24 94 L8 90Z" fill="#F3E9CF" stroke="#B9AA8E"/><path d="M18 48h84M18 62h68M18 76h76" stroke="#5C5548" stroke-width="3"/>' },
    'tape-vintage': { name: 'Vintage tape', svg: '<path d="M2 16 Q10 5 18 16 T34 16 T50 16 T66 16 T82 16 T98 16 T114 16 L114 42 Q104 51 96 42 T80 42 T64 42 T48 42 T32 42 T16 42 T2 42Z" fill="#D9C49A" opacity=".92"/><path d="M12 29h96" stroke="#9C8760" stroke-width="1" stroke-dasharray="7 5"/>' }
  };

  function shapeList() {
    return Object.keys(SHAPES).map(function (ref) { return { ref: ref, name: SHAPES[ref].name, type: 'shape', svg: SHAPES[ref].svg }; });
  }
  function emojiList() {
    var grouped = (PM.panels && PM.config && PM.config.emojis) || null;
    var values = ['✉️', '📮', '💌', '📬', '✍️', '📖', '⭐', '🌿', '🌸', '☕', '🌙', '❤️', '🐦', '🗝️', '🧭', '🎞️'];
    if (grouped) values = grouped.slice();
    return values.map(function (value, i) { return { ref: 'emoji:' + value, name: 'Emoji ' + (i + 1), value: value, type: 'emoji' }; });
  }
  function stickerList() {
    var promise = PM.stickers && PM.stickers.list ? PM.stickers.list() : Promise.resolve([]);
    return Promise.resolve(promise).then(function (list) {
      return (list || []).map(function (entry) {
        return { ref: entry.src, name: entry.name || PM.stickers.nameOf(entry.src), type: 'sticker', src: entry.src };
      });
    }).catch(function () { return []; });
  }
  function paperList() {
    return [
      { id: 'plain', name: 'Plain', css: '#FBF6E8' },
      { id: 'ruled', name: 'Ruled', css: 'repeating-linear-gradient(#fbf6e8 0 27px,#c7b8a0 27px 28px)' },
      { id: 'dotted', name: 'Dotted', css: 'radial-gradient(#b9aa92 1px,transparent 1px) 0 0/18px 18px,#fbf6e8' },
      { id: 'quadrille', name: 'Quadrille', css: 'linear-gradient(#bcae96 1px,transparent 1px) 0 0/20px 20px,linear-gradient(90deg,#bcae96 1px,transparent 1px) 0 0/20px 20px,#fbf6e8' },
      { id: 'aged', name: 'Aged', css: 'radial-gradient(circle at 25% 20%,#d8b77e 0,transparent 34%),radial-gradient(circle at 78% 76%,#c9a36a 0,transparent 38%),#f5e8c8' }
    ];
  }

  function applyPaper(page, paper) {
    if (!page) return;
    page.bg = paper || '';
    page.paper = paper || 'plain';
    if (current && current.page === page && current.host) {
      var canvas = current.host.querySelector('.decor-canvas');
      if (canvas) { canvas.className = 'decor-canvas' + (paper ? ' paper-' + paper : ''); canvas.style.background = ''; }
      Array.prototype.forEach.call(current.host.querySelectorAll('.paper-swatch'), function (node) {
        node.classList.toggle('active', node.getAttribute('data-paper') === (paper || ''));
      });
      if (typeof current.onPaper === 'function') current.onPaper(paper || 'plain');
    }
    saveHook(current);
  }

  function builtinSvg(ref) {
    var id = String(ref || '').replace(/^builtin:/, '');
    var builtins = (PM.stickers && PM.stickers.builtins) || [];
    for (var i = 0; i < builtins.length; i++) if (builtins[i].id === id) return builtins[i].svg;
    return '';
  }
  function concreteSvg(svg) {
    return String(svg || '').replace(/var\(--accent2\)/g, '#C6FF3D')
      .replace(/var\(--accent3\)/g, '#5CE1E6')
      .replace(/var\(--accent\)/g, '#FF5B1F')
      .replace(/var\(--stamp-paper\)/g, '#FBF9F3')
      .replace(/var\(--stamp-ink\)/g, '#0E0F12');
  }

  function gradientPaper(ctx, kind, w, h) {
    if (kind === 'lined') {
      ctx.fillStyle = '#fbf6e8'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#c7b8a0'; ctx.lineWidth = 1;
      for (var y = 27; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y + .5); ctx.lineTo(w, y + .5); ctx.stroke(); }
    } else if (kind === 'grid' || kind === 'blueprint') {
      ctx.fillStyle = kind === 'blueprint' ? '#204b71' : '#fbf6e8'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = kind === 'blueprint' ? 'rgba(160,205,240,.55)' : '#bcae96'; ctx.lineWidth = 1;
      for (var gx = 0; gx <= w; gx += 20) { ctx.beginPath(); ctx.moveTo(gx + .5, 0); ctx.lineTo(gx + .5, h); ctx.stroke(); }
      for (var gy = 0; gy <= h; gy += 20) { ctx.beginPath(); ctx.moveTo(0, gy + .5); ctx.lineTo(w, gy + .5); ctx.stroke(); }
    } else if (kind === 'dotted') {
      ctx.fillStyle = '#fbf6e8'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b9aa92';
      for (var dx = 9; dx < w; dx += 18) for (var dy = 9; dy < h; dy += 18) { ctx.beginPath(); ctx.arc(dx, dy, 1, 0, Math.PI * 2); ctx.fill(); }
    } else if (kind === 'kraft') { ctx.fillStyle = '#c8a77c'; ctx.fillRect(0, 0, w, h); }
    else if (kind === 'tea') {
      var g = ctx.createRadialGradient(w * .25, h * .2, 0, w * .25, h * .2, w * .45);
      g.addColorStop(0, '#d8b77e'); g.addColorStop(1, '#f5e8c8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    } else { ctx.fillStyle = '#f5efe1'; ctx.fillRect(0, 0, w, h); }
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      if (!blob) { reject(new Error('no art')); return; }
      if (typeof blob === 'string') { resolve(blob); return; }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('read failed')); };
      reader.readAsDataURL(blob);
    });
  }
  function pathToDataUrl(path) {
    // file:// has no fetch permission here; an Image + canvas is the only
    // reliable way to read local art without making an API call.
    return imageToDataUrl(path);
  }
  function imageToDataUrl(src) {
    return new Promise(function (resolve) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = img.naturalWidth || 256; c.height = img.naturalHeight || 256;
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL('image/png'));
        } catch (e) { resolve(''); }
      };
      img.onerror = function () { resolve(''); };
      img.src = src;
    });
  }
  function placeholder(label) {
    return svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect x="4" y="4" width="112" height="112" fill="#eee4cf" stroke="#a89a82"/><text x="60" y="66" font-family="monospace" font-size="16" text-anchor="middle" fill="#4a443a">' + escapeText(label || 'ART').slice(0, 14) + '</text></svg>');
  }

  function artDataUrl(item, page) {
    item = normalize(item);
    var ref = item.ref;
    if (item.type === 'shape') return Promise.resolve(svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' + (SHAPES[ref] ? SHAPES[ref].svg : SHAPES.circle.svg) + '</svg>'));
    if (item.type === 'emoji') {
      var glyph = ref.indexOf('emoji:') === 0 ? ref.slice(6) : ref;
      var escaped = escapeText(glyph);
      return Promise.resolve(svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><text x="60" y="86" font-size="82" text-anchor="middle">' + escaped + '</text></svg>'));
    }
    if (item.type === 'stamp') {
      var id = ref.indexOf('stamp:') === 0 ? ref.slice(6) : baseName(ref);
      var def = stampCache[id];
      if (!def && PM.db && PM.db.allStamps) return loadStamps().then(function () {
        var found = stampCache[id] || null;
        if (!found) return placeholder('STAMP');
        return blobToDataUrl(found.png || found.thumb || found.src || found.blob).catch(function () { return placeholder('STAMP'); });
      });
      return blobToDataUrl(def && (def.png || def.thumb || def.src || def.blob)).catch(function () { return placeholder('STAMP'); });
    }
    if (ref.indexOf('builtin:') === 0) return Promise.resolve(svgUrl('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + concreteSvg(builtinSvg(ref)) + '</svg>'));
    if (ref.indexOf('upload:') === 0) {
      var uploadId = ref.slice(7);
      return Promise.resolve(PM.db && PM.db.getSticker ? PM.db.getSticker(uploadId) : null).then(function (rec) {
        return rec && rec.blob ? blobToDataUrl(rec.blob) : placeholder('STICKER');
      }).catch(function () { return placeholder('STICKER'); });
    }
    if (ref.indexOf('data:') === 0) return Promise.resolve(ref);
    return pathToDataUrl(ref).then(function (data) { return data || placeholder('STICKER'); });
  }

  function stampImage(item, page) {
    item = normalize(item);
    var id = item.ref.indexOf('stamp:') === 0 ? item.ref.slice(6) : baseName(item.ref);
    var def = stampCache[id] || null;
    var wrap = document.createElement('span');
    wrap.className = 'decor-stamp-composite';
    var img = document.createElement('img');
    img.className = 'decor-stamp-img';
    img.alt = def ? 'Stamp' : 'Stamp';
    img.draggable = false;
    img.setAttribute('data-stamp-id', id);
    if (def) {
      var blob = def.png || def.thumb || def.src || def.blob;
      if (blob && typeof blob !== 'string') {
        try { img.src = URL.createObjectURL(blob); } catch (e) { img.src = ''; }
      } else if (blob) img.src = blob;
    }
    var ring = document.createElement('span');
    ring.className = 'decor-stamp-ring' + (item.postmarked ? ' is-postmarked' : '');
    var text = document.createElement('span');
    text.className = 'decor-postmark-text';
    text.textContent = 'POSTMARK · ' + ((page && page.date) || new Date().toISOString().slice(0, 10));
    wrap.appendChild(img);
    wrap.appendChild(ring);
    if (item.postmarked) wrap.appendChild(text);
    return wrap;
  }

  function itemNode(item, page, opts) {
    item = normalize(item);
    var node = document.createElement(opts && opts.static ? 'div' : 'button');
    if (!opts || !opts.static) node.type = 'button';
    node.className = 'decor-item type-' + item.type + (item.postmarked ? ' is-postmarked' : '');
    node.setAttribute('data-ref', item.ref);
    node.setAttribute('data-id', item.id);
    node.setAttribute('aria-label', 'Placed ' + item.type);
    var content;
    if (item.type === 'stamp') content = stampImage(item, page);
    else if (item.type === 'emoji') {
      content = document.createElement('span');
      content.className = 'decor-emoji';
      content.textContent = item.ref.indexOf('emoji:') === 0 ? item.ref.slice(6) : item.ref;
    } else if (item.type === 'shape') {
      content = document.createElement('span');
      content.className = 'decor-shape';
      content.innerHTML = '<svg viewBox="0 0 120 120" width="100%" height="100%" aria-hidden="true">' + (SHAPES[item.ref] ? SHAPES[item.ref].svg : SHAPES.circle.svg) + '</svg>';
    } else {
      content = document.createElement('span');
      content.className = 'decor-sticker-art';
      var ref = item.src || item.ref;
      var built = PM.stickers && PM.stickers.node ? PM.stickers.node(ref, '') : document.createElement('img');
      if (built.tagName === 'IMG') { built.className = 'decor-sticker-img'; built.draggable = false; }
      content.appendChild(built);
    }
    node.appendChild(content);
    applyTransform(node, item, opts);
    return node;
  }

  function applyTransform(node, item, opts) {
    item = normalize(item);
    var scale = item.scale;
    if (opts && opts.fit) scale = Math.min(1, scale);
    node.style.left = clamp(item.x, -10, 110) + '%';
    node.style.top = clamp(item.y, -10, 110) + '%';
    node.style.zIndex = String(10 + item.z);
    node.style.transform = 'translate(-50%,-50%) rotate(' + item.rot + 'deg) scale(' + (scale * item.flip) + ',1)';
    node.style.opacity = String(item.opacity);
  }

  function artFor(ref, type) {
    if (type === 'shape') return Promise.resolve(shapeList().filter(function (e) { return e.ref === ref; })[0] || { ref: ref, name: ref, type: type, svg: SHAPES.circle.svg });
    if (type === 'emoji') return Promise.resolve(emojiList().filter(function (e) { return e.ref === ref; })[0] || { ref: ref, name: ref, type: type, value: ref });
    if (type === 'stamp') return stampList().then(function (list) { return list.filter(function (e) { return e.ref === ref; })[0] || { ref: ref, name: 'Stamp', type: 'stamp' }; });
    return stickerList().then(function (list) { return list.filter(function (e) { return e.ref === ref; })[0] || { ref: ref, name: 'Sticker', type: 'sticker', src: ref }; });
  }

  function place(page, ref, type, opts) {
    items(page);
    opts = opts || {};
    var item = normalize(opts);
    item.id = opts.id || uid('item');
    item.type = type || item.type;
    item.kind = opts.kind || item.type;
    item.page = opts.page || (page && page.id) || null;
    item.ref = String(ref || '');
    item.z = Math.max.apply(null, [0].concat(items(page).map(function (entry) { return entry.z; }))) + 1;
    // New pieces land in the page centre with a hand-placed tilt, ready to drag.
    item.x = opts.x != null ? Number(opts.x) : 50;
    item.y = opts.y != null ? Number(opts.y) : 50;
    item.rot = opts.rot != null ? Number(opts.rot) : Math.round(Math.random() * 30 - 15);
    if (opts.src) item.src = opts.src;
    if (item.type === 'stamp') item.postmarked = !!opts.postmarked;
    page.items.push(item);
    return item;
  }

  function remove(page, index) { items(page).splice(index, 1); }

  /* ---------- Tray ---------- */

  function trayTab(definition, state) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'decor-tab' + (state.tab === definition.id ? ' active' : '');
    button.setAttribute('data-tab', definition.id);
    button.setAttribute('aria-pressed', String(state.tab === definition.id));
    button.textContent = definition.label;
    button.addEventListener('click', function () {
      state.tab = definition.id;
      Array.prototype.forEach.call(state.host.querySelectorAll('.decor-tab'), function (node) {
        var on = node === button;
        node.classList.toggle('active', on);
        node.setAttribute('aria-pressed', String(on));
      });
      renderTray(state);
    });
    return button;
  }

  function swatchButton(name, onClick, dragData) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'decor-choice';
    button.title = name;
    button.setAttribute('aria-label', 'Place ' + name);
    button.addEventListener('click', onClick);
    if (dragData) {
      button.draggable = true;
      button.setAttribute('data-drag-ref', dragData.ref);
      button.setAttribute('data-drag-type', dragData.type || 'sticker');
      button.addEventListener('dragstart', function (e) {
        if (!e.dataTransfer) return;
        e.dataTransfer.effectAllowed = 'copy';
        try { e.dataTransfer.setData('text/plain', JSON.stringify(dragData)); } catch (err) { /* older browser */ }
      });
    }
    return button;
  }
  function emptyTray(message) {
    var note = document.createElement('div');
    note.className = 'decor-empty empty-note';
    note.innerHTML = '<span class="empty-art" aria-hidden="true">✦</span><p>' + escapeText(message) + '</p>';
    return note;
  }

  function renderTray(state) {
    var tray = state.host.querySelector('.decor-tray');
    if (!tray) return;
    var token = ++state.trayToken;
    var stickerCount = (PM.stickers && PM.stickers.builtins && PM.stickers.builtins.length) || 24;
    var defs = [
      { id: 'stickers', label: 'STICKERS (' + stickerCount + ')' },
      { id: 'emoji', label: 'EMOJI' },
      { id: 'stamps', label: 'MY STAMPS' },
      { id: 'shapes', label: 'TAPE & LABELS' },
      { id: 'paper', label: 'PAPER' }
    ];
    tray.textContent = '';
    var tabs = document.createElement('div');
    tabs.className = 'decor-tabs';
    defs.forEach(function (definition) { tabs.appendChild(trayTab(definition, state)); });
    tray.appendChild(tabs);
    var body = document.createElement('div');
    body.className = 'decor-tray-body';
    body.appendChild(hintNode('Tap to place · drag to move · handles to resize / rotate / flip'));
    tray.appendChild(body);
    function ready() { return state.host.isConnected && token === state.trayToken && state.host.querySelector('.decor-tray-body') === body; }

    if (state.tab === 'stamps') {
      var loading = body.appendChild(emptyTray('Loading stamps…'));
      stampList().then(function (list) {
        if (!ready()) return;
        loading.remove();
        if (!list.length) body.appendChild(emptyTray('No stamps yet — seal one in the ALBUM.'));
        var grid = document.createElement('div');
        grid.className = 'decor-grid';
        list.forEach(function (entry) {
          var dragData = { ref: entry.ref, type: 'stamp', stampId: entry.stampId, name: entry.name };
          var button = swatchButton(entry.name, function () { addFromTray(state, entry, 'stamp'); }, dragData);
          button.className += ' decor-choice-stamp';
          var mark = document.createElement('span'); mark.className = 'decor-stamp-choice'; mark.textContent = '✦';
          var name = document.createElement('span'); name.textContent = entry.name;
          button.appendChild(mark); button.appendChild(name);
          grid.appendChild(button);
        });
        body.appendChild(grid);
        var label = document.createElement('label');
        label.className = 'decor-check';
        var check = document.createElement('input'); check.type = 'checkbox'; check.checked = !!state.postmarked;
        check.addEventListener('change', function () { state.postmarked = check.checked; });
        label.appendChild(check); label.appendChild(document.createTextNode(' Circular postmark + page date'));
        body.appendChild(label);
      });
    } else if (state.tab === 'stickers') {
      var wait = body.appendChild(emptyTray('Loading stickers…'));
      stickerList().then(function (list) {
        if (!ready()) return;
        wait.remove();
        if (!list.length) body.appendChild(emptyTray('No stickers yet — upload one below.'));
        var grid = document.createElement('div');
        grid.className = 'decor-grid';
        list.forEach(function (entry) {
          var dragData = { ref: entry.ref, type: 'sticker', src: entry.src, name: entry.name };
          var button = swatchButton(entry.name, function () { addFromTray(state, entry, 'sticker'); }, dragData);
          var swatch = PM.stickers && PM.stickers.node ? PM.stickers.node(entry.src, 'decor-choice-img') : document.createElement('span');
          if (swatch.tagName === 'IMG') swatch.alt = '';
          button.appendChild(swatch); button.appendChild(document.createTextNode(entry.name));
          grid.appendChild(button);
        });
        body.appendChild(grid);
      });
    } else if (state.tab === 'upload') {
      var upload = document.createElement('label');
      upload.className = 'decor-upload';
      upload.innerHTML = '<strong>Upload a sticker</strong><span>PNG, SVG, WebP or GIF · max 4 MB · resized to 1200px</span>';
      var input = document.createElement('input');
      input.type = 'file'; input.accept = 'image/*'; input.className = 'decor-upload-input';
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        if (!file) return;
        var notice = PM.ui.toast('Adding sticker…', { duration: 10000 });
        PM.stickers.upload(file).then(function () {
          if (notice && notice.parentNode) notice.remove();
          PM.ui.toast('Sticker added ✓', { type: 'good' });
          renderTray(state);
        }).catch(function (error) {
          if (notice && notice.parentNode) notice.remove();
          PM.ui.toast((error && error.message) || 'Could not add that sticker.', { type: 'warn' });
        });
      });
      upload.appendChild(input);
      body.appendChild(upload);
      var upWait = body.appendChild(emptyTray('Checking your uploads…'));
      stickerList().then(function (list) {
        if (!ready()) return;
        upWait.remove();
        var uploads = list.filter(function (entry) { return String(entry.ref).indexOf('upload:') === 0; });
        if (!uploads.length) return;
        var grid = document.createElement('div'); grid.className = 'decor-grid';
        uploads.forEach(function (entry) {
          var button = swatchButton(entry.name, function () { addFromTray(state, entry, 'sticker'); });
          button.textContent = entry.name; grid.appendChild(button);
        });
        body.appendChild(grid);
      });
    } else if (state.tab === 'shapes') {
      var grid = document.createElement('div'); grid.className = 'decor-grid';
      shapeList().forEach(function (entry) {
        var dragData = { ref: entry.ref, type: 'shape', name: entry.name };
        var button = swatchButton(entry.name, function () { addFromTray(state, entry, 'shape'); }, dragData);
        button.innerHTML = '<span class="decor-shape-choice"><svg viewBox="0 0 120 120" width="30" height="30" aria-hidden="true">' + entry.svg + '</svg></span><span>' + escapeText(entry.name) + '</span>';
        grid.appendChild(button);
      });
      body.appendChild(grid);
    } else if (state.tab === 'emoji') {
      var emojiGrid = document.createElement('div'); emojiGrid.className = 'decor-grid decor-emoji-grid';
      emojiList().forEach(function (entry) {
        var dragData = { ref: entry.ref, type: 'emoji', name: entry.name };
        var button = swatchButton(entry.name, function () { addFromTray(state, entry, 'emoji'); }, dragData);
        button.textContent = entry.value; button.setAttribute('aria-label', 'Place ' + entry.value);
        emojiGrid.appendChild(button);
      });
      body.appendChild(emojiGrid);
    } else if (state.tab === 'paper') {
      var paperGrid = document.createElement('div'); paperGrid.className = 'decor-grid';
      paperList().forEach(function (paper) {
        var swatch = document.createElement('button');
        swatch.type = 'button'; swatch.className = 'paper-swatch' + ((state.page.bg || '') === paper.id ? ' active' : '');
        swatch.setAttribute('data-paper', paper.id); swatch.setAttribute('aria-label', paper.name); swatch.title = paper.name;
        swatch.style.background = paper.css;
        if (paper.id === 'quadrille' || paper.id === 'dotted') swatch.style.backgroundSize = '20px 20px';
        swatch.addEventListener('click', function () { beginUndo(state); applyPaper(state.page, paper.id); commitUndo(state); renderItems(state); renderTray(state); });
        paperGrid.appendChild(swatch);
      });
      body.appendChild(paperGrid);
    }
  }

  function hintNode(text) {
    var p = document.createElement('p'); p.className = 'decor-hint hand'; p.textContent = '↳ ' + text; return p;
  }

  function addFromTray(state, entry, type) {
    var before = snapshot(state.page);
    var item = place(state.page, entry.ref, type, {
      src: entry.src, stampId: entry.stampId, kind: entry.kind || type,
      page: state.page && state.page.id, postmarked: type === 'stamp' && !!state.postmarked
    });
    state.undo.push(before);
    if (state.undo.length > 30) state.undo.shift();
    state.redo.length = 0;
    saveHook(state);
    if (PM.game && PM.game.recordDecor) {
      var placedCount = items(state.page).length;
      var xpDelta = Math.min(30, placedCount * 3) - Math.min(30, (placedCount - 1) * 3);
      PM.game.recordDecor({ count: 1, pageItems: placedCount, xp: xpDelta });
    }
    renderItems(state);
    select(state, state.page.items.length - 1);
    if (type === 'stamp') {
      if (PM.sound) PM.sound.play('seal');
      var placed = state.canvas.querySelector('[data-index="' + (state.page.items.length - 1) + '"]');
      if (placed && !PM.ui.reducedMotion()) placed.classList.add('decor-slam');
    } else if (PM.sound) PM.sound.play('pop');
    PM.ui.toast('+3 XP · ' + entry.name);
  }

  /* ---------- Canvas + interactions ---------- */

  function renderItems(state) {
    var canvas = state.canvas;
    Array.prototype.slice.call(canvas.querySelectorAll('.decor-item')).forEach(function (node) { node.remove(); });
    items(state.page).forEach(function (item, index) {
      var node = itemNode(item, state.page);
      node.setAttribute('data-index', String(index));
      if (state.selected === index) {
        node.classList.add('selected');
        ['scale', 'rotate', 'opacity'].forEach(function (mode) {
          var handle = document.createElement('span');
          handle.className = 'decor-handle handle-' + mode;
          handle.setAttribute('data-handle', mode);
          handle.setAttribute('role', 'slider');
          handle.setAttribute('aria-label', mode);
          handle.tabIndex = 0;
          node.appendChild(handle);
        });
      }
      canvas.appendChild(node);
    });
    if (state.selected >= 0 && state.selected >= items(state.page).length) state.selected = -1;
    updateCounter(state);
  }

  function updateCounter(state) {
    var counter = state.host.querySelector('.decor-counter');
    if (!counter) return;
    var count = items(state.page).length;
    counter.textContent = count + ' item' + (count === 1 ? '' : 's') + ' · +' + Math.min(30, count * 3) + ' XP';
  }

  function select(state, index) {
    state.selected = index;
    Array.prototype.forEach.call(state.canvas.querySelectorAll('.decor-item'), function (node) {
      node.classList.toggle('selected', Number(node.getAttribute('data-index')) === index);
    });
    var tools = state.host.querySelector('.decor-tools');
    if (tools) tools.hidden = index < 0;
    var flip = state.host.querySelector('[data-act="flip"]');
    if (flip) {
      var item = items(state.page)[index];
      flip.textContent = item && item.flip < 0 ? 'Unflip' : 'Flip';
    }
  }

  function beginUndo(state) { state.before = snapshot(state.page); state.dragMoved = false; }
  function commitUndo(state) {
    if (!state.before) return;
    if (JSON.stringify(state.before) !== JSON.stringify(items(state.page))) {
      state.undo.push(state.before);
      if (state.undo.length > 30) state.undo.shift();
      state.redo.length = 0;
      saveHook(state);
    }
    state.before = null;
    updateCounter(state);
  }
  function undo(state) {
    if (!state.undo.length) { PM.ui.toast('Nothing to undo'); return; }
    state.redo.push(snapshot(state.page)); restore(state.page, state.undo.pop());
    renderItems(state); select(state, -1); saveHook(state); PM.ui.toast('Undone');
  }
  function redo(state) {
    if (!state.redo.length) { PM.ui.toast('Nothing to redo'); return; }
    state.undo.push(snapshot(state.page)); restore(state.page, state.redo.pop());
    renderItems(state); select(state, -1); saveHook(state); PM.ui.toast('Redone');
  }
  function snapValue(value, shiftKey) { return shiftKey ? Math.round(value / 4) * 4 : Math.round(value * 10) / 10; }
  function pointFor(event) {
    var touch = event.touches && event.touches[0];
    return { x: touch ? touch.clientX : event.clientX, y: touch ? touch.clientY : event.clientY };
  }

  function attachInteractions(state) {
    state.listeners = [];
    function on(target, type, fn, options) {
      target.addEventListener(type, fn, options);
      state.listeners.push(function () { target.removeEventListener(type, fn, options); });
    }
    state.pointers = {};
    state.gesture = null;

    function selectedItem() { return items(state.page)[state.selected] || null; }
    function gestureStart() {
      var keys = Object.keys(state.pointers), item = selectedItem();
      if (keys.length !== 2 || !item) { state.gesture = null; return; }
      var a = state.pointers[keys[0]], b = state.pointers[keys[1]];
      var centre = state.canvas.getBoundingClientRect();
      state.gesture = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        item: normalize(item),
        x: (a.x + b.x) / 2 - centre.left,
        y: (a.y + b.y) / 2 - centre.top,
        rect: { width: centre.width, height: centre.height }
      };
      beginUndo(state);
    }

    on(state.canvas, 'pointerdown', function (event) {
      var itemEl = event.target.closest && event.target.closest('.decor-item');
      state.pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
      if (Object.keys(state.pointers).length === 2) { gestureStart(); return; }
      if (!itemEl) { select(state, -1); return; }
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      var index = Number(itemEl.getAttribute('data-index'));
      select(state, index);
      var item = items(state.page)[index];
      if (!item) return;
      beginUndo(state);
      var handle = event.target.closest && event.target.closest('.decor-handle');
      var rect = state.canvas.getBoundingClientRect();
      var start = pointFor(event), original = normalize(item);
      var mode = handle ? handle.getAttribute('data-handle') : 'move';
      state.drag = { id: event.pointerId, el: itemEl, item: item, index: index, start: start, original: original,
        mode: mode, rect: rect };
      event.preventDefault();
      try { state.canvas.setPointerCapture(event.pointerId); } catch (e) { /* optional */ }
    });

    on(state.canvas, 'pointermove', function (event) {
      if (state.pointers[event.pointerId]) state.pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
      if (state.gesture) {
        var keys = Object.keys(state.pointers), item = selectedItem();
        if (keys.length < 2 || !item) return;
        var a = state.pointers[keys[0]], b = state.pointers[keys[1]], g = state.gesture;
        var distance = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        var angle = Math.atan2(b.y - a.y, b.x - a.x);
        var dx = ((a.x + b.x) / 2 - g.rect.left - g.x) / Math.max(1, g.rect.width) * 100;
        var dy = ((a.y + b.y) / 2 - g.rect.top - g.y) / Math.max(1, g.rect.height) * 100;
        item.scale = clamp(g.item.scale * distance / g.dist, .25, 6);
        item.rot = clamp(g.item.rot + (angle - g.angle) * 180 / Math.PI, -180, 180);
        item.x = clamp(g.item.x + dx, 0, 100);
        item.y = clamp(g.item.y + dy, 0, 100);
        state.dragMoved = true;
        applyTransform(state.canvas.querySelector('[data-index="' + state.selected + '"]'), item);
        return;
      }
      var d = state.drag;
      if (!d || d.id !== event.pointerId) return;
      var now = pointFor(event), dx2 = now.x - d.start.x, dy2 = now.y - d.start.y;
      if (Math.abs(dx2) + Math.abs(dy2) > 3) state.dragMoved = true;
      if (d.mode === 'move') {
        d.item.x = clamp(d.original.x + dx2 / Math.max(1, d.rect.width) * 100, 0, 100);
        d.item.y = clamp(d.original.y + dy2 / Math.max(1, d.rect.height) * 100, 0, 100);
      } else if (d.mode === 'scale') {
        d.item.scale = clamp(d.original.scale * (1 + (dx2 + dy2) / Math.max(d.rect.width, d.rect.height)), .25, 6);
      } else if (d.mode === 'rotate') {
        var centre = d.el.getBoundingClientRect();
        var angle2 = Math.atan2(now.y - (centre.top + centre.height / 2), now.x - (centre.left + centre.width / 2)) * 180 / Math.PI;
        d.item.rot = clamp(snapValue(angle2, event.shiftKey), -180, 180);
      } else if (d.mode === 'opacity') {
        d.item.opacity = clamp(d.original.opacity + dx2 / 300, .15, 1);
      }
      applyTransform(d.el, d.item);
    });

    function endPointer(event) {
      delete state.pointers[event.pointerId];
      if (state.gesture && Object.keys(state.pointers).length < 2) {
        state.gesture = null; commitUndo(state); renderItems(state); select(state, state.selected);
      }
      var d = state.drag;
      if (!d || d.id !== event.pointerId) return;
      state.drag = null;
      if (d.mode === 'rotate' && !state.dragMoved) d.item.rot = clamp(d.item.rot + 15, -180, 180);
      commitUndo(state); renderItems(state); select(state, d.index);
      try { state.canvas.releasePointerCapture(event.pointerId); } catch (e) { /* already released */ }
    }
    on(state.canvas, 'pointerup', endPointer);
    on(state.canvas, 'pointercancel', endPointer);

    on(state.canvas, 'dragover', function (event) { if (event.dataTransfer) event.preventDefault(); });
    on(state.canvas, 'drop', function (event) {
      if (!event.dataTransfer) return;
      event.preventDefault();
      var data = null;
      try { data = JSON.parse(event.dataTransfer.getData('text/plain')); } catch (e) { return; }
      if (!data || !data.ref) return;
      var rect = state.canvas.getBoundingClientRect();
      var before = snapshot(state.page);
      place(state.page, data.ref, data.type || 'sticker', {
        src: data.src, stampId: data.stampId, kind: data.kind || data.type,
        page: state.page && state.page.id,
        x: clamp((event.clientX - rect.left) / Math.max(1, rect.width) * 100, 2, 98),
        y: clamp((event.clientY - rect.top) / Math.max(1, rect.height) * 100, 2, 98)
      });
      state.undo.push(before);
      if (state.undo.length > 30) state.undo.shift();
      state.redo.length = 0;
      saveHook(state); renderItems(state); select(state, state.page.items.length - 1);
    });

    on(state.canvas, 'dblclick', function (event) {
      var itemEl = event.target.closest && event.target.closest('.decor-item');
      if (!itemEl) return;
      var index = Number(itemEl.getAttribute('data-index'));
      var item = items(state.page)[index];
      if (!item) return;
      beginUndo(state); item.postmarked = !item.postmarked; commitUndo(state);
      renderItems(state); select(state, index);
      PM.ui.toast(item.postmarked ? 'Postmarked ✓' : 'Postmark removed');
    });

    state.keyHandler = function (event) {
      if (!current || current !== state || !state.host.isConnected) return;
      var tag = (event.target && event.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (event.target && event.target.isContentEditable)) return;
      var key = String(event.key || '').toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'z') {
        event.preventDefault(); if (event.shiftKey) redo(state); else undo(state); return;
      }
      if (state.selected < 0) return;
      var step = event.shiftKey ? 5 : 1, item = selectedItem();
      if (!item) return;
      if (event.key === 'Delete' || event.key === 'Backspace' || key === 'x') {
        event.preventDefault(); beginUndo(state); remove(state.page, state.selected);
        commitUndo(state); state.selected = -1; renderItems(state); select(state, -1); return;
      }
      if (key === 'd') {
        event.preventDefault(); beginUndo(state);
        var copy = normalize(item);
        copy.id = uid('item'); copy.x = clamp(copy.x + 5, 0, 100); copy.y = clamp(copy.y + 5, 0, 100);
        copy.z = items(state.page).length + 1;
        state.page.items.push(copy); state.selected = state.page.items.length - 1;
        commitUndo(state); renderItems(state); select(state, state.selected); return;
      }
      if (key === 'f') {
        event.preventDefault(); beginUndo(state); item.flip = item.flip < 0 ? 1 : -1;
        commitUndo(state); renderItems(state); select(state, state.selected); return;
      }
      var nudge = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (!nudge) return;
      event.preventDefault(); beginUndo(state);
      item.x = clamp(item.x + nudge[0], 0, 100); item.y = clamp(item.y + nudge[1], 0, 100);
      commitUndo(state); renderItems(state); select(state, state.selected);
    };
    document.addEventListener('keydown', state.keyHandler);
  }

  function release(state) {
    if (!state) return;
    (state.listeners || []).forEach(function (off) { try { off(); } catch (e) {} });
    state.listeners = [];
    if (state.keyHandler) document.removeEventListener('keydown', state.keyHandler);
    state.keyHandler = null;
    var i = live.indexOf(state);
    if (i >= 0) live.splice(i, 1);
    if (current === state) current = live[live.length - 1] || null;
  }

  function handleButton(state, action, label) {
    var button = document.createElement('button');
    button.type = 'button'; button.className = 'decor-tool'; button.setAttribute('data-act', action); button.textContent = label;
    button.addEventListener('click', function () {
      var index = state.selected;
      var item = items(state.page)[index];
      if (!item) return;
      beginUndo(state);
      if (action === 'duplicate') {
        var copy = normalize(item);
        copy.x = clamp(copy.x + 5, 0, 100); copy.y = clamp(copy.y + 5, 0, 100);
        copy.z = Math.max.apply(null, [0].concat(items(state.page).map(function (e) { return e.z; }))) + 1;
        state.page.items.push(copy); state.selected = state.page.items.length - 1;
      } else if (action === 'front') item.z = Math.max.apply(null, [0].concat(items(state.page).map(function (e) { return e.z; }))) + 1;
      else if (action === 'back') item.z = Math.min.apply(null, [items(state.page).length].concat(items(state.page).map(function (e) { return e.z; }))) - 1;
      else if (action === 'flip') item.flip = item.flip < 0 ? 1 : -1;
      else if (action === 'delete') { remove(state.page, index); state.selected = -1; }
      commitUndo(state); renderItems(state); select(state, state.selected);
    });
    return button;
  }

  function decorateHost(page, host, opts) {
    if (!page || !host) return null;
    opts = opts || {};
    var state = {
      page: page, host: host, canvas: null, tab: opts.tab || 'stickers', postmarked: false, selected: -1,
      undo: [], redo: [], before: null, dragMoved: false, trayToken: 0,
      onlyPage: (opts.page === null || opts.page === undefined) ? null : String(opts.page),
      onPaper: typeof opts.onPaper === 'function' ? opts.onPaper : null,
      saveHook: typeof opts.saveHook === 'function' ? opts.saveHook : null,
      listeners: [], keyHandler: null
    };
    release(current);
    live.push(state);
    host.textContent = '';
    host.classList.add('decor-host');
    var canvas = document.createElement('div');
    canvas.className = 'decor-canvas' + (page.bg ? ' paper-' + page.bg : '');
    canvas.setAttribute('role', 'application'); canvas.setAttribute('aria-label', 'Decorate page');
    state.canvas = canvas;
    var tray = document.createElement('aside'); tray.className = 'decor-tray';
    var tools = document.createElement('div'); tools.className = 'decor-tools'; tools.hidden = true;
    var controls = document.createElement('div'); controls.className = 'decor-undo';
    [['undo', '↶ UNDO'], ['redo', '↷ REDO']].forEach(function (pair) {
      var button = document.createElement('button');
      button.type = 'button'; button.textContent = pair[1]; button.setAttribute('data-act', pair[0]);
      button.addEventListener('click', function () { if (pair[0] === 'undo') undo(state); else redo(state); });
      controls.appendChild(button);
    });
    var counter = document.createElement('span'); counter.className = 'decor-counter'; controls.appendChild(counter);
    [['duplicate', 'Duplicate'], ['front', 'Front'], ['back', 'Back'], ['flip', 'Flip'], ['delete', 'Delete']].forEach(function (pair) {
      tools.appendChild(handleButton(state, pair[0], pair[1]));
    });
    host.appendChild(canvas); host.appendChild(tray); host.appendChild(tools); host.appendChild(controls);
    renderTray(state); renderItems(state); attachInteractions(state);
    current = state;
    return state;
  }

  /* ---------- Static rendering (view + flipbook) ---------- */

  function pageArt(page, opts) {
    if (!page) return null;
    var wrap = document.createElement('div');
    wrap.className = 'page-art' + (page.bg ? ' paper-' + page.bg : '') + (opts && opts.readOnly ? ' is-readonly' : '');
    items(page).slice().sort(function (a, b) { return a.z - b.z; }).forEach(function (item) {
      var node = itemNode(item, page, { static: true, readOnly: true, fit: true });
      node.className += ' page-art-item';
      wrap.appendChild(node);
    });
    return wrap;
  }

  function hydrateStatic(root, page) {
    if (!root) return Promise.resolve();
    var jobs = [];
    Array.prototype.forEach.call(root.querySelectorAll('.page-art-item'), function (node) {
      var ref = node.getAttribute('data-ref') || '';
      var img = node.querySelector('img');
      if (!img) return;
      if (ref.indexOf('upload:') === 0 && PM.db && PM.db.getSticker) {
        jobs.push(Promise.resolve(PM.db.getSticker(ref.slice(7))).then(function (rec) {
          if (rec && rec.blob) img.src = URL.createObjectURL(rec.blob);
        }).catch(function () {}));
      } else if (ref.indexOf('stamp:') === 0 && PM.db && PM.db.getStamp) {
        var id = ref.slice(6);
        jobs.push(loadStamps().then(function () {
          var def = stampCache[id];
          var blob = def && (def.png || def.thumb || def.src || def.blob);
          if (blob) img.src = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
        }).catch(function () {}));
      }
    });
    return Promise.all(jobs);
  }

  PM.decor = {
    decorateHost: decorateHost, release: release, pageArt: pageArt, hydrateStatic: hydrateStatic, artDataUrl: artDataUrl,
    items: items, normalize: normalize, place: place, applyPaper: applyPaper,
    stampList: stampList, stickerList: stickerList, shapeList: shapeList, emojiList: emojiList,
    paperList: paperList, sheetFor: sheetFor, snapshot: snapshot, restore: restore,
    saveHook: null, gradientPaper: gradientPaper, placeholder: placeholder
  };
})();
