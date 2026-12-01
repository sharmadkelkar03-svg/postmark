/* PM Flipbook — CSS 3D booklet viewer, print and offline exports. */
(function () {
  'use strict';
  var PM = window.PM = window.PM || {};
  var overlay = null, state = null, printHost = null;

  function h(tag, attrs) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (key) {
      var value = attrs[key];
      if (value === null || value === undefined || value === false) return;
      if (key === 'class') { node.className = value; return; }
      if (key === 'text') { node.textContent = value; return; }
      if (key === 'html') { node.innerHTML = value; return; }
      if (key === 'style') {
        if (typeof value === 'string') node.style.cssText = value;
        else Object.keys(value).forEach(function (name) {
          if (name.indexOf('--') === 0) node.style.setProperty(name, value[name]);
          else node.style[name] = value[name];
        });
        return;
      }
      if (key.indexOf('on') === 0 && typeof value === 'function') { node.addEventListener(key.slice(2).toLowerCase(), value); return; }
      node.setAttribute(key, value === true ? '' : value);
    });
    Array.prototype.slice.call(arguments, 2).forEach(function (child) {
      if (child === null || child === undefined || child === false) return;
      node.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, Number(v) || 0)); }
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function pad(n) { n = Number(n) || 0; return n < 10 ? '0' + n : String(n); }
  function safeName(name) { return String(name || 'postmark').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-|-$/g, '').slice(0, 60) || 'postmark'; }
  function toast(msg, opts) { return PM.ui && PM.ui.toast ? PM.ui.toast(msg, opts) : null; }
  function sound(name) { if (PM.sound && PM.sound.play) PM.sound.play(name); }
  function moodDef(id) {
    var list = (PM.config && PM.config.roomMoods) || [];
    var key = (PM.roomMood && PM.roomMood.coerce) ? PM.roomMood.coerce(id) : String(id || '');
    for (var i = 0; i < list.length; i++) if (list[i].id === key) return list[i];
    return list[0] || { id: 'sunny', name: 'SUNNY COUNTRYSIDE', icon: '☀', paper: '#FFF8E1', ink: '#2A2412' };
  }
  function moodTag(id) {
    var d = moodDef(id);
    return (d.icon || '·') + ' ' + (d.name || 'UNKNOWN MOOD');
  }
  function weatherIcon(value) {
    var key = String(value || '').toUpperCase(), map = (PM.config && PM.config.weatherIcons) || {};
    return map[key] || (key ? '·' : '');
  }
  function weatherTag(page) {
    var icon = page.weatherIcon || weatherIcon(page.weather);
    return ((icon ? icon + ' ' : '') + (page.weather || '')).trim();
  }

  function leavesOf(book) {
    var pages = (book && Array.isArray(book.pages) ? book.pages : []).slice();
    return [{ kind: 'cover' }].concat(pages.map(function (page) { return { kind: 'page', page: page }; }), [{ kind: 'back' }]);
  }

  function blobUrl(blob) {
    if (!blob || typeof blob !== 'object' || !(blob instanceof Blob)) return typeof blob === 'string' ? blob : '';
    try { return URL.createObjectURL(blob); } catch (e) { return ''; }
  }
  function blobDataUrl(blob) {
    return new Promise(function (resolve) {
      if (!blob) { resolve(''); return; }
      if (typeof blob === 'string') { resolve(blob); return; }
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { resolve(''); };
      reader.readAsDataURL(blob);
    });
  }
  function coverStampData(book) {
    if (!book || !book.cover || !PM.db || !PM.db.getStamp) return Promise.resolve('');
    return Promise.resolve(PM.db.getStamp(book.cover)).then(function (stamp) {
      return blobDataUrl(stamp && (stamp.png || stamp.thumb || stamp.src || stamp.blob));
    }).catch(function () { return ''; });
  }

  function leafContent(book, leaf, index, total) {
    if (leaf.kind === 'cover') {
      var box = h('div', { class: 'fb-cover j-texture-' + (book.texture || 'kraft') });
      box.style.setProperty('--book-accent', (book.accent || '#C23A08'));
      box.appendChild(h('span', { class: 'eyebrow', text: 'POSTMARK · FIELD JOURNAL' }));
      box.appendChild(h('strong', { class: 'fb-cover-title', text: book.title || 'Field notes' }));
      box.appendChild(h('span', { class: 'fb-cover-line' }));
      box.appendChild(h('span', { class: 'hand', text: '↳ bound by hand' }));
      var stampSlot = h('span', { class: 'fb-cover-stamp', 'data-cover-stamp': '' });
      box.appendChild(stampSlot);
      if (book.cover && PM.db && PM.db.getStamp) {
        Promise.resolve(PM.db.getStamp(book.cover)).then(function (stamp) {
          var blob = stamp && (stamp.png || stamp.thumb || stamp.src || stamp.blob);
          if (!blob) return;
          var img = h('img', { src: blobUrl(blob), alt: 'Cover stamp' });
          stampSlot.appendChild(img);
        }).catch(function () {});
      }
      return box;
    }
    if (leaf.kind === 'back') {
      return h('div', { class: 'fb-back' },
        h('span', { class: 'fb-back-mark', 'aria-hidden': 'true', text: '✦' }),
        h('strong', { text: 'STAMPED WITH POSTMARK' }),
        h('span', { class: 'mono', text: (book.pages || []).length + ' ENTRIES · ' + (book.title || 'Untitled') }),
        h('small', { class: 'hand', text: '↳ the end of this run' })
      );
    }
    var page = leaf.page || {};
    var def = page.mood ? moodDef(page.mood) : null;
    var wrap = h('div', {
      class: 'fb-page journal-paper' + (page.bg ? ' paper-' + page.bg : ''),
      style: def ? { '--paper-bg': def.paper, '--paper-ink': def.ink } : null
    });
    wrap.appendChild(h('div', { class: 'fb-page-meta mono' },
      h('span', { text: page.date || '' }),
      h('span', { text: pad(index) + ' / ' + pad(Math.max(0, total - 2)) })
    ));
    wrap.appendChild(h('h2', { class: 'fb-page-title', text: page.title || 'Untitled entry' }));
    wrap.appendChild(h('div', { class: 'j-red-rule', 'aria-hidden': 'true' }));
    wrap.appendChild(h('p', { class: 'fb-page-text', text: page.text || '— this page is still blank —' }));
    if (page.mood || page.weather || page.weatherIcon) {
      var wtag = weatherTag(page);
      wrap.appendChild(h('div', { class: 'fb-page-tags' },
        page.mood ? h('span', { class: 'chip j-mood-tag', text: moodTag(page.mood) }) : null,
        wtag ? h('span', { class: 'chip j-weather-tag', text: wtag }) : null
      ));
    }
    var art = PM.decor && PM.decor.pageArt ? PM.decor.pageArt(page, { readOnly: true }) : null;
    if (art) {
      art.classList.add('fb-art');
      wrap.appendChild(art);
      if (PM.decor.hydrateStatic) PM.decor.hydrateStatic(art, page);
    }
    return wrap;
  }

  /* ---------- Viewer ---------- */

  function setLeafContent(node, book, leaf, index, total) {
    node.textContent = '';
    node.appendChild(leafContent(book, leaf, index, total));
  }

  function renderViewer(animate, direction) {
    if (!state || !overlay) return;
    var leaves = state.leaves;
    var spread = state.spread && state.index > 0 && state.index < leaves.length - 1;
    var leftNode = overlay.querySelector('.fb-left');
    var rightNode = overlay.querySelector('.fb-right');
    var singleNode = overlay.querySelector('.fb-single');
    leftNode.hidden = !spread;
    singleNode.hidden = spread;
    rightNode.hidden = spread;
    if (spread) {
      setLeafContent(leftNode, state.book, leaves[state.index - 1], state.index, leaves.length);
      setLeafContent(rightNode, state.book, leaves[state.index], state.index + 1, leaves.length);
    } else {
      setLeafContent(singleNode, state.book, leaves[state.index], state.index, leaves.length);
    }
    var label = overlay.querySelector('.fb-position');
    if (label) label.textContent = pad(Math.max(1, state.index)) + ' / ' + pad(leaves.length - 1);
    Array.prototype.forEach.call(overlay.querySelectorAll('.fb-thumb'), function (node) {
      var on = Number(node.getAttribute('data-index')) === state.index;
      node.classList.toggle('is-active', on);
      node.setAttribute('aria-pressed', String(on));
    });
    var prev = overlay.querySelector('[data-fb="prev"]');
    var next = overlay.querySelector('[data-fb="next"]');
    if (prev) prev.disabled = state.index <= 0;
    if (next) next.disabled = state.index >= leaves.length - 1;
    overlay.querySelector('.fb-book').style.setProperty('--fb-zoom', String(state.zoom));
    if (animate && !PM.ui.reducedMotion()) animateTurn(direction || 1);
  }

  function animateTurn(direction) {
    var stage = overlay.querySelector('.fb-stage');
    var flip = h('div', { class: 'fb-flip' + (direction < 0 ? ' fb-flip-back' : '') });
    var face = h('div', { class: 'fb-flip-face' });
    var target = state.leaves[clamp(state.index + (direction > 0 ? 0 : -1), 0, state.leaves.length - 1)];
    face.appendChild(leafContent(state.book, target, state.index, state.leaves.length));
    flip.appendChild(face);
    flip.appendChild(h('span', { class: 'fb-flip-shade', 'aria-hidden': 'true' }));
    stage.appendChild(flip);
    window.setTimeout(function () { if (flip.parentNode) flip.parentNode.removeChild(flip); }, 620);
  }

  function turn(delta) {
    if (!state) return;
    var next = clamp(state.index + delta, 0, state.leaves.length - 1);
    if (next === state.index) return;
    state.index = next;
    sound('page');
    renderViewer(true, delta);
  }

  function setIndex(index) {
    if (!state) return;
    var next = clamp(index, 0, state.leaves.length - 1);
    if (next === state.index) return;
    var delta = next > state.index ? 1 : -1;
    state.index = next;
    sound('page');
    renderViewer(true, delta);
  }

  function stopAuto() {
    if (!state) return;
    if (state.autoTimer) window.clearInterval(state.autoTimer);
    state.autoTimer = null;
    var button = overlay && overlay.querySelector('[data-fb="auto"]');
    if (button) { button.textContent = '▶ AUTO'; button.setAttribute('aria-pressed', 'false'); }
  }

  function toggleAuto() {
    if (!state) return;
    if (state.autoTimer) { stopAuto(); return; }
    var button = overlay.querySelector('[data-fb="auto"]');
    button.textContent = '❚❚ STOP'; button.setAttribute('aria-pressed', 'true');
    state.autoTimer = window.setInterval(function () {
      if (!state) { stopAuto(); return; }
      if (state.index >= state.leaves.length - 1) { stopAuto(); return; }
      turn(1);
    }, 2600);
  }

  function applyZoom() {
    if (!state || !overlay) return;
    var book = overlay.querySelector('.fb-book');
    if (book) book.style.setProperty('--fb-zoom', String(state.zoom));
  }

  function closeViewer() {
    stopAuto();
    if (state && state.onKey) document.removeEventListener('keydown', state.onKey);
    if (state && state.onResize) window.removeEventListener('resize', state.onResize);
    if (state && state.returnFocus && state.returnFocus.focus) { try { state.returnFocus.focus(); } catch (e) { /* noop */ } }
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null; state = null;
    document.body.classList.remove('fb-open');
  }

  function open(book) {
    if (!book) return;
    if (overlay) closeViewer();
    if (PM.game && PM.game.bindBooklet) PM.game.bindBooklet();
    var leaves = leavesOf(book);
    var wasReduced = PM.ui && PM.ui.reducedMotion();
    var returnFocus = document.activeElement;
    overlay = h('div', { class: 'fb-viewer' + (wasReduced ? ' reduce-motion' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Booklet viewer' });
    document.body.classList.add('fb-open');
    state = { book: book, leaves: leaves, index: 0, zoom: 1, spread: !window.matchMedia('(max-width: 720px) and (orientation: portrait)').matches, autoTimer: null, returnFocus: returnFocus };

    var stage = h('div', { class: 'fb-stage' },
      h('button', { class: 'fb-half fb-half-left', type: 'button', 'aria-label': 'Previous page', onclick: function () { turn(-1); } }),
      h('button', { class: 'fb-half fb-half-right', type: 'button', 'aria-label': 'Next page', onclick: function () { turn(1); } }),
      h('div', { class: 'fb-book' },
        h('div', { class: 'fb-page-surface fb-left' }),
        h('div', { class: 'fb-page-surface fb-right' }),
        h('div', { class: 'fb-page-surface fb-single' })
      ),
      h('span', { class: 'fb-thickness', 'aria-hidden': 'true' })
    );

    var bar = h('div', { class: 'fb-bar' },
      h('button', { type: 'button', class: 'btn', 'data-fb': 'prev', 'aria-label': 'Previous page', text: '← PREV', onclick: function () { turn(-1); } }),
      h('span', { class: 'mono fb-position' }),
      h('button', { type: 'button', class: 'btn', 'data-fb': 'next', 'aria-label': 'Next page', text: 'NEXT →', onclick: function () { turn(1); } })
    );
    var tools = h('div', { class: 'fb-bar fb-tools' },
      h('button', { type: 'button', class: 'btn btn-ghost', 'data-fb': 'auto', 'aria-pressed': 'false', text: '▶ AUTO', onclick: toggleAuto }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: '− ZOOM', onclick: function () { state.zoom = clamp(state.zoom - .2, .7, 2.4); applyZoom(); } }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: '+ ZOOM', onclick: function () { state.zoom = clamp(state.zoom + .2, .7, 2.4); applyZoom(); } }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: 'FULLSCREEN', onclick: function () {
        if (overlay.requestFullscreen) overlay.requestFullscreen();
        else if (overlay.webkitRequestFullscreen) overlay.webkitRequestFullscreen();
      } }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: 'PRINT', onclick: function () { if (PM.flipbook.print) PM.flipbook.print(book); } }),
      h('button', { type: 'button', class: 'btn btn-ghost', text: 'DOWNLOAD', onclick: function () { if (PM.flipbook.download) PM.flipbook.download(book); } }),
      h('button', { type: 'button', class: 'btn btn-primary', text: 'CLOSE', onclick: closeViewer })
    );

    var rail = h('div', { class: 'fb-rail', role: 'group', 'aria-label': 'Page thumbnails' });
    leaves.forEach(function (leaf, i) {
      var label = leaf.kind === 'cover' ? 'COVER' : leaf.kind === 'back' ? 'BACK' : (leaf.page.title || 'PAGE ' + i);
      rail.appendChild(h('button', {
        type: 'button', class: 'fb-thumb' + (i === 0 ? ' is-active' : ''), 'data-index': String(i),
        'aria-pressed': String(i === 0), 'aria-label': label, title: label,
        onclick: function () { setIndex(i); }
      }, h('span', { class: 'mono', text: i === 0 ? 'C' : i === leaves.length - 1 ? 'B' : pad(i) })));
    });

    overlay.appendChild(h('header', { class: 'fb-head' },
      h('span', { class: 'bracket-label', text: '<BOOKLET>_' }),
      h('strong', { text: book.title || 'Field notes' }),
      h('span', { class: 'hand', text: '↳ tap a half, swipe, or use arrow keys' })
    ));
    overlay.appendChild(stage);
    overlay.appendChild(bar);
    overlay.appendChild(tools);
    overlay.appendChild(rail);
    document.body.appendChild(overlay);

    state.onKey = function (event) {
      if (event.key === 'Escape') { event.preventDefault(); closeViewer(); }
      else if (event.key === 'ArrowRight' || event.key === 'PageDown') { event.preventDefault(); turn(1); }
      else if (event.key === 'ArrowLeft' || event.key === 'PageUp') { event.preventDefault(); turn(-1); }
      else if (event.key === 'Home') { event.preventDefault(); setIndex(0); }
      else if (event.key === 'End') { event.preventDefault(); setIndex(leaves.length - 1); }
    };
    document.addEventListener('keydown', state.onKey);

    var pinch = null;
    stage.addEventListener('wheel', function (event) {
      event.preventDefault();
      state.zoom = clamp(state.zoom + (event.deltaY < 0 ? .1 : -.1), .7, 2.4);
      applyZoom();
    }, { passive: false });
    stage.addEventListener('pointerdown', function (event) {
      if (event.pointerType !== 'touch') return;
      var startX = event.clientX, startY = event.clientY, startTime = Date.now();
      function up(end) {
        stage.removeEventListener('pointerup', up);
        stage.removeEventListener('pointercancel', up);
        var dx = end.clientX - startX, dy = end.clientY - startY;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) turn(dx < 0 ? 1 : -1);
        else if (Math.abs(dx) + Math.abs(dy) < 12 && Date.now() - startTime < 400) {
          var half = end.target && end.target.closest ? end.target.closest('.fb-half') : null;
          if (half) turn(half.classList.contains('fb-half-left') ? -1 : 1);
        }
      }
      stage.addEventListener('pointerup', up);
      stage.addEventListener('pointercancel', up);
      pinch = capturePinch(stage, function (scale) {
        state.zoom = clamp(state.zoom * scale, .7, 2.4);
        applyZoom();
      }, pinch);
    });
    window.addEventListener('resize', updateSpread);
    state.onResize = updateSpread;
    renderViewer(false);
  }

  function capturePinch(stage, onScale, previous) {
    var points = [];
    function down(e) { points.push({ id: e.pointerId, x: e.clientX, y: e.clientY }); }
    function move(e) {
      var point = points.filter(function (p) { return p.id === e.pointerId; })[0];
      if (!point) return;
      point.x = e.clientX; point.y = e.clientY;
      if (points.length === 2) {
        var a = points[0], b = points[1];
        var dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist) onScale(dist / pinchDist);
        pinchDist = dist;
      }
    }
    function up(e) { points = points.filter(function (p) { return p.id !== e.pointerId; }); if (points.length < 2) pinchDist = 0; }
    var pinchDist = 0;
    if (previous && previous.detach) previous.detach();
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    return { detach: function () {
      stage.removeEventListener('pointerdown', down); stage.removeEventListener('pointermove', move);
      stage.removeEventListener('pointerup', up); stage.removeEventListener('pointercancel', up);
    } };
  }

  function updateSpread() {
    if (!state) return;
    state.spread = !window.matchMedia('(max-width: 720px) and (orientation: portrait)').matches;
    renderViewer(false);
  }

  /* ---------- Canvas rendering ---------- */

  function wrapText(ctx, text, maxWidth) {
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [], line = '';
    words.forEach(function (word) {
      var candidate = line ? line + ' ' + word : word;
      if (ctx.measureText(candidate).width > maxWidth && line) { lines.push(line); line = word; }
      else line = candidate;
    });
    if (line) lines.push(line);
    return lines;
  }

  function drawText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    var lines = wrapText(ctx, text, maxWidth).slice(0, maxLines || 99);
    lines.forEach(function (line, i) { ctx.fillText(line, x, y + i * lineHeight); });
    return lines.length;
  }

  function drawItems(ctx, page, w, h) {
    var list = PM.decor && PM.decor.items ? PM.decor.items(page) : [];
    return Promise.all(list.map(function (item) {
      return PM.decor.artDataUrl(item, page).then(function (src) {
        return new Promise(function (resolve) {
          if (!src) { resolve(); return; }
          var img = new Image();
          img.onload = function () {
            var size = item.type === 'shape' && String(item.ref).indexOf('tape-') === 0 ? 240 : 168;
            ctx.save();
            ctx.translate((item.x / 100) * w, (item.y / 100) * h);
            ctx.rotate((item.rot || 0) * Math.PI / 180);
            ctx.scale((item.scale || 1) * (item.flip || 1), item.scale || 1);
            ctx.globalAlpha = clamp(item.opacity == null ? 1 : item.opacity, 0, 1);
            var ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 1;
            var dw = ratio >= 1 ? size : size * ratio;
            var dh = ratio >= 1 ? size / ratio : size;
            ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
            if (item.postmarked) {
              ctx.globalAlpha = .75;
              ctx.strokeStyle = '#B3261E'; ctx.lineWidth = 3;
              ctx.beginPath(); ctx.arc(0, 0, size * .58, 0, Math.PI * 2); ctx.stroke();
              ctx.font = 'bold 13px monospace'; ctx.textAlign = 'center';
              ctx.fillStyle = '#B3261E'; ctx.fillText('POSTMARK · ' + (page.date || ''), 0, size * .7);
            }
            ctx.restore();
            resolve();
          };
          img.onerror = function () { resolve(); };
          img.src = src;
        });
      });
    }));
  }

  function renderLeaf(book, leaf, index, total) {
    var w = 900, h = 1200;
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    ctx.textBaseline = 'top';
    if (leaf.kind === 'cover') {
      var accent = book.accent || '#C23A08';
      ctx.fillStyle = book.texture === 'blueprint' ? '#204b71' : book.texture === 'terminal' ? '#13231a' : '#b99065';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = accent; ctx.fillRect(70, 88, 760, 16);
      ctx.fillStyle = book.texture === 'terminal' ? '#9dffb2' : '#fff6e6';
      ctx.font = 'bold 26px monospace'; ctx.fillText('POSTMARK · FIELD JOURNAL', 74, 140);
      ctx.font = 'bold 76px Georgia, serif';
      drawText(ctx, book.title || 'Field notes', 74, 270, 750, 92, 4);
      ctx.fillStyle = '#fff6e6'; ctx.fillRect(74, 590, 330, 6);
      ctx.font = 'italic 30px Georgia, serif'; ctx.fillText('↳ bound by hand', 74, 630);
      return coverStampData(book).then(function (src) {
        return new Promise(function (resolve) {
          if (!src) { resolve(canvas); return; }
          var img = new Image();
          img.onload = function () { ctx.globalAlpha = .86; ctx.drawImage(img, 520, 740, 300, 300); resolve(canvas); };
          img.onerror = function () { resolve(canvas); };
          img.src = src;
        });
      });
    }
    if (leaf.kind === 'back') {
      ctx.fillStyle = '#efe6d2'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(w / 2, h / 2 - 70, 190, 0, Math.PI * 2); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillStyle = '#1b1b1b';
      ctx.font = 'bold 42px Georgia, serif'; ctx.fillText('STAMPED WITH', w / 2, h / 2 - 120);
      ctx.fillText('POSTMARK', w / 2, h / 2 - 64);
      ctx.font = '22px monospace'; ctx.fillText((book.pages || []).length + ' ENTRIES', w / 2, h / 2 + 180);
      ctx.font = 'italic 22px Georgia, serif'; ctx.fillText('↳ the end of this run', w / 2, h / 2 + 230);
      return Promise.resolve(canvas);
    }
    var page = leaf.page || {};
    var def = page.mood ? moodDef(page.mood) : null;
    var ink = (def && def.ink) || '#1b1b1b';
    if (PM.decor && PM.decor.gradientPaper) PM.decor.gradientPaper(ctx, page.bg || '', w, h);
    else { ctx.fillStyle = (def && def.paper) || '#f5efe1'; ctx.fillRect(0, 0, w, h); }
    ctx.fillStyle = ink;
    ctx.font = '20px monospace';
    ctx.fillText(page.date || '', 64, 54);
    ctx.textAlign = 'right'; ctx.fillText(pad(index) + ' / ' + pad(Math.max(1, total - 2)), w - 64, 54);
    ctx.textAlign = 'left';
    ctx.font = 'bold 48px Georgia, serif';
    drawText(ctx, page.title || 'Untitled entry', 64, 110, w - 128, 58, 3);
    ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(64, 300); ctx.lineTo(w - 64, 300); ctx.stroke();
    ctx.font = '27px Georgia, serif'; ctx.fillStyle = ink;
    drawText(ctx, page.text || '— this page is still blank —', 64, 340, w - 128, 42, 17);
    var tags = [];
    if (page.mood) tags.push(moodTag(page.mood));
    var wtag = (page.weather || page.weatherIcon) ? weatherTag(page) : '';
    if (wtag) tags.push(wtag);
    if (tags.length) {
      ctx.font = 'bold 18px monospace'; ctx.fillStyle = ink;
      ctx.fillText(tags.join('  ·  '), 64, h - 58);
    }
    return drawItems(ctx, page, w, h).then(function () { return canvas; });
  }

  function saveBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function canvasPng(canvas) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) canvas.toBlob(function (blob) { resolve(blob); }, 'image/png');
      else resolve(null);
    });
  }

  function downloadPage(book, page) {
    if (!book) return Promise.resolve();
    var leaves = leavesOf(book);
    var index = (book.pages || []).indexOf(page);
    var leaf = index >= 0 ? leaves[index + 1] : (page && page.kind === 'cover' ? leaves[0] : null);
    if (!leaf) { toast('Open that page first.', { type: 'warn' }); return Promise.resolve(); }
    var notice = toast('Rendering page…', { duration: 30000 });
    return renderLeaf(book, leaf, index + 1, leaves.length).then(canvasPng).then(function (blob) {
      if (notice && notice.parentNode) notice.remove();
      if (!blob) { toast('Could not render that page.', { type: 'warn' }); return; }
      saveBlob(blob, safeName(book.title) + '-page-' + pad(index + 1) + '.png');
      toast('Page PNG saved ✓', { type: 'good' });
      if (PM.game && PM.game.award) PM.game.award('downloadFirst');
    }).catch(function () {
      if (notice && notice.parentNode) notice.remove();
      toast('Could not render that page.', { type: 'warn' });
    });
  }

  function print(book) {
    if (!book) return Promise.resolve();
    var notice = toast('Preparing print pages…', { duration: 30000 });
    var leaves = leavesOf(book);
    return Promise.all(leaves.map(function (leaf, i) { return renderLeaf(book, leaf, i, leaves.length); })).then(function (canvases) {
      if (notice && notice.parentNode) notice.remove();
      if (printHost && printHost.parentNode) printHost.parentNode.removeChild(printHost);
      printHost = h('div', { class: 'fb-print' });
      canvases.forEach(function (canvas) {
        var img = h('img', { src: canvas.toDataURL('image/png'), alt: 'Journal page' });
        printHost.appendChild(h('section', { class: 'fb-print-sheet' }, img));
      });
      document.body.appendChild(printHost);
      function cleanup() {
        window.removeEventListener('afterprint', cleanup);
        if (printHost && printHost.parentNode) printHost.parentNode.removeChild(printHost);
        printHost = null;
      }
      window.addEventListener('afterprint', cleanup);
      window.print();
      window.setTimeout(cleanup, 60000);
    }).catch(function () {
      if (notice && notice.parentNode) notice.remove();
      toast('Print could not be prepared.', { type: 'warn' });
    });
  }

  var EXPORT_JS = [
    '(function(){',
    'var pages=[].slice.call(document.querySelectorAll(".pg")),i=0,playing=null;',
    'function show(n){i=Math.max(0,Math.min(pages.length-1,n));pages.forEach(function(p,k){p.classList.toggle("on",k===i)});var c=document.getElementById("count");if(c)c.textContent=(i+1)+" / "+pages.length;}',
    'function turn(d){show(i+d)}',
    'document.addEventListener("keydown",function(e){if(e.key==="ArrowRight")turn(1);if(e.key==="ArrowLeft")turn(-1);if(e.key==="Escape")document.body.classList.remove("full");});',
    'document.addEventListener("click",function(e){var h=e.target.closest("[data-a]");if(!h)return;var a=h.getAttribute("data-a");if(a==="next")turn(1);if(a==="prev")turn(-1);if(a==="auto"){if(playing){clearInterval(playing);playing=null;h.textContent="AUTO"}else{playing=setInterval(function(){if(i<pages.length-1)turn(1);else{clearInterval(playing);playing=null}},2600);h.textContent="STOP"}}if(a==="full"){document.body.classList.toggle("full");if(document.body.classList.contains("full")&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen();}if(a==="print")window.print();});',
    'var z=1;document.addEventListener("wheel",function(e){z=Math.max(.7,Math.min(2.4,z+(e.deltaY<0?.1:-.1)));document.getElementById("stage").style.setProperty("--z",z)},{passive:true});',
    'show(0);',
    '})();'
  ].join('\n');

  var EXPORT_CSS = [
    '*{box-sizing:border-box}html,body{height:100%;margin:0}body{background:#0e0f12;color:#f2efe6;font-family:Georgia,serif;overflow:hidden}',
    '.wrap{height:100%;display:flex;flex-direction:column;padding:18px}.head{display:flex;align-items:baseline;gap:16px;padding:0 8px 12px}.head strong{font-size:20px}.head .hand{font-style:italic;opacity:.7}',
    '#stage{position:relative;flex:1;display:grid;place-items:center;perspective:1800px;overflow:hidden}#stage .pg{position:absolute;max-width:min(92vw,760px);max-height:80vh;width:auto;height:auto;box-shadow:0 24px 70px #000a;opacity:0;transform:rotateY(-90deg) scale(var(--z,1));transition:transform .58s cubic-bezier(.2,.7,.2,1),opacity .25s;pointer-events:none;background:#f5efe1}#stage .pg.on{opacity:1;transform:rotateY(0) scale(var(--z,1))}',
    '.bar{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;padding:12px}.bar button{background:#1a1c22;color:#f2efe6;border:1px solid #555b66;border-radius:4px;padding:10px 16px;font:600 13px monospace;cursor:pointer}.bar button:hover{border-color:#ff5b1f}',
    '@media (max-width:720px) and (orientation:portrait){#stage .pg{max-width:94vw;max-height:74vh}}',
    '@media print{body{background:#fff;color:#000;overflow:visible}.wrap{display:block;padding:0}.head,.bar{display:none}#stage{display:block;perspective:none;overflow:visible}#stage .pg{position:static;max-width:none;width:auto;height:auto;opacity:1!important;transform:none!important;box-shadow:none;page-break-after:always;margin:0 auto}#stage .pg:last-child{page-break-after:auto}}'
  ].join('\n');

  function download(book) {
    if (!book) return Promise.resolve();
    var leaves = leavesOf(book);
    var notice = toast('Rendering booklet 0/' + leaves.length + '…', { duration: 120000 });
    return Promise.all(leaves.map(function (leaf, i) {
      return renderLeaf(book, leaf, i, leaves.length).then(function (canvas) {
        if (notice) notice.textContent = 'Rendering booklet ' + (i + 1) + '/' + leaves.length + '…';
        return canvas.toDataURL('image/png');
      });
    })).then(function (images) {
      if (notice && notice.parentNode) notice.remove();
      var html = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(book.title || 'Field notes') + ' — POSTMARK flipbook</title><style>' + EXPORT_CSS + '</style></head><body><div class="wrap"><header class="head"><span>POSTMARK / BOOKLET</span><strong>' + esc(book.title || 'Field notes') + '</strong><span class="hand">↳ offline edition</span></header><main id="stage">' +
        images.map(function (src, i) { return '<img class="pg" alt="Page ' + (i + 1) + '" src="' + src + '">'; }).join('') +
        '</main><div class="bar"><button data-a="prev">← PREV</button><span id="count" class="mono"></span><button data-a="next">NEXT →</button><button data-a="auto">AUTO</button><button data-a="full">FULLSCREEN</button><button data-a="print">PRINT</button></div></div><script>' + EXPORT_JS + '<\/script></body></html>';
      var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      saveBlob(blob, safeName(book.title) + '-flipbook.html');
      toast('Flipbook saved — open it from Downloads ✓', { type: 'good', duration: 6000 });
      if (PM.game && PM.game.award) PM.game.award('downloadFirst');
    }).catch(function (error) {
      if (notice && notice.parentNode) notice.remove();
      toast('Flipbook export failed: ' + ((error && error.message) || 'unknown error'), { type: 'warn', duration: 6000 });
    });
  }

  PM.flipbook = { open: open, close: closeViewer, download: download, downloadPage: downloadPage, print: print, leavesOf: leavesOf, renderLeaf: renderLeaf };
})();
