(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var T = PM.typewriter3d = PM.typewriter3d || {};
  var COLS = 54, ROWS = 30, CELL_W = 12, CELL_H = 14;

  // 5x7 bitmap glyphs. Lowercase, accents and emoji map to a readable base
  // glyph here while the original character is always kept in the text model.
  var GLYPHS = {
    'A': '01110,10001,10001,11111,10001,10001,10001',
    'B': '11110,10001,10001,11110,10001,10001,11110',
    'C': '01111,10000,10000,10000,10000,10000,01111',
    'D': '11110,10001,10001,10001,10001,10001,11110',
    'E': '11111,10000,10000,11110,10000,10000,11111',
    'F': '11111,10000,10000,11110,10000,10000,10000',
    'G': '01111,10000,10000,10111,10001,10001,01111',
    'H': '10001,10001,10001,11111,10001,10001,10001',
    'I': '11111,00100,00100,00100,00100,00100,11111',
    'J': '00111,00010,00010,00010,00010,10010,01100',
    'K': '10001,10010,10100,11000,10100,10010,10001',
    'L': '10000,10000,10000,10000,10000,10000,11111',
    'M': '10001,11011,10101,10101,10001,10001,10001',
    'N': '10001,11001,10101,10011,10001,10001,10001',
    'O': '01110,10001,10001,10001,10001,10001,01110',
    'P': '11110,10001,10001,11110,10000,10000,10000',
    'Q': '01110,10001,10001,10001,10101,10010,01101',
    'R': '11110,10001,10001,11110,10100,10010,10001',
    'S': '01111,10000,10000,01110,00001,00001,11110',
    'T': '11111,00100,00100,00100,00100,00100,00100',
    'U': '10001,10001,10001,10001,10001,10001,01110',
    'V': '10001,10001,10001,10001,10001,01010,00100',
    'W': '10001,10001,10001,10101,10101,11011,10001',
    'X': '10001,10001,01010,00100,01010,10001,10001',
    'Y': '10001,10001,01010,00100,00100,00100,00100',
    'Z': '11111,00001,00010,00100,01000,10000,11111',
    '0': '01110,10001,10011,10101,11001,10001,01110',
    '1': '00100,01100,00100,00100,00100,00100,01110',
    '2': '01110,10001,00001,00010,00100,01000,11111',
    '3': '11110,00001,00001,01110,00001,00001,11110',
    '4': '00010,00110,01010,10010,11111,00010,00010',
    '5': '11111,10000,11110,00001,00001,10001,01110',
    '6': '00110,01000,10000,11110,10001,10001,01110',
    '7': '11111,00001,00010,00100,01000,01000,01000',
    '8': '01110,10001,10001,01110,10001,10001,01110',
    '9': '01110,10001,10001,01111,00001,00010,01100',
    ' ': '00000,00000,00000,00000,00000,00000,00000',
    '.': '00000,00000,00000,00000,00000,01100,01100',
    ',': '00000,00000,00000,00000,01100,00100,01000',
    ':': '00000,01100,01100,00000,01100,01100,00000',
    ';': '00000,01100,01100,00000,01100,00100,01000',
    '!': '00100,00100,00100,00100,00100,00000,00100',
    '?': '01110,10001,00001,00010,00100,00000,00100',
    "'": '00100,00100,01000,00000,00000,00000,00000',
    '"': '01010,01010,00000,00000,00000,00000,00000',
    '-': '00000,00000,00000,11111,00000,00000,00000',
    '_': '00000,00000,00000,00000,00000,00000,11111',
    '/': '00001,00010,00010,00100,01000,01000,10000',
    '\\': '10000,01000,01000,00100,00010,00010,00001',
    '(': '00010,00100,01000,01000,01000,00100,00010',
    ')': '01000,00100,00010,00010,00010,00100,01000',
    '&': '01100,10010,10100,01000,10101,10010,01101',
    '@': '01110,10001,10111,10101,10111,10000,01110',
    '#': '01010,01010,11111,01010,11111,01010,01010',
    '*': '00000,10101,01110,11111,01110,10101,00000',
    '+': '00000,00100,00100,11111,00100,00100,00000',
    '=': '00000,00000,11111,00000,11111,00000,00000',
    '%': '11001,11010,00010,00100,01000,01011,10011',
    '$': '00100,01111,10100,01110,00101,11110,00100',
    '<': '00010,00100,01000,10000,01000,00100,00010',
    '>': '01000,00100,00010,00001,00010,00100,01000',
    '[': '01110,01000,01000,01000,01000,01000,01110',
    ']': '01110,00010,00010,00010,00010,00010,01110',
    '{': '00110,00100,00100,01100,00100,00100,00110',
    '}': '01100,00100,00100,00110,00100,00100,01100',
    '|': '00100,00100,00100,00100,00100,00100,00100',
    '~': '00000,00000,01001,10110,00000,00000,00000'
  };
  var THEMES = {
    cream: { paper: '#F4EBCF', ink: '#252015', rule: '#B3261E', grid: null },
    blueprint: { paper: '#17466F', ink: '#DCEEFF', rule: '#8FD3FF', grid: '#6E9FC9' },
    carbon: { paper: '#2B2A2A', ink: '#D8D3C5', rule: '#9A8F7A', grid: '#4B4947' }
  };
  function glyphFor(ch) {
    var c = String(ch || ' ');
    if (GLYPHS[c]) return GLYPHS[c];
    var upper = c.toUpperCase();
    if (GLYPHS[upper]) return GLYPHS[upper];
    if (/^[A-Za-z\u00C0-\u024F]$/.test(c)) {
      var base = c.normalize ? c.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : c;
      if (GLYPHS[base.toUpperCase()]) return GLYPHS[base.toUpperCase()];
    }
    return null;
  }
  function drawGlyph(x, ch, cx, cy, scale, color) {
    var g = glyphFor(ch);
    x.fillStyle = color;
    if (!g) {
      // Emoji and unknown symbols become a small bordered placeholder on the
      // sheet; the actual character stays intact in the text model / SR mirror.
      x.strokeStyle = color; x.lineWidth = 1;
      x.strokeRect(cx + 1, cy + 2, 7 * scale, 7 * scale);
      x.fillRect(cx + 3 * scale, cy + 4 * scale, scale, scale);
      return;
    }
    var rows = g.split(',');
    for (var y = 0; y < 7; y++) {
      var bits = rows[y] || '';
      for (var i = 0; i < 5; i++) if (bits.charAt(i) === '1') x.fillRect(cx + i * scale, cy + y * scale, scale, scale);
    }
  }

  function build(ctx) {
    ctx = ctx || {};
    var root = new THREE.Group();
    root.position.set(1.42, 2.37, 1.18);
    var track = function (o) { if (ctx.track) ctx.track(o); return o; };
    var keys = [], typebars = [], queue = [], animations = [];
    var lines = [''], col = 0, shift = false, autoReturn = true, soundOn = true;
    var themeName = 'cream', theme = THEMES.cream, paperTexture, paperCanvas, paperMat;
    var carriage = new THREE.Group(), keyGroup = new THREE.Group(), barGroup = new THREE.Group();
    var ribbon = null, lever = null, bell = null, platen = null, explode = false, mode = 'write';
    var clock = 0, tick = 0, reduce = false;

    function mat(color, opts) {
      opts = opts || {};
      var m = new THREE.MeshStandardMaterial({
        color: color, roughness: opts.roughness == null ? 0.66 : opts.roughness,
        metalness: opts.metalness || 0.12, emissive: opts.emissive || '#000000',
        emissiveIntensity: opts.intensity || 0
      });
      return track(m);
    }
    function box(parent, w, h, d, x, y, z, material, rot) {
      var m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material);
      m.position.set(x, y, z);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    }
    function cyl(parent, rt, rb, h, x, y, z, material, seg, rot) {
      var m = new THREE.Mesh(track(new THREE.CylinderGeometry(rt, rb, h, seg || 12)), material);
      m.position.set(x, y, z);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      m.castShadow = true; parent.add(m); return m;
    }
    function labelTexture(text) {
      var c = document.createElement('canvas'); c.width = 64; c.height = 64;
      var x = c.getContext('2d');
      if (x) {
        x.fillStyle = '#F4EBCF'; x.fillRect(0, 0, 64, 64);
        x.fillStyle = '#16181D'; x.font = '700 34px "Pixelify Sans", monospace';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(String(text || '').slice(0, 3), 32, 34);
      }
      var tex = new THREE.CanvasTexture(c); tex.needsUpdate = true; return track(tex);
    }

    var metal = mat('#3A3B3D', { roughness: 0.56, metalness: 0.52 });
    var dark = mat('#17191C', { roughness: 0.7 });
    var chrome = mat('#B9BEC4', { roughness: 0.34, metalness: 0.72 });
    var rubber = mat('#0E0F12', { roughness: 0.9 });
    var accent = mat('#B3261E', { roughness: 0.62 });

    box(root, 2.45, 0.26, 1.42, 0, 0.15, 0, metal);
    box(root, 2.24, 0.1, 1.2, 0, 0.31, 0, dark);
    [-0.98, 0.98].forEach(function (x) {
      [-0.5, 0.5].forEach(function (z) { cyl(root, 0.13, 0.16, 0.12, x, 0.02, z, rubber, 10); });
    });

    // Spools and ribbon sit behind the key bank.
    [-0.78, 0.78].forEach(function (x) {
      var spool = cyl(root, 0.32, 0.32, 0.12, x, 0.52, -0.42, metal, 16, [Math.PI / 2, 0, 0]);
      cyl(root, 0.17, 0.17, 0.14, x, 0.52, -0.42, accent, 12, [Math.PI / 2, 0, 0]);
      spool.userData.spin = 1;
    });
    ribbon = box(root, 1.6, 0.06, 0.1, 0, 0.58, -0.32, mat('#5C1D1B', { roughness: 0.8 }));

    root.add(carriage);
    platen = cyl(carriage, 0.2, 0.2, 2.2, 0, 0.76, -0.36, rubber, 18, [0, 0, Math.PI / 2]);
    cyl(carriage, 0.1, 0.1, 2.42, 0, 0.76, -0.36, chrome, 12, [0, 0, Math.PI / 2]);
    [-1.12, 1.12].forEach(function (x) { cyl(carriage, 0.24, 0.24, 0.1, x, 0.76, -0.36, chrome, 12, [0, 0, Math.PI / 2]); });
    box(carriage, 2.2, 0.12, 0.14, 0, 0.53, -0.14, metal);
    box(carriage, 0.06, 0.32, 0.08, -0.84, 0.7, -0.12, accent);
    box(carriage, 0.06, 0.32, 0.08, 0.84, 0.7, -0.12, accent);

    paperCanvas = document.createElement('canvas');
    paperCanvas.width = COLS * CELL_W; paperCanvas.height = ROWS * CELL_H;
    if (track) track({ dispose: function () {} }); // keeps canvas lifecycle with the scene
    paperTexture = new THREE.CanvasTexture(paperCanvas);
    track(paperTexture);
    paperMat = new THREE.MeshStandardMaterial({ map: paperTexture, roughness: 0.96, side: THREE.DoubleSide });
    track(paperMat);
    var paper = new THREE.Mesh(track(new THREE.PlaneGeometry(1.62, 1.98)), paperMat);
    paper.position.set(0, 1.7, -0.43);
    paper.rotation.x = -0.08;
    paper.castShadow = true;
    carriage.add(paper);
    box(carriage, 1.68, 0.05, 0.05, 0, 0.9, -0.4, chrome);

    lever = new THREE.Group(); lever.position.set(1.28, 0.48, -0.2); root.add(lever);
    cyl(lever, 0.05, 0.05, 0.72, 0, 0.32, 0, chrome, 8, [0, 0, -0.28]);
    cyl(lever, 0.11, 0.11, 0.14, -0.1, 0.66, 0, rubber, 10, [0, 0, Math.PI / 2]);
    bell = cyl(root, 0.14, 0.16, 0.12, -1.18, 0.48, -0.24, chrome, 12, [Math.PI / 2, 0, 0]);

    // Four staggered key rows with real cap travel and attached typebars.
    var rows = [
      '1234567890',
      'QWERTYUIOP',
      'ASDFGHJKL',
      'ZXCVBNM'
    ];
    rows.forEach(function (row, r) {
      row.split('').forEach(function (ch, i) {
        var x = (i - (row.length - 1) / 2) * 0.205;
        var z = 0.02 + r * 0.245;
        var key = new THREE.Group(); key.position.set(x, 0.34, z); keyGroup.add(key);
        cyl(key, 0.082, 0.09, 0.11, 0, 0.06, 0, dark, 10);
        var cap = cyl(key, 0.086, 0.086, 0.035, 0, 0.13, 0, mat('#EDE7D6'), 10);
        var labelMat = new THREE.MeshBasicMaterial({ map: labelTexture(ch), transparent: true, depthWrite: false });
        track(labelMat);
        var label = new THREE.Mesh(track(new THREE.PlaneGeometry(0.13, 0.13)), labelMat);
        label.position.set(0, 0.151, 0); label.rotation.x = -Math.PI / 2; key.add(label);
        keys.push({ char: ch, object: key, cap: cap, baseY: 0.34, travel: 0 });
        var bar = box(barGroup, 0.035, 0.64, 0.025, x * 0.62, 0.42, -0.24 + r * 0.03, chrome);
        bar.rotation.x = -0.5 + r * 0.08;
        typebars.push({ object: bar, base: bar.rotation.x, hit: 0 });
      });
    });
    ['SPACE', 'SHIFT', 'ENTER', 'BACK'].forEach(function (label, i) {
      var x = -0.78 + i * 0.52;
      var key = new THREE.Group(); key.position.set(x, 0.34, 0.96); keyGroup.add(key);
      box(key, 0.42, 0.12, 0.19, 0, 0.09, 0, dark);
      keys.push({ char: label, object: key, baseY: 0.34, travel: 0 });
    });
    root.add(keyGroup, barGroup);
    box(root, 2.3, 0.08, 0.16, 0, 0.36, 1.08, accent);

    if (ctx.addInteractive) {
      ctx.addInteractive({ object: root, label: 'TYPEWRITER · OPEN WRITING', sound: 'key', action: function () {
        if (typeof ctx.onTypewriter === 'function') { ctx.onTypewriter(); return; }
        if (PM.sound) PM.sound.play('key');
        enqueue({ type: 'char', ch: 'X' });
      } });
    }

    function redraw() {
      if (!paperCanvas) return;
      var x = paperCanvas.getContext('2d');
      if (!x) return;
      x.fillStyle = theme.paper; x.fillRect(0, 0, paperCanvas.width, paperCanvas.height);
      if (theme.grid) {
        x.strokeStyle = theme.grid; x.lineWidth = 1; x.globalAlpha = 0.45;
        for (var gx = 0; gx <= paperCanvas.width; gx += CELL_W * 6) {
          x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, paperCanvas.height); x.stroke();
        }
        for (var gy = 0; gy <= paperCanvas.height; gy += CELL_H * 6) {
          x.beginPath(); x.moveTo(0, gy); x.lineTo(paperCanvas.width, gy); x.stroke();
        }
        x.globalAlpha = 1;
      }
      x.fillStyle = theme.rule; x.fillRect(CELL_W * 3, 0, 2, paperCanvas.height);
      for (var li = 0; li < ROWS; li++) {
        var chars = Array.from(lines[li] || '');
        for (var ci = 0; ci < Math.min(COLS, chars.length); ci++) {
          drawGlyph(x, chars[ci], CELL_W * (5 + ci) + 2, CELL_H * li + 3, 2, theme.ink);
        }
      }
      if (paperTexture) paperTexture.needsUpdate = true;
    }
    function text() { return lines.join('\n').replace(/\n+$/, ''); }
    function setText(value) {
      var raw = String(value || '');
      var out = [''];
      Array.from(raw).forEach(function (ch) {
        if (ch === '\n') { if (out.length < ROWS) out.push(''); return; }
        var cur = out[out.length - 1];
        if (Array.from(cur).length >= COLS) {
          if (out.length < ROWS) out.push('');
          cur = out[out.length - 1];
        }
        out[out.length - 1] = cur + ch;
      });
      lines = out; col = Array.from(lines[lines.length - 1] || '').length;
      redraw();
      return text();
    }
    function setPaper(name) {
      themeName = THEMES[name] ? name : 'cream';
      theme = THEMES[themeName];
      if (paperMat) paperMat.color.set('#FFFFFF');
      redraw();
      return themeName;
    }
    function play(name) { if (soundOn && PM.sound && PM.sound.play) PM.sound.play(name); }
    function hitKey(label) {
      var found = null;
      for (var i = 0; i < keys.length; i++) if (keys[i].char === label) { found = keys[i]; break; }
      if (!found) return;
      found.travel = 1;
      var bar = typebars[i % typebars.length];
      if (bar) bar.hit = 1;
    }
    function carriageStep() {
      animations.push({ kind: 'carriage', t: 0, dir: -1 });
      carriage.position.x = Math.max(-0.34, carriage.position.x - 0.028);
    }
    function bellRing() {
      play('ding');
      animations.push({ kind: 'bell', t: 0 });
    }
    function newline() {
      if (lines.length >= ROWS) lines.shift();
      lines.push(''); col = 0;
      carriage.position.x = 0;
      animations.push({ kind: 'return', t: 0 });
      play('page');
      redraw();
    }
    function typeChar(ch) {
      if (ch === '\n') { newline(); return; }
      if (ch === '\b') { backspace(); return; }
      var chars = Array.from(String(ch));
      var glyph = chars.length ? chars[0] : '';
      if (!glyph) return;
      if (col >= COLS) { bellRing(); newline(); }
      var current = lines[lines.length - 1] || '';
      lines[lines.length - 1] = current + glyph;
      col = Array.from(lines[lines.length - 1]).length;
      if (col >= COLS && autoReturn) { bellRing(); newline(); }
      carriageStep();
      hitKey(glyph.toUpperCase());
      play('key');
      redraw();
    }
    function backspace() {
      var current = lines[lines.length - 1] || '';
      var chars = Array.from(current);
      if (chars.length) {
        chars.pop();
        lines[lines.length - 1] = chars.join('');
        col = chars.length;
        carriage.position.x = Math.min(0, carriage.position.x + 0.056);
        hitKey('BACK');
        play('drawer');
        redraw();
      } else if (lines.length > 1) {
        lines.pop();
        var prev = lines[lines.length - 1] || '';
        col = Array.from(prev).length;
        redraw();
      }
    }
    function enqueue(action) {
      if (!action) return;
      queue.push(action);
      if (queue.length > 400) queue.splice(0, queue.length - 400);
    }
    function flush() {
      var guard = 0;
      while (queue.length && guard++ < 24) {
        var a = queue.shift();
        if (a.type === 'char') typeChar(a.ch);
        else if (a.type === 'newline') newline();
        else if (a.type === 'return') { carriage.position.x = 0; animations.push({ kind: 'return', t: 0 }); bellRing(); }
        else if (a.type === 'backspace') backspace();
        else if (a.type === 'bell') bellRing();
        else if (a.type === 'shift') { shift = !shift; hitKey('SHIFT'); play('click'); }
      }
    }
    function update(dt, time, isReduced) {
      reduce = !!isReduced;
      clock += dt;
      tick += dt;
      if (!reduce && tick >= 0.04) { tick -= 0.04; flush(); }
      else if (reduce && queue.length) flush();
      keys.forEach(function (k) {
        k.travel = Math.max(0, k.travel - dt * 6.5);
        k.object.position.y = k.baseY - k.travel * 0.055;
      });
      typebars.forEach(function (b) {
        b.hit = Math.max(0, b.hit - dt * 5.4);
        b.object.rotation.x = b.base - Math.sin(b.hit * Math.PI) * 0.42;
      });
      for (var i = animations.length - 1; i >= 0; i--) {
        var a = animations[i]; a.t += dt;
        if (a.kind === 'return' && !reduce) carriage.rotation.z = Math.sin(Math.min(1, a.t / 0.42) * Math.PI) * -0.03;
        if (a.kind === 'bell' && !reduce) bell.scale.setScalar(1 + Math.sin(Math.min(1, a.t / 0.3) * Math.PI) * 0.18);
        if (a.t > 0.44) {
          if (a.kind === 'return') carriage.rotation.z = 0;
          if (a.kind === 'bell') bell.scale.setScalar(1);
          animations.splice(i, 1);
        }
      }
      if (!reduce && ribbon) ribbon.material.emissiveIntensity = 0.05 + Math.sin(clock * 2) * 0.02;
    }
    function setMode(next) {
      mode = next || 'write';
      paper.visible = mode !== 'mechanism';
      barGroup.visible = mode !== 'write' || explode;
    }
    function setExploded(on) {
      explode = !!on;
      var partsList = [carriage, keyGroup, barGroup, lever];
      partsList.forEach(function (part, i) {
        var a = i / partsList.length * Math.PI * 2;
        part.position.x = explode ? Math.cos(a) * 0.62 : 0;
        part.position.y = explode ? (i === 0 ? 0.5 : 0.15) : 0;
        part.position.z = explode ? Math.sin(a) * 0.5 : (part === carriage ? 0 : 0);
      });
      if (mode !== 'mechanism') barGroup.visible = explode;
    }
    function setMood(values) {
      if (!values) return;
      try {
        var c = values.accent2 || values.particleColor || '#C6FF3D';
        accent.color.set(c && c.isColor ? c : new THREE.Color(c));
      } catch (e) {}
    }
    function dispose() {
      queue = []; animations = []; keys = []; typebars = [];
      if (PM.gl && PM.gl.disposeObject) PM.gl.disposeObject(root);
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    redraw();
    return {
      group: root, enqueue: enqueue, typeChar: typeChar, newline: newline,
      backspace: backspace, bell: bellRing, carriageReturn: function () { enqueue({ type: 'return' }); },
      setText: setText, text: text, setPaper: setPaper, setMode: setMode,
      setExploded: setExploded, setAutoReturn: function (v) { autoReturn = !!v; },
      setSound: function (v) { soundOn = !!v; }, setShift: function (v) { shift = !!v; },
      update: update, setMood: setMood, dispose: dispose,
      state: function () { return { lines: lines.slice(), col: col, theme: themeName, shift: shift, autoReturn: autoReturn, mode: mode, exploded: explode, queued: queue.length }; }
    };
  }
  T.build = build;
  T.THEMES = THEMES;
  T.COLS = COLS;
  T.ROWS = ROWS;
})();
