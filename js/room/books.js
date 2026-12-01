(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var B = PM.roomBooks = PM.roomBooks || {};
  var TYPES = (PM.config && PM.config.roomBookTypes) || [];

  function typeForBook(b) {
    if (!b) return TYPES[1] || TYPES[0];
    for (var i = 0; i < TYPES.length; i++) {
      if (b.roomType === TYPES[i].id || b.texture === TYPES[i].texture) return TYPES[i];
    }
    return TYPES[1] || TYPES[0];
  }
  function xp() { return (PM.game && PM.game.state().xp) || 0; }
  function unlocked(type) { return !type || xp() >= (type.minRank || 0); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function ease(v) { return v * v * (3 - 2 * v); }

  function canvasTexture(w, h, paint, track) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d');
    if (x) paint(x, w, h);
    var t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    if (t.encoding !== undefined && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    if (track) track(t);
    return t;
  }
  function spineTexture(title, type, stamp, track, onReady) {
    var cover = { leather: '#5A2B2B', kraft: '#B98B58', linen: '#D8D3C5', blueprint: '#123A63', pastel: '#FFE0EA', terminal: '#123B2A' }[type.texture] || '#B98B58';
    var ink = (type.texture === 'leather' || type.texture === 'blueprint' || type.texture === 'terminal') ? '#F2EFE6' : '#16181D';
    var texture = canvasTexture(160, 512, function (x) {
      x.fillStyle = cover; x.fillRect(0, 0, 160, 512);
      x.globalAlpha = 0.18; x.strokeStyle = ink; x.lineWidth = 2;
      for (var g = 12; g < 160; g += 14) { x.beginPath(); x.moveTo(g, 0); x.lineTo(g, 512); x.stroke(); }
      x.globalAlpha = 1;
      x.fillStyle = ink; x.fillRect(8, 12, 12, 488); x.fillRect(140, 12, 12, 488);
      x.save(); x.translate(80, 286); x.rotate(-Math.PI / 2);
      x.font = '700 30px "Pixelify Sans", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(title || 'UNTITLED').slice(0, 22), 0, 0, 430);
      x.restore();
      x.font = '600 15px "IBM Plex Mono", monospace'; x.textAlign = 'center';
      x.fillText(String(type.pages) + ' PP', 80, 484);
      x.strokeStyle = ink; x.lineWidth = 3; x.strokeRect(48, 20, 64, 64);
      x.font = '600 40px "Pixelify Sans", monospace'; x.fillText(stamp ? '✦' : '—', 80, 68);
    }, track);
    if (stamp && typeof onReady === 'function') onReady(texture);
    return texture;
  }
  function tagTexture(text, locked, track) {
    return canvasTexture(256, 72, function (x) {
      x.fillStyle = locked ? '#1A1A1A' : '#C6FF3D'; x.fillRect(0, 0, 256, 72);
      x.fillStyle = locked ? '#F2EFE6' : '#0E0F12';
      x.font = '700 26px "Pixelify Sans", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(text).slice(0, 18), 128, 38, 240);
    }, track);
  }
  function plusTexture(track) {
    return canvasTexture(128, 128, function (x) {
      x.clearRect(0, 0, 128, 128);
      x.strokeStyle = '#C6FF3D'; x.lineWidth = 6; x.setLineDash([12, 8]); x.strokeRect(10, 10, 108, 108);
      x.setLineDash([]); x.fillStyle = '#C6FF3D';
      x.font = '700 88px "Pixelify Sans", monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('+', 64, 64);
    }, track);
  }

  function build(ctx) {
    ctx = ctx || {};
    var root = new THREE.Group(), shelf = new THREE.Group(), picker = new THREE.Group();
    root.add(shelf, picker);
    picker.visible = false;
    var track = function (o) { if (ctx.track) ctx.track(o); return o; };
    var groupByBook = {}, pickState = null, pickQueued = false, glow = [], imageUrls = [];
    var onPickType = null, disposed = false;

    function mat(color, opts) {
      opts = opts || {};
      var m = new THREE.MeshStandardMaterial({
        color: color, roughness: opts.roughness == null ? 0.84 : opts.roughness,
        metalness: opts.metalness || 0, transparent: !!opts.transparent,
        opacity: opts.opacity == null ? 1 : opts.opacity
      });
      if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.intensity || 0.3; }
      if (opts.map) m.map = opts.map;
      return track(m);
    }
    function box(parent, w, h, d, x, y, z, material) {
      var mesh = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material);
      mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
      parent.add(mesh); return mesh;
    }

    // Wall-mounted shelves: chunky boards with visible brackets.
    var wood = mat('#8A613D', { roughness: 0.95 });
    var bracket = mat('#4A4A4A', { roughness: 0.7, metalness: 0.3 });
    [2.35, 3.75, 5.15].forEach(function (y) {
      box(root, 6.3, 0.18, 1.05, -4.25, y, -5.3, wood);
      box(root, 0.14, 0.5, 0.8, -6.9, y - 0.33, -5.18, bracket);
      box(root, 0.14, 0.5, 0.8, -1.6, y - 0.33, -5.18, bracket);
    });

    function makeBook(definition, options) {
      options = options || {};
      var type = definition.type || definition;
      var book = definition.book || null;
      var isLocked = options.locked || !unlocked(type);
      var title = book ? (book.title || 'UNTITLED') : type.name;
      var accent = (book && book.accent) || '#FF5B1F';
      var height = options.sample ? 1.15 : (type.id === 'pocket-notebook' ? 0.9 : 1.25 + (type.pages % 5) * 0.025);
      var thickness = options.sample ? 0.28 : 0.17 + (type.pages / 120) * 0.2;
      var depth = options.sample ? 0.78 : (type.id === 'pocket-notebook' ? 0.58 : 0.82);
      var colors = {
        'leather-bound': '#5A2B2B', 'pocket-notebook': '#B98B58', 'classic-hardcover': '#D8D3C5',
        'spiral-sketchbook': '#123A63', 'pastel-diary': '#FFE0EA', 'terminal-log': '#123B2A'
      };
      var coverColor = colors[type.id] || '#B98B58';
      var g = new THREE.Group();
      var coverMat = mat(coverColor, { roughness: type.id === 'leather-bound' ? 0.68 : 0.9 });
      var pagesMat = mat('#EDE7D6', { roughness: 1 });
      var spineTex = spineTexture(title, type, !!(book && book.cover), track, function (texture) {
        var url = book && ctx.coverImage ? ctx.coverImage(book) : '';
        if (!url) return;
        var img = new Image();
        img.onload = function () {
          if (disposed) return;
          try {
            var c = texture.image, x = c.getContext('2d');
            x.drawImage(img, 54, 26, 52, 52); texture.needsUpdate = true;
            imageUrls.push(url);
          } catch (e) { /* art is optional */ }
        };
        img.onerror = function () { /* keep generated mark */ };
        img.src = url;
      });
      var spineMat = mat('#FFFFFF', { map: spineTex, roughness: 0.8 });
      var body = box(g, thickness, height, depth, 0, 0, 0, coverMat);
      box(g, Math.max(0.06, thickness - 0.07), height - 0.1, depth - 0.08, 0.012, 0, 0, pagesMat);
      box(g, thickness * 0.42, height, depth + 0.02, -thickness / 2 + thickness * 0.2, 0, 0, coverMat);
      var spine = box(g, thickness + 0.04, height, 0.035, 0, 0, depth / 2 + 0.02, spineMat);
      spine.castShadow = false;
      var flap = new THREE.Group();
      flap.position.set(-thickness / 2, 0, 0);
      var flapMesh = box(flap, thickness + 0.03, height, depth * 0.9, thickness / 2, 0, depth * 0.46, coverMat);
      flapMesh.castShadow = false;
      g.add(flap);

      // Per-type silhouettes: each shelf shape reads differently at a glance.
      if (type.id === 'leather-bound') {
        [0.34, -0.34].forEach(function (dy) { box(g, thickness + 0.08, 0.07, depth + 0.05, 0, dy * height, 0, mat('#C6A15A', { metalness: 0.4, roughness: 0.6 })); });
      } else if (type.id === 'pocket-notebook') {
        box(g, 0.05, height + 0.04, depth + 0.04, 0.02, 0, 0, mat(accent, { roughness: 0.7 }));
      } else if (type.id === 'classic-hardcover') {
        box(g, 0.06, 0.07, depth + 0.06, 0, height / 2 - 0.08, 0, mat(accent, { roughness: 0.8 }));
      } else if (type.id === 'spiral-sketchbook') {
        var coilMat = mat('#B9BEC4', { roughness: 0.4, metalness: 0.65 });
        for (var s = -4; s <= 4; s++) {
          var coil = new THREE.Mesh(track(new THREE.TorusGeometry(0.07, 0.018, 5, 8)), coilMat);
          coil.position.set(-thickness / 2 - 0.06, s * height / 10, depth * 0.1);
          coil.rotation.y = Math.PI / 2; g.add(coil);
        }
      } else if (type.id === 'pastel-diary') {
        var dot = new THREE.Mesh(track(new THREE.CircleGeometry(0.14, 8)), mat('#FF8FB8', { roughness: 0.9 }));
        dot.position.set(0, height * 0.25, depth / 2 + 0.05); g.add(dot);
      } else if (type.id === 'terminal-log') {
        var screen = box(g, thickness + 0.02, 0.2, 0.08, 0, height * 0.28, depth / 2 + 0.05,
          mat('#6BFF8A', { emissive: '#6BFF8A', intensity: 0.6 }));
        screen.castShadow = false;
      }
      if (isLocked) {
        var tag = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.18)),
          new THREE.MeshBasicMaterial({ map: tagTexture('LOCK ' + (type.minRank || 0) + ' XP', true, track), transparent: true, depthWrite: false }));
        track(tag.material);
        tag.position.set(0, -height / 2 - 0.18, depth / 2 + 0.04);
        g.add(tag);
      }
      g.userData.bookId = book ? book.id : null;
      g.userData.typeId = type.id;
      g.userData.flap = flap;
      g.userData.height = height;
      return g;
    }

    function addInteractive(object, label, action, sound) {
      if (ctx.addInteractive) ctx.addInteractive({ object: object, label: label, action: action, sound: sound || 'bookSlide' });
    }
    function clearGroup(group) {
      while (group.children.length) {
        var child = group.children[0];
        if (ctx.removeInteractive) ctx.removeInteractive(child);
        if (PM.gl && PM.gl.disposeObject) PM.gl.disposeObject(child);
        group.remove(child);
      }
      glow = [];
    }
    function placeBooks(books) {
      if (disposed) return;
      clearGroup(shelf);
      groupByBook = {};
      var rowSizes = [0, 0, 0], placed = 0, maxPerRow = 7;
      (books || []).forEach(function (b) {
        var type = typeForBook(b), row = Math.min(2, Math.floor(placed / maxPerRow));
        var idx = rowSizes[row]++; placed++;
        var g = makeBook({ book: b, type: type });
        g.position.set(-6.6 + idx * 0.72, [2.35, 3.75, 5.15][row] + 0.1 + g.userData.height / 2, -5.18);
        g.rotation.z = ((idx % 3) - 1) * 0.015;
        shelf.add(g);
        groupByBook[b.id] = g;
        addInteractive(g, (b.title || 'Untitled') + ' · ' + type.name, function () {
          if (ctx.onBook) ctx.onBook(b.id);
        }, 'bookSlide');
      });
      var slot = new THREE.Group();
      var slotMat = new THREE.MeshBasicMaterial({ map: plusTexture(track), transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
      track(slotMat);
      var plus = new THREE.Mesh(track(new THREE.PlaneGeometry(0.85, 0.85)), slotMat);
      plus.position.set(0, 0, 0.48); slot.add(plus);
      box(slot, 0.9, 1.2, 0.9, 0, 0, 0, mat('#2A3A2D', { emissive: '#C6FF3D', intensity: 0.22 }));
      slot.position.set(-6.6 + Math.min(rowSizes[0], maxPerRow) * 0.72, [2.35, 3.75, 5.15][Math.min(2, Math.floor(placed / maxPerRow))] + 0.72, -5.18);
      shelf.add(slot);
      glow.push(slotMat);
      addInteractive(slot, 'NEW BOOK · BIND ONE', function () {
        if (ctx.onNewBook) ctx.onNewBook();
      }, 'chime');
    }
    function showTypes(callback) {
      onPickType = callback || null;
      clearGroup(shelf);
      picker.visible = true;
      clearGroup(picker);
      TYPES.forEach(function (type, i) {
        var sample = makeBook({ type: type }, { sample: true });
        sample.rotation.y = -0.12;
        sample.position.set(-5.6 + (i % 3) * 2.3, 4.75 - Math.floor(i / 3) * 1.65, -5.05);
        picker.add(sample);
        addInteractive(sample, type.name + ' · ' + type.pages + ' PAGES' + (unlocked(type) ? '' : ' · LOCKED'), function () {
          if (!unlocked(type)) {
            if (PM.ui) PM.ui.toast(type.name + ' unlocks at ' + type.minRank + ' XP.', { type: 'warn' });
            if (PM.sound) PM.sound.play('error');
            return;
          }
          picker.visible = false; placeBooks(ctx.books ? ctx.books() : []);
          if (onPickType) onPickType(type);
        }, 'click');
      });
    }
    function hideTypes() {
      picker.visible = false;
      placeBooks(ctx.books ? ctx.books() : []);
    }

    function pick(id) {
      var g = groupByBook[id];
      if (!g) return Promise.resolve(false);
      var from = { p: g.position.clone(), r: g.rotation.clone(), flap: g.userData.flap.rotation.y };
      pickState = { group: g, from: from, t: 0, mode: 'pick', resolve: null };
      pickQueued = false;
      return new Promise(function (resolve) { pickState.resolve = resolve; });
    }
    function unpick() {
      if (!pickState) return Promise.resolve(false);
      if (pickState.mode === 'pick') { pickQueued = true; return Promise.resolve(true); }
      if (pickState.mode !== 'done') return Promise.resolve(false);
      pickState.mode = 'back'; pickState.t = 0;
      var g = pickState.group;
      if (g.userData.flap) g.userData.flap.rotation.y = 0;
      return Promise.resolve(true);
    }
    function update(dt, time) {
      var pulse = 0.15 + Math.sin(time * 2.4) * 0.08;
      glow.forEach(function (m) { m.opacity = clamp(pulse + 0.42, 0, 1); });
      if (!pickState) return;
      var speed = pickState.mode === 'back' ? 1.7 : 1.05;
      pickState.t = Math.min(1, pickState.t + dt * speed);
      var f = ease(pickState.t), g = pickState.group, from = pickState.from;
      var target = pickState.mode === 'back' ? from.p : new THREE.Vector3(0.1, 2.55, 0.9);
      var arc = pickState.mode === 'back' ? 0 : Math.sin(Math.PI * f) * 1.35;
      g.position.lerpVectors(from.p, target, f);
      g.position.y += arc;
      var rotY = pickState.mode === 'back' ? from.r.y : -0.42;
      var rotX = pickState.mode === 'back' ? from.r.x : -1.12;
      g.rotation.set(from.r.x + (rotX - from.r.x) * f, from.r.y + (rotY - from.r.y) * f, from.r.z * (1 - f));
      if (g.userData.flap && pickState.mode === 'pick') g.userData.flap.rotation.y = -Math.max(0, (f - 0.48) / 0.52) * 1.25;
      if (pickState.t >= 1) {
        if (pickState.mode === 'pick') {
          pickState.mode = 'done';
          if (pickState.resolve) pickState.resolve(true);
          if (pickQueued) { pickQueued = false; unpick(); }
        }
        else {
          g.position.copy(from.p); g.rotation.copy(from.r);
          if (g.userData.flap) g.userData.flap.rotation.y = 0;
          pickState = null;
        }
      }
    }
    function setMood(values) {
      if (!values) return;
      glow.forEach(function (m) {
        var c = values.accent2 || values.particleColor;
        if (c) m.color.set(c && c.isColor ? c : new THREE.Color(c));
      });
    }
    function dispose() {
      disposed = true;
      imageUrls.forEach(function (url) { try { URL.revokeObjectURL(url); } catch (e) {} });
      imageUrls = [];
      if (PM.gl && PM.gl.disposeObject) PM.gl.disposeObject(root);
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    placeBooks(ctx.books ? ctx.books() : []);
    return {
      group: root, refresh: placeBooks, showTypes: showTypes, hideTypes: hideTypes,
      pick: pick, unpick: unpick, update: update, setMood: setMood, dispose: dispose,
      typeForBook: typeForBook
    };
  }

  B.types = function () { return TYPES.slice(); };
  B.typeForBook = typeForBook;
  B.build = build;
})();
