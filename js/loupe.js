(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var active = null, seq = 0;
  var QUICK = [2, 4, 7, 10];
  var SOURCE_EDGE = 1800;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function fmt(v) { return (Math.round(v * 2) / 2) + 'x'; }

  function create(opts) {
    opts = opts || {};
    var source = opts.source || null;
    var image = opts.image || null;
    var blob = opts.blob || null;
    var settings = opts.settings || null;
    var label = opts.label || 'stamp';
    var ringId = 'pm-loupe-ring-' + (++seq);
    var zoom = 4, isOpen = false, awardChecked = false;
    var lens = null, glass = null, ringHit = null, controls = null, rangeInput = null, zoomLabel = null;
    var ringText = null, ticks = [], quickButtons = [];
    var sourceCanvas = null, preparing = null;
    var dragging = false, tracking = false, pointers = {}, pinch = null;
    var dragOffset = { x: 0, y: 0 }, raf = 0, centre = { x: 0, y: 0 };

    function field() {
      if (!source) return null;
      return source.querySelector('.postcard-stamp-img, img, canvas') || source;
    }
    function paperColour() {
      if (opts.paperColor) return opts.paperColor;
      try {
        return getComputedStyle(document.documentElement).getPropertyValue('--stamp-paper').trim() || '#EDE7D6';
      } catch (e) { return '#EDE7D6'; }
    }

    function imageFromUrl() {
      return new Promise(function (resolve) {
        if (!blob) { resolve(image); return; }
        var url = URL.createObjectURL(blob), img = new Image();
        img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
        img.src = url;
      });
    }
    function decodeSource() {
      if (!blob) return Promise.resolve(image);
      if (window.createImageBitmap) {
        try {
          return window.createImageBitmap(blob).catch(function () { return imageFromUrl(); });
        } catch (e) { /* fall through to image decode */ }
      }
      return imageFromUrl();
    }

    // Render once, at press resolution, and use that one canvas for both the
    // visible stamp and the lens. No re-render on zoom, drag or reopen.
    function prepare() {
      if (sourceCanvas) return Promise.resolve(sourceCanvas);
      if (preparing) return preparing;
      preparing = decodeSource().then(function (img) {
        if (!img) return null;
        var base = document.createElement('canvas');
        var w = img.naturalWidth || img.width || 1080;
        var ht = img.naturalHeight || img.height || 1080;
        base.width = w; base.height = ht;
        var bctx = base.getContext('2d');
        if (!bctx) return null;
        try { bctx.drawImage(img, 0, 0, w, ht); } catch (e) { return null; }
        var st = PM.stamp.settingsFor('mono-dither');
        if (settings) Object.keys(settings).forEach(function (k) { st[k] = settings[k]; });
        var c = document.createElement('canvas');
        c.width = SOURCE_EDGE; c.height = SOURCE_EDGE;
        PM.stamp.render(c, base, { settings: st, width: SOURCE_EDGE, height: SOURCE_EDGE });
        var node = field();
        if (node && node !== c && node.parentNode && source && document.contains(source)) {
          c.className = node.className;
          c.setAttribute('role', 'img');
          c.setAttribute('aria-label', label);
          node.parentNode.replaceChild(c, node);
        }
        sourceCanvas = c;
        refresh();
        return c;
      }).catch(function () { return null; });
      return preparing;
    }

    function requestDraw(x, y) {
      centre.x = x; centre.y = y;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        if (isOpen && glass) draw(centre.x, centre.y);
      });
    }
    function refresh() {
      if (!lens || !isOpen) return;
      var r = lens.getBoundingClientRect();
      requestDraw(r.left + r.width / 2, r.top + r.height / 2);
    }
    function draw(cx, cy) {
      if (!glass || !source || !isOpen) return;
      var f = field();
      if (!f) return;
      var rect = f.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      var cssDiameter = glass.getBoundingClientRect().width;
      if (cssDiameter < 1) cssDiameter = glass.clientWidth || 148;
      var dpr = Math.max(1, window.devicePixelRatio || 1);
      var lensPx = Math.max(1, Math.round(cssDiameter * dpr));
      if (glass.width !== lensPx) { glass.width = lensPx; glass.height = lensPx; }
      var ctx = glass.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, lensPx, lensPx);
      ctx.save();
      ctx.beginPath();
      ctx.arc(lensPx / 2, lensPx / 2, lensPx / 2, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = paperColour();
      ctx.fillRect(0, 0, lensPx, lensPx);
      if (sourceCanvas) {
        var u = (cx - rect.left) / rect.width;
        var v = (cy - rect.top) / rect.height;
        var ratioX = sourceCanvas.width / rect.width;
        var ratioY = sourceCanvas.height / rect.height;
        var sw = (cssDiameter / zoom) * ratioX;
        var sh = (cssDiameter / zoom) * ratioY;
        var sx = u * sourceCanvas.width - sw / 2;
        var sy = v * sourceCanvas.height - sh / 2;
        if (sw > 0 && sh > 0) {
          ctx.imageSmoothingEnabled = false;
          // Out-of-source parts of the rect stay paper colour; never clamp sx/sy.
          ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, lensPx, lensPx);
        }
      }
      ctx.restore();
    }

    function place(clientX, clientY) {
      if (!lens || !source) return;
      var host = source.getBoundingClientRect();
      var f = field();
      var fr = f.getBoundingClientRect();
      var size = lens.offsetWidth || 168, half = size / 2;
      var minL = fr.left - host.left, maxL = Math.max(minL, fr.right - host.left - size);
      var minT = fr.top - host.top, maxT = Math.max(minT, fr.bottom - host.top - size);
      lens.style.left = clamp(clientX - host.left - half, minL, maxL) + 'px';
      lens.style.top = clamp(clientY - host.top - half, minT, maxT) + 'px';
      refresh();
    }
    function syncZoom() {
      if (rangeInput) rangeInput.value = String(zoom);
      if (zoomLabel) zoomLabel.textContent = fmt(zoom);
      if (lens) {
        lens.setAttribute('data-zoom', fmt(zoom));
        lens.style.setProperty('--dial', (((zoom - 2) / 8) * 90).toFixed(1) + 'deg');
      }
      if (ringText) ringText.textContent = fmt(zoom) + ' MEASURING LOUPE | POSTMARK STAMP COLLECTION';
      ticks.forEach(function (t, i) { t.classList.toggle('is-on', (2 + i * 0.5) <= zoom); });
      quickButtons.forEach(function (b) {
        b.setAttribute('aria-pressed', String(Number(b.getAttribute('data-zoom')) === zoom));
      });
    }
    function setZoom(v) {
      var next = clamp(Math.round(v * 2) / 2, 2, 10);
      if (next === zoom) return;
      zoom = next;
      syncZoom();
      refresh();
    }

    function onDown(e) {
      if (!isOpen || !lens) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var fr = field().getBoundingClientRect();
      if (e.clientX < fr.left || e.clientX > fr.right || e.clientY < fr.top || e.clientY > fr.bottom) return;
      tracking = true;
      place(e.clientX, e.clientY);
      if (e.cancelable) e.preventDefault();
    }
    function onMove(e) {
      if (!isOpen || !lens) return;
      if (pointers[e.pointerId]) { pointers[e.pointerId].x = e.clientX; pointers[e.pointerId].y = e.clientY; }
      var pts = Object.keys(pointers);
      if (pinch && pts.length >= 2) {
        var a = pointers[pts[0]], b = pointers[pts[1]];
        var dist = Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y));
        setZoom(pinch.zoom * dist / Math.max(1, pinch.dist));
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (dragging) {
        var lr = lens.getBoundingClientRect(), half = lr.width / 2;
        place(e.clientX - dragOffset.x + half, e.clientY - dragOffset.y + half);
        if (e.cancelable) e.preventDefault();
        return;
      }
      if (tracking) {
        var fr = field().getBoundingClientRect();
        if (e.clientX >= fr.left && e.clientX <= fr.right && e.clientY >= fr.top && e.clientY <= fr.bottom) {
          place(e.clientX, e.clientY);
          if (e.cancelable) e.preventDefault();
        }
      }
    }
    function onUp(e) {
      delete pointers[e.pointerId];
      if (Object.keys(pointers).length < 2) pinch = null;
      dragging = false;
      tracking = false;
    }
    function onRingDown(e) {
      if (!isOpen || !lens) return;
      e.stopPropagation();
      e.preventDefault();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { ringHit.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
      var pts = Object.keys(pointers);
      if (pts.length === 2) {
        var a = pointers[pts[0]], b = pointers[pts[1]];
        pinch = {
          dist: Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y)),
          zoom: zoom
        };
        dragging = false;
      } else {
        var lr = lens.getBoundingClientRect();
        dragOffset = { x: e.clientX - lr.left, y: e.clientY - lr.top };
        dragging = true;
        tracking = false;
      }
    }
    function onWheel(e) {
      if (!isOpen) return;
      e.preventDefault(); e.stopPropagation();
      setZoom(zoom + (e.deltaY < 0 ? 0.5 : -0.5));
    }
    function stop(e) { e.stopPropagation(); }

    function build() {
      if (!source || lens) return;
      source.classList.add('has-loupe');
      lens = h('div', { class: 'loupe-lens', 'data-zoom': fmt(zoom), 'aria-hidden': 'true' });
      glass = h('canvas', { class: 'loupe-glass' });
      lens.appendChild(glass);
      var tickMarkup = '';
      for (var i = 0; i < 17; i++) {
        tickMarkup += '<line class="loupe-tick" x1="100" y1="4" x2="100" y2="' + (i % 2 ? 9 : 12) +
          '" transform="rotate(' + (i * 360 / 17) + ' 100 100)"/>';
      }
      lens.insertAdjacentHTML('beforeend',
        '<svg class="loupe-ring" viewBox="0 0 200 200" focusable="false" aria-hidden="true">' +
          '<defs><path id="' + ringId + '" d="M100,100 m-66,0 a66,66 0 1,1 132,0 a66,66 0 1,1 -132,0"/></defs>' +
          '<circle cx="100" cy="100" r="95" fill="none" stroke="currentColor" stroke-width="2" opacity=".5"/>' +
          '<circle cx="100" cy="100" r="84" fill="none" stroke="currentColor" stroke-width="1" opacity=".28"/>' +
          '<g class="loupe-ticks">' + tickMarkup + '</g>' +
          '<text class="loupe-ring-text"><textPath href="#' + ringId + '" startOffset="50%" text-anchor="middle">' +
            fmt(zoom) + ' MEASURING LOUPE | POSTMARK STAMP COLLECTION' +
          '</textPath></text>' +
          '<circle class="loupe-ring-hit" cx="100" cy="100" r="88" fill="none" stroke="transparent" stroke-width="26" pointer-events="stroke"/>' +
        '</svg>'
      );
      ticks = Array.prototype.slice.call(lens.querySelectorAll('.loupe-tick'));
      ringText = lens.querySelector('.loupe-ring-text textPath');
      ringHit = lens.querySelector('.loupe-ring-hit');
      zoomLabel = h('strong', { class: 'loupe-zoom mono', text: fmt(zoom) });
      rangeInput = h('input', {
        class: 'loupe-range', type: 'range', min: '2', max: '10', step: '0.5', value: String(zoom),
        'aria-label': 'Loupe magnification', oninput: function () { setZoom(Number(this.value) || 4); }
      });
      var quick = h('div', { class: 'loupe-quick', role: 'group', 'aria-label': 'Quick magnification' });
      QUICK.forEach(function (v) {
        var btn = h('button', {
          type: 'button', class: 'loupe-quick-btn mono', 'data-zoom': String(v),
          'aria-label': v + ' times magnification', 'aria-pressed': String(v === zoom),
          onclick: function () { setZoom(v); }
        }, fmt(v));
        quickButtons.push(btn);
        quick.appendChild(btn);
      });
      controls = h('div', { class: 'loupe-controls' },
        h('span', { class: 'eyebrow', text: 'Loupe' }),
        rangeInput,
        zoomLabel,
        quick,
        h('button', {
          type: 'button', class: 'btn btn-ghost loupe-hide', 'data-sound': 'pop',
          onclick: function () { close(); }
        }, 'Hide')
      );
      source.appendChild(lens);
      source.appendChild(controls);
      source.addEventListener('pointerdown', onDown);
      source.addEventListener('wheel', onWheel, { passive: false });
      glass.addEventListener('pointerdown', stop);
      ringHit.addEventListener('pointerdown', onRingDown);
      lens.addEventListener('wheel', onWheel, { passive: false });
      controls.addEventListener('wheel', stop, { passive: false });
      rangeInput.addEventListener('pointerdown', stop);
      rangeInput.addEventListener('touchstart', stop, { passive: true });
      rangeInput.addEventListener('mousedown', stop);
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', onUp);
      document.addEventListener('pointercancel', onUp);
      syncZoom();
      prepare();
      requestAnimationFrame(function () {
        if (!isOpen) return;
        var fr = field().getBoundingClientRect();
        place(fr.left + fr.width / 2, fr.top + fr.height / 2);
      });
    }

    function teardown() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (source) {
        source.classList.remove('has-loupe');
        source.removeEventListener('pointerdown', onDown);
        source.removeEventListener('wheel', onWheel);
      }
      if (lens) lens.removeEventListener('wheel', onWheel);
      if (glass) glass.removeEventListener('pointerdown', stop);
      if (ringHit) ringHit.removeEventListener('pointerdown', onRingDown);
      if (controls) controls.removeEventListener('wheel', stop);
      if (rangeInput) {
        rangeInput.removeEventListener('pointerdown', stop);
        rangeInput.removeEventListener('touchstart', stop);
        rangeInput.removeEventListener('mousedown', stop);
      }
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      [lens, controls].forEach(function (node) {
        if (node && node.parentNode) node.parentNode.removeChild(node);
      });
      lens = null; glass = null; ringHit = null; controls = null; rangeInput = null; zoomLabel = null;
      ringText = null; ticks = []; quickButtons = []; dragging = false; tracking = false;
      pointers = {}; pinch = null;
      if (active === api) active = null;
    }

    function open() {
      if (isOpen || !source) return;
      if (active && active !== api) active.close();
      active = api;
      isOpen = true;
      build();
      prepare();
      if (!awardChecked) {
        awardChecked = true;
        if (PM.game && PM.game.state().counters.loupe === 0) PM.game.award('loupe');
      }
    }
    function close() { if (!isOpen) return; isOpen = false; teardown(); }
    function toggle() { if (isOpen) close(); else open(); return isOpen; }
    function destroy() { close(); }
    function state() { return isOpen; }
    var api = {
      open: open, close: close, toggle: toggle, destroy: destroy,
      isOpen: state, prepare: prepare, label: label
    };
    return api;
  }

  PM.loupe = {
    create: create,
    toggle: function (opts) { var inst = create(opts); inst.toggle(); return inst; },
    close: function () { if (active) active.close(); },
    isOpen: function () { return !!active && active.isOpen(); }
  };
})();
