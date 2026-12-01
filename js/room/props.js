(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var P = PM.roomProps = PM.roomProps || {};

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function col(v, fallback) {
    try { return (v && v.isColor) ? v.clone() : new THREE.Color(v || fallback); }
    catch (e) { return new THREE.Color(fallback); }
  }
  function canvasTexture(w, h, paint, track) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); if (x) paint(x, w, h);
    var t = new THREE.CanvasTexture(c); t.needsUpdate = true;
    if (t.encoding !== undefined && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    if (track) track(t);
    return t;
  }

  function build(ctx) {
    ctx = ctx || {};
    var root = new THREE.Group(), track = function (o) { if (ctx.track) ctx.track(o); return o; };
    var textures = ctx.textures || {}, animations = [], imageUrls = [], lampOn = true, disposed = false;
    var windowLight = null, curtainValue = 0.22, curtainTarget = 0.22, curtainOverride = false, curtainSway = 0;
    var steam = [], steamBase = 0.18, windowPane = null, windowOpen = false, windowSway = 0;
    var windowDust = null, windowDustSeeds = [], windowDustLevel = 0;
    var lampLight = null, lampShadeMat = null, lampLevel = 1, lampTarget = 1, lampFlicker = 0;
    var catBlink = 0, tailWag = 0, clockTurn = 0, clockSecond = -1, clockChimeHour = -1, stampArts = [];
    var globeSpin = 0, plantSway = 0, radioNeedle = null, radioTune = 0, tosses = [], cosmetic = null;

    function mat(color, opts) {
      opts = opts || {};
      var m = new THREE.MeshStandardMaterial({
        color: color, roughness: opts.roughness == null ? 0.86 : opts.roughness,
        metalness: opts.metalness || 0, transparent: !!opts.transparent,
        opacity: opts.opacity == null ? 1 : opts.opacity, side: opts.side || THREE.FrontSide
      });
      if (opts.map) m.map = opts.map;
      if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.intensity || 0.4; }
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
      m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
    }
    function plane(parent, w, h, x, y, z, material, rot) {
      var m = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), material);
      m.position.set(x, y, z);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      m.receiveShadow = true; parent.add(m); return m;
    }
    function interactive(object, label, action, sound) {
      if (ctx.addInteractive) ctx.addInteractive({ object: object, label: label, action: action, sound: sound || 'click' });
    }
    function animate(object, kind) {
      animations.push({ object: object, kind: kind || 'bob', t: 0, baseY: object.position.y, baseRot: object.rotation.y });
    }
    function applyLamp() {
      if (!lampLight) return;
      lampLight.intensity = lampOn ? lampLevel + lampFlicker : 0.02;
      if (lampShadeMat) lampShadeMat.emissiveIntensity = lampOn ? 0.14 + lampLevel * 0.24 : 0.01;
    }
    function toggleLamp() {
      lampOn = !lampOn;
      lampFlicker = lampOn ? 0.14 : 0;
      animate(lamp, 'bob');
      if (PM.sound) PM.sound.play('lamp');
    }
    function toggleCurtain() {
      curtainOverride = true;
      curtainTarget = curtainTarget > 0.5 ? 0.06 : 0.92;
      curtainSway = 1;
      if (PM.sound) PM.sound.play('window');
    }
    function toggleWindow() {
      windowOpen = !windowOpen;
      windowSway = 1;
      if (windowPane) {
        windowPane.rotation.y = windowOpen ? -0.3 : 0;
        windowPane.position.x = windowOpen ? -0.34 : 0;
      }
      if (PM.sound) { PM.sound.play('window'); PM.sound.ambienceBoost(windowOpen); }
    }

    // --- rug, desk and green blotter ----------------------------------------
    var rugMat = mat('#B98A57', { map: textures.rug || null, roughness: 1 });
    plane(root, 8.2, 5.6, 0, 0.018, 1.1, rugMat, [-Math.PI / 2, 0, 0]);
    var desk = new THREE.Group(); root.add(desk);
    var deskWood = mat('#B98A57', { map: textures.wood || null, roughness: 0.9 });
    box(desk, 7.3, 0.28, 3.25, 0, 2.18, 1.15, deskWood);
    box(desk, 7.35, 0.12, 0.22, 0, 2.0, -0.42, mat('#8A613D'));
    [-3.2, 3.2].forEach(function (x) {
      box(desk, 0.36, 2.05, 0.36, x, 1.03, -0.05, deskWood);
      box(desk, 0.36, 2.05, 0.36, x, 1.03, 2.34, deskWood);
    });
    var blotter = box(desk, 4.5, 0.035, 1.75, -0.55, 2.36, 1.18, mat('#315C45', { roughness: 0.96 }));
    box(desk, 4.58, 0.02, 0.08, -0.55, 2.38, 0.36, mat('#C6A15A', { metalness: 0.2 }));
    box(desk, 4.58, 0.02, 0.08, -0.55, 2.38, 2.0, mat('#C6A15A', { metalness: 0.2 }));
    var notePaper = plane(desk, 1.1, 0.72, -1.8, 2.4, 1.2, mat('#F6F0DF', { roughness: 1 }), [-Math.PI / 2, 0, 0.08]);
    notePaper.castShadow = false;

    // --- side table, drawer, mug, globe --------------------------------------
    var side = new THREE.Group(); side.position.set(5.3, 0, 1.0); root.add(side);
    cyl(side, 1.12, 1.12, 0.16, 0, 1.95, 0, deskWood, 14);
    cyl(side, 0.17, 0.24, 1.9, 0, 0.98, 0, mat('#6E4B33'), 10);
    cyl(side, 0.72, 0.72, 0.1, 0, 0.08, 0, mat('#6E4B33'), 12);
    box(side, 1.4, 0.3, 0.9, 0, 1.62, 0.05, mat('#8A613D'));
    var mug = new THREE.Group(); mug.position.set(-0.42, 2.02, 0.22); side.add(mug);
    cyl(mug, 0.28, 0.24, 0.5, 0, 0.25, 0, mat('#EDE7D6'), 14);
    cyl(mug, 0.25, 0.25, 0.03, 0, 0.5, 0, mat('#7A4A2A'), 14);
    var handle = new THREE.Mesh(track(new THREE.TorusGeometry(0.18, 0.045, 6, 12, Math.PI * 1.4)), mat('#EDE7D6'));
    handle.position.set(0.3, 0.27, 0); handle.rotation.y = Math.PI / 2; mug.add(handle);
    interactive(mug, 'MUG · WARM STEAM', function () {
      animate(mug, 'bob');
      steam.forEach(function (s) { s.life = Math.max(s.life, 1.4); });
    }, 'ding');
    var steamMat = mat('#F2EFE6', { transparent: true, opacity: 0.18, depthWrite: false });
    for (var st = 0; st < 7; st++) {
      var puff = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.12, 0.12)), steamMat.clone());
      track(puff.material);
      puff.position.set(-0.42 + (st % 3) * 0.07, 2.6 + st * 0.18, 0.22);
      puff.visible = false; root.add(puff);
      steam.push({ mesh: puff, life: 0, offset: st * 0.7 });
    }
    var globe = new THREE.Group(); globe.position.set(0.44, 2.2, 0); side.add(globe);
    var sphere = new THREE.Mesh(track(new THREE.SphereGeometry(0.46, 14, 10)), mat('#3C6B12', { roughness: 0.8 }));
    sphere.castShadow = true; globe.add(sphere);
    var landMat = mat('#C6FF3D', { roughness: 0.9 });
    [-0.16, 0.18].forEach(function (y, i) {
      var land = box(globe, 0.38, 0.16, 0.06, i ? 0.16 : -0.18, y, 0.44, landMat, [0, 0, i ? 0.5 : -0.3]);
      land.castShadow = false;
    });
    var ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.58, 0.035, 5, 18)), mat('#C6A15A', { metalness: 0.5 }));
    ring.rotation.x = Math.PI / 2.6; globe.add(ring);
    interactive(globe, 'GLOBE · SPIN IT', function () { globeSpin += Math.PI * 2.4; animate(globe, 'spin'); }, 'pop');

    // --- window, animated curtains, light ------------------------------------
    var windowGroup = new THREE.Group(); windowGroup.position.set(3.25, 4.15, -5.78); root.add(windowGroup);
    var frameMat = mat('#EDE7D6', { roughness: 0.85 });
    box(windowGroup, 0.25, 4.0, 0.22, -2.05, 0, 0, frameMat);
    box(windowGroup, 0.25, 4.0, 0.22, 2.05, 0, 0, frameMat);
    box(windowGroup, 4.35, 0.25, 0.22, 0, 1.88, 0, frameMat);
    box(windowGroup, 4.35, 0.25, 0.22, 0, -1.88, 0, frameMat);
    windowPane = box(windowGroup, 3.85, 3.5, 0.06, 0, 0, 0.14, mat('#9FD1E2', { transparent: true, opacity: 0.16, depthWrite: false }));
    interactive(windowPane, 'WINDOW · CRACK IT OPEN', toggleWindow, 'window');
    box(windowGroup, 0.12, 3.5, 0.12, 0, 0, 0.2, frameMat);
    box(windowGroup, 3.85, 0.12, 0.12, 0, 0, 0.2, frameMat);
    var curtainMat = mat('#B3261E', { roughness: 0.94 });
    var leftCurtain = box(windowGroup, 1.2, 3.7, 0.12, -1.38, 0.05, 0.28, curtainMat);
    var rightCurtain = box(windowGroup, 1.2, 3.7, 0.12, 1.38, 0.05, 0.28, curtainMat);
    interactive(leftCurtain, 'CURTAINS · OPEN / CLOSE', toggleCurtain, 'window');
    interactive(rightCurtain, 'CURTAINS · OPEN / CLOSE', toggleCurtain, 'window');
    box(windowGroup, 4.5, 0.18, 0.3, 0, 2.02, 0.18, mat('#8A613D'));
    windowLight = new THREE.SpotLight('#FFF0C8', 0.8, 26, Math.PI / 4.5, 0.8, 1.4);
    windowLight.position.set(3.25, 5.4, -4.9);
    windowLight.target.position.set(0, 0.8, 1.5);
    root.add(windowLight, windowLight.target);

    // Interior motes drift in only while the sash is propped open.
    var moteGeo = track(new THREE.BufferGeometry());
    var moteCount = 26, motePos = new Float32Array(moteCount * 3);
    for (var wm = 0; wm < moteCount; wm++) {
      motePos[wm * 3] = (Math.random() - 0.5) * 3.2;
      motePos[wm * 3 + 1] = (Math.random() - 0.5) * 3.0;
      motePos[wm * 3 + 2] = 0.24 + Math.random() * 0.7;
      windowDustSeeds.push({ x: (Math.random() - 0.5) * 3.2, y: (Math.random() - 0.5) * 3.0, p: Math.random() * 6.28 });
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    windowDust = new THREE.Points(moteGeo, track(new THREE.PointsMaterial({
      color: '#FFE7A8', size: 0.075, transparent: true, opacity: 0, depthWrite: false
    })));
    windowDust.frustumCulled = false;
    windowGroup.add(windowDust);

    // --- clickable lamp -------------------------------------------------------
    var lamp = new THREE.Group(); lamp.position.set(-2.85, 2.36, 1.1); desk.add(lamp);
    cyl(lamp, 0.36, 0.42, 0.12, 0, 0.06, 0, mat('#4A4A4A', { metalness: 0.4 }), 14);
    var arm = cyl(lamp, 0.06, 0.06, 1.2, 0, 0.66, 0, mat('#4A4A4A', { metalness: 0.5 }), 8, [0, 0, -0.24]);
    lampShadeMat = mat('#C6FF3D', { emissive: '#FFD98A', intensity: 0.25 });
    cyl(lamp, 0.42, 0.68, 0.56, -0.3, 1.32, 0, lampShadeMat, 14);
    lampLight = new THREE.PointLight('#FFD98A', 0.5, 11, 1.6);
    lampLight.position.set(-0.3, 1.2, 0.4); lamp.add(lampLight);
    var lampSwitch = box(lamp, 0.14, 0.1, 0.14, 0.22, 0.13, 0.24, mat('#EDE7D6', { emissive: '#C6FF3D', intensity: 0.18 }));
    interactive(lamp, 'DESK LAMP · CLICK TO TOGGLE', toggleLamp, 'lamp');
    interactive(lampSwitch, 'LAMP SWITCH · TOGGLE', toggleLamp, 'lamp');

    // --- real-time clock ------------------------------------------------------
    var clock = new THREE.Group(); clock.position.set(0.65, 5.5, -5.55); root.add(clock);
    cyl(clock, 0.82, 0.82, 0.14, 0, 0, 0, mat('#8A613D'), 20, [Math.PI / 2, 0, 0]);
    cyl(clock, 0.7, 0.7, 0.04, 0, 0, 0.11, mat('#F6F0DF'), 20, [Math.PI / 2, 0, 0]);
    var hourHand = box(clock, 0.06, 0.38, 0.025, 0, 0.17, 0.16, mat('#16181D'));
    var minuteHand = box(clock, 0.045, 0.54, 0.025, 0, 0.24, 0.18, mat('#16181D'));
    var secondHand = box(clock, 0.022, 0.6, 0.02, 0, 0.27, 0.2, mat('#B3261E'));
    [0, 1, 2, 3].forEach(function (i) {
      var tickMark = box(clock, 0.05, 0.12, 0.025, 0, 0.58, 0.16, mat('#16181D'));
      tickMark.rotation.z = i * Math.PI / 2;
    });
    interactive(clock, 'CLOCK · RING THE HOUR', function () {
      clockTurn += 0.35; animate(clock, 'spin');
      if (PM.sound) PM.sound.play('clockRing');
    }, 'clockRing');

    // --- cat ------------------------------------------------------------------
    var cat = new THREE.Group(); cat.position.set(3.1, 0.05, 3.25); root.add(cat);
    var catMat = mat('#C8B49A', { roughness: 1 });
    var catBody = box(cat, 1.35, 0.62, 0.72, 0, 0.38, 0, catMat);
    var catHead = box(cat, 0.62, 0.58, 0.56, 0.66, 0.72, -0.05, catMat);
    [-1, 1].forEach(function (s) {
      var ear = new THREE.Mesh(track(new THREE.ConeGeometry(0.15, 0.3, 4)), catMat);
      ear.position.set(0.66, 1.06, s * 0.18); ear.rotation.z = s * 0.18; cat.add(ear);
    });
    var eyeMat = mat('#16181D', { roughness: 0.5 });
    var eyes = [-1, 1].map(function (s) {
      var eye = box(cat, 0.08, 0.12, 0.03, 0.94, 0.77, s * 0.13, eyeMat);
      eye.castShadow = false; return eye;
    });
    var tail = new THREE.Group(); tail.position.set(-0.66, 0.5, 0.12); cat.add(tail);
    var tailMesh = cyl(tail, 0.09, 0.12, 0.9, -0.16, 0.38, 0, catMat, 8, [0, 0, 0.65]);
    tailMesh.castShadow = false;
    interactive(cat, 'THE CAT · WAG AND SQUEAK', function () {
      animate(cat, 'bob'); catBlink = 0.34; tailWag = 1.8;
      if (PM.sound) PM.sound.play('squeak');
    }, 'squeak');

    // --- dustbin and crumpled paper ------------------------------------------
    var bin = new THREE.Group(); bin.position.set(-4.65, 0, 2.5); root.add(bin);
    cyl(bin, 0.46, 0.36, 0.9, 0, 0.45, 0, mat('#697278', { metalness: 0.3, roughness: 0.6 }), 12);
    cyl(bin, 0.48, 0.48, 0.06, 0, 0.9, 0, mat('#31363A'), 12);
    for (var p = 0; p < 3; p++) {
      var paper = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.18 + p * 0.02, 0)), mat('#EDE7D6'));
      paper.position.set(0.5 + p * 0.26, 0.13 + p * 0.05, 0.2 - p * 0.2);
      paper.rotation.set(p, p * 1.7, p * 0.6); bin.add(paper);
    }
    interactive(bin, 'DUSTBIN · PAPERS', function () { animate(bin, 'bob'); }, 'drawer');

    // --- book stack, pen cup ---------------------------------------------------
    var stack = new THREE.Group(); stack.position.set(2.55, 2.36, 1.25); desk.add(stack);
    ['#5A2B2B', '#123B2A', '#B98B58'].forEach(function (color, i) {
      box(stack, 1.25 - i * 0.08, 0.16, 0.86, i * 0.04, 0.09 + i * 0.17, 0, mat(color), [0, i * 0.14, 0]);
    });
    interactive(stack, 'BOOK STACK · OPEN PAGES', function () {
      if (ctx.onAction) ctx.onAction('pages');
    }, 'page');
    var cup = new THREE.Group(); cup.position.set(-3.45, 2.36, 2.05); desk.add(cup);
    cyl(cup, 0.3, 0.26, 0.55, 0, 0.28, 0, mat('#5CE1E6'), 12);
    ['#B3261E', '#16181D', '#C6FF3D'].forEach(function (color, i) {
      cyl(cup, 0.025, 0.025, 0.85, (i - 1) * 0.1, 0.68, (i % 2) * 0.1, mat(color), 6, [(i - 1) * 0.18, 0, (i - 1) * 0.18]);
    });

    // --- clickable radio ------------------------------------------------------
    var radio = new THREE.Group(); radio.position.set(-5.55, 3.18, -5.0); root.add(radio);
    box(radio, 1.5, 0.95, 0.72, 0, 0.48, 0, mat('#8A613D'));
    box(radio, 0.78, 0.55, 0.04, -0.28, 0.52, 0.38, mat('#31363A'));
    for (var gr = 0; gr < 6; gr++) box(radio, 0.62, 0.03, 0.02, -0.28, 0.3 + gr * 0.08, 0.41, mat('#B9BEC4'));
    var knob = cyl(radio, 0.2, 0.2, 0.16, 0.48, 0.55, 0.4, mat('#C6A15A', { metalness: 0.4 }), 14, [Math.PI / 2, 0, 0]);
    radioNeedle = box(radio, 0.06, 0.24, 0.03, -0.28, 0.58, 0.45, mat('#FF5B1F', { emissive: '#FF5B1F', intensity: 0.25 }));
    var radioPower = cyl(radio, 0.09, 0.09, 0.09, 0.48, 0.2, 0.42, mat('#C6FF3D', { emissive: '#C6FF3D', intensity: 0.4 }), 10, [Math.PI / 2, 0, 0]);
    interactive(radio, 'RADIO · CHANGE THE MOOD', function () {
      if (PM.roomMood && PM.roomMood.step) PM.roomMood.step(1);
      if (PM.sound) PM.sound.play('tune');
      radioTune = 1;
      animate(knob, 'spin'); animate(radio, 'bob');
    }, 'radio');
    interactive(radioPower, 'RADIO · AMBIENCE ON / OFF', function () {
      if (PM.sound && PM.sound.ambienceToggle) PM.sound.ambienceToggle();
      if (PM.sound) PM.sound.play('tune');
      radioTune = 1;
      animate(knob, 'spin');
    }, 'tune');

    // --- plant ----------------------------------------------------------------
    var plant = new THREE.Group(); plant.position.set(6.15, 0, -3.45); root.add(plant);
    cyl(plant, 0.5, 0.36, 0.7, 0, 0.35, 0, mat('#B98A57'), 12);
    cyl(plant, 0.44, 0.44, 0.08, 0, 0.72, 0, mat('#6E4B33'), 12);
    var leaves = new THREE.Group(); leaves.position.y = 0.72; plant.add(leaves);
    for (var l = 0; l < 9; l++) {
      var leaf = new THREE.Mesh(track(new THREE.ConeGeometry(0.2, 0.95, 4)), mat(l % 2 ? '#3C6B12' : '#5B8A2A'));
      var a = l / 9 * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.22, 0.48, Math.sin(a) * 0.22);
      leaf.rotation.set(Math.sin(a) * 0.35, a, Math.cos(a) * 0.35);
      leaves.add(leaf);
    }
    interactive(plant, 'PLANT · NUDGE THE LEAVES', function () { plantSway = 0.6; animate(plant, 'bob'); }, 'click');

    // --- framed rare stamps / caveat frames -----------------------------------
    function stampCanvas(stamp, rank, trackTexture) {
      var urls = [];
      var texture = canvasTexture(256, 320, function (x) {
        x.fillStyle = '#EDE7D6'; x.fillRect(0, 0, 256, 320);
        x.strokeStyle = '#16181D'; x.lineWidth = 6; x.strokeRect(14, 14, 228, 292);
        x.fillStyle = '#16181D'; x.font = '700 20px "Pixelify Sans", monospace'; x.textAlign = 'center';
        x.fillText('RARE FILE ' + (Number(rank) < 10 ? '0' + rank : String(rank)), 128, 42);
        if (!stamp) {
          x.font = '600 15px "IBM Plex Mono", monospace';
          x.fillText('CAVEAT', 128, 176);
          x.font = '400 13px "IBM Plex Mono", monospace';
          x.fillText('NO STAMP FILED', 128, 204);
          x.fillText('— YET —', 128, 226);
          return;
        }
        x.fillStyle = '#C6FF3D'; x.fillRect(44, 62, 168, 196);
        x.fillStyle = '#16181D'; x.fillRect(52, 70, 152, 180);
        x.font = '700 44px "Pixelify Sans", monospace'; x.fillText('✦', 128, 168);
        x.font = '600 12px "IBM Plex Mono", monospace';
        x.fillText(String((stamp.meta && stamp.meta.title) || 'STAMP').slice(0, 22), 128, 244);
      }, trackTexture);
      if (stamp && ctx.stampImage) {
        var url = ctx.stampImage(stamp);
        if (url) {
          var img = new Image();
          img.onload = function () {
            if (disposed) return;
            try {
              var c = texture.image, x = c.getContext('2d');
              x.drawImage(img, 58, 76, 140, 166); texture.needsUpdate = true;
              imageUrls.push(url);
            } catch (e) { /* generated art stays */ }
          };
          img.onerror = function () {};
          img.src = url;
        }
      }
      return texture;
    }
    var rare = ctx.rarestStamps ? ctx.rarestStamps(3) : [];
    function refreshStamps(list) {
      if (disposed) return;
      rare = Array.isArray(list) ? list.slice(0, 3) : [];
      stampArts.forEach(function (art, i) {
        var old = art.material.map;
        art.material.map = stampCanvas(rare[i], i + 1, track);
        art.material.needsUpdate = true;
        if (old && old.dispose) { try { old.dispose(); } catch (e) {} }
      });
    }
    for (var f = 0; f < 3; f++) {
      var frame = new THREE.Group(); frame.position.set(-0.2 + f * 1.28, 4.7, -5.62); root.add(frame);
      box(frame, 1.05, 1.32, 0.1, 0, 0, 0, mat('#8A613D'));
      var art = new THREE.Mesh(track(new THREE.PlaneGeometry(0.9, 1.16)),
        new THREE.MeshBasicMaterial({ map: stampCanvas(rare[f], f + 1, track), transparent: true }));
      track(art.material); art.position.z = 0.06; frame.add(art); stampArts.push(art);
    }

    // --- corkboard postcards --------------------------------------------------
    var board = new THREE.Group(); board.position.set(6.55, 4.1, 0.2); board.rotation.y = -Math.PI / 2; root.add(board);
    box(board, 3.4, 2.3, 0.14, 0, 0, 0, mat('#B98A57'));
    ['#EDE7D6', '#FFE0EA', '#C6FF3D', '#9FD1E2'].forEach(function (color, i) {
      var card = box(board, 0.78, 0.95, 0.03, -1.1 + (i % 2) * 1.15, 0.5 - Math.floor(i / 2) * 1.05, 0.09, mat(color), [0, 0, (i % 2 ? 1 : -1) * 0.12]);
      box(card, 0.5, 0.05, 0.01, 0, 0.2, 0.02, mat('#16181D'));
      box(card, 0.36, 0.05, 0.01, -0.05, 0.06, 0.02, mat('#16181D'));
    });
    interactive(board, 'CORKBOARD · RECEIVED POST', function () {
      if (ctx.onAction) ctx.onAction('postcards');
    }, 'click');

    // --- calendar: fixed study-room date -------------------------------------
    var calendarTex = canvasTexture(256, 320, function (x) {
      x.fillStyle = '#FBF9F3'; x.fillRect(0, 0, 256, 320);
      x.fillStyle = '#B3261E'; x.fillRect(0, 0, 256, 64);
      x.fillStyle = '#FBF9F3'; x.font = '700 34px "Pixelify Sans", monospace'; x.textAlign = 'center';
      x.fillText('NOVEMBER', 128, 44);
      x.fillStyle = '#16181D'; x.font = '700 62px "Pixelify Sans", monospace';
      x.fillText('29', 128, 158);
      x.font = '700 30px "Pixelify Sans", monospace'; x.fillText('NOV 26', 128, 208);
      x.font = '600 13px "IBM Plex Mono", monospace'; x.fillText('FIELD JOURNAL', 128, 270);
    }, track);
    var calendar = new THREE.Group(); calendar.position.set(-0.05, 4.55, -5.56); root.add(calendar);
    box(calendar, 1.25, 1.58, 0.08, 0, 0, 0, mat('#8A613D'));
    var calFace = new THREE.Mesh(track(new THREE.PlaneGeometry(1.08, 1.4)), new THREE.MeshBasicMaterial({ map: calendarTex }));
    track(calFace.material); calFace.position.z = 0.06; calendar.add(calFace);

    // --- extra user posters (reserved config array; no shipped assets) --------
    (PM.config.roomArt || []).slice(0, 4).forEach(function (path, i) {
      if (!path) return;
      var img = new Image();
      img.onload = function () {
        if (disposed) return;
        var tex = new THREE.Texture(img); tex.needsUpdate = true; track(tex);
        var poster = new THREE.Mesh(track(new THREE.PlaneGeometry(1.05, 1.45)),
          new THREE.MeshBasicMaterial({ map: tex })); track(poster.material);
        poster.position.set(0.9 + (i % 2) * 1.35, 3.4 - Math.floor(i / 2) * 1.7, 0.1);
        board.add(poster);
      };
      img.onerror = function () {};
      img.src = String(path);
    });

    function setMood(values) {
      if (!values) return;
      curtainTarget = clamp(Number(values.curtain) || 0.2, 0, 1);
      if (!curtainOverride) curtainValue = curtainTarget;
      var light = col(values.sun, '#FFF3B4');
      if (windowLight) {
        windowLight.color.copy(light);
        windowLight.intensity = 0.35 + (Number(values.skyLight) || 0.6) * 0.75;
      }
      lampTarget = clamp((Number(values.lamp) || 0.4) * 1.5, 0.08, 1.7);
      applyLamp();
      steamBase = clamp(0.1 + (Number(values.interior) || 0.4) * 0.18, 0.08, 0.32);
      steamMat.opacity = steamBase;
      if (windowDust && values.particleColor) {
        try { windowDust.material.color.copy(col(values.particleColor, '#FFE7A8')); } catch (e) { /* tint is optional */ }
      }
    }
    function setCosmetics(data) {
      if (!data || disposed) return;
      cosmetic = data;
      if (cosmetic.rug && rugMat) rugMat.color.set(cosmetic.rug);
      if (cosmetic.lamp && lampShadeMat) lampShadeMat.color.set(cosmetic.lamp);
      if (cosmetic.glow && lampLight) lampLight.color.set(cosmetic.glow);
    }
    function tossPage() {
      if (disposed) return;
      var paper = new THREE.Mesh(track(new THREE.IcosahedronGeometry(0.22, 0)), mat('#F6F0DF'));
      paper.position.set(-0.55, 2.55, 1.2);
      root.add(paper);
      tosses.push({ mesh: paper, t: 0, spin: 4 + Math.random() * 4 });
      if (PM.sound) PM.sound.play('crumple');
    }
    function update(dt, time, reduce) {
      var open = 1 - clamp(curtainValue, 0, 1);
      curtainValue += (curtainTarget - curtainValue) * Math.min(1, dt * 4.5);
      curtainSway = Math.max(0, curtainSway - dt * 1.6);
      open = 1 - clamp(curtainValue, 0, 1);
      var sway = curtainSway * Math.sin(time * 13) * 0.07;
      leftCurtain.position.x = -1.38 - open * 0.32 + sway + (reduce ? 0 : Math.sin(time * 0.7) * 0.015);
      rightCurtain.position.x = 1.38 + open * 0.32 - sway - (reduce ? 0 : Math.sin(time * 0.7 + 1) * 0.015);
      leftCurtain.scale.x = 1 - open * 0.22;
      rightCurtain.scale.x = 1 - open * 0.22;
      lampLevel += (lampTarget - lampLevel) * Math.min(1, dt * 5);
      lampFlicker = lampOn && !reduce ? Math.sin(time * 17) * 0.012 + Math.sin(time * 7.3) * 0.008 : 0;
      applyLamp();
      var now = new Date();
      var sec = now.getSeconds() + now.getMilliseconds() / 1000;
      var wholeSec = Math.floor(sec);
      if (wholeSec !== clockSecond) {
        clockSecond = wholeSec;
        if (PM.sound) PM.sound.play('tick');
        if (now.getMinutes() === 0 && wholeSec < 2 && clockChimeHour !== now.getHours()) {
          clockChimeHour = now.getHours();
          if (PM.sound) PM.sound.play('clockRing');
        }
      }
      secondHand.rotation.z = -sec / 60 * Math.PI * 2 + clockTurn;
      minuteHand.rotation.z = -(now.getMinutes() + sec / 60) / 60 * Math.PI * 2 + clockTurn;
      hourHand.rotation.z = -((now.getHours() % 12) + now.getMinutes() / 60) / 12 * Math.PI * 2 + clockTurn;
      clockTurn *= Math.max(0, 1 - dt * 0.7);
      tailWag = Math.max(0, tailWag - dt * 2.2);
      tail.rotation.z = reduce ? 0.25 : 0.25 + Math.sin(time * 2.6) * (0.42 + tailWag * 0.55);
      if (catBlink > 0) catBlink -= dt;
      var eyeScale = catBlink > 0 ? 0.12 : 1;
      eyes.forEach(function (e) { e.scale.y = eyeScale; });
      if (!reduce) {
        globe.rotation.y += dt * (globeSpin > 0 ? 2.6 : 0.12);
        globeSpin = Math.max(0, globeSpin - dt * 3);
        plantSway = Math.max(0, plantSway - dt);
        leaves.rotation.z = Math.sin(time * 1.4) * 0.07 + plantSway * Math.sin(time * 12) * 0.16;
        windowSway = Math.max(0, windowSway - dt * 1.4);
        if (windowPane) windowPane.rotation.x = windowSway * Math.sin(time * 10) * 0.035;
        windowDustLevel += ((windowOpen ? 0.6 : 0) - windowDustLevel) * Math.min(1, dt * 2.6);
        if (windowDust) {
          windowDust.material.opacity = windowDustLevel * 0.68;
          var arr = windowDust.geometry.attributes.position.array;
          for (var wd = 0; wd < windowDustSeeds.length; wd++) {
            var seed = windowDustSeeds[wd];
            arr[wd * 3 + 2] += dt * (0.28 + (wd % 3) * 0.08);
            arr[wd * 3] = seed.x + Math.sin(time * 0.7 + seed.p) * 0.2;
            arr[wd * 3 + 1] = seed.y + Math.sin(time * 0.5 + seed.p) * 0.16;
            if (arr[wd * 3 + 2] > 2.4) arr[wd * 3 + 2] = 0.24;
          }
          windowDust.geometry.attributes.position.needsUpdate = true;
        }
        radioTune = Math.max(0, radioTune - dt * 1.6);
        radioNeedle.position.x = -0.38 + (Math.sin(time * 0.8) + 1) * 0.09 + radioTune * Math.sin(time * 28) * 0.12;
        steam.forEach(function (s, i) {
          if (s.life <= 0 && ((time * 0.7 + s.offset) % 3.6) < dt) s.life = 1.6;
          if (s.life <= 0) { s.mesh.visible = false; return; }
          s.life -= dt;
          s.mesh.visible = true;
          s.mesh.position.y += dt * 0.34;
          s.mesh.position.x += Math.sin(time * 1.5 + i) * dt * 0.06;
          s.mesh.scale.setScalar(1 + (1.6 - s.life) * 1.5);
          s.mesh.material.opacity = clamp(s.life * steamBase * 0.8, 0, 0.28);
          if (s.life <= 0) s.mesh.visible = false;
        });
      }
      for (var i = animations.length - 1; i >= 0; i--) {
        var a = animations[i]; a.t += dt;
        var f = clamp(1 - a.t / 0.45, 0, 1), bump = Math.sin(f * Math.PI) * 0.14;
        a.object.scale.setScalar(1 + bump);
        if (a.kind === 'spin') a.object.rotation.y = a.baseRot + bump * 1.4;
        else a.object.position.y = a.baseY + bump * 0.08;
        if (a.t >= 0.45) {
          a.object.scale.setScalar(1);
          a.object.rotation.y = a.baseRot;
          a.object.position.y = a.baseY;
          animations.splice(i, 1);
        }
      }
      for (var ti = tosses.length - 1; ti >= 0; ti--) {
        var toss = tosses[ti];
        toss.t = Math.min(1, toss.t + dt * (reduce ? 3 : 1.5));
        var tf = toss.t * toss.t * (3 - 2 * toss.t);
        toss.mesh.position.set(
          -0.55 + (-4.35 + 0.55) * tf,
          2.55 + (1.05 - 2.55) * tf + Math.sin(Math.PI * tf) * 1.1,
          1.2 + (2.5 - 1.2) * tf
        );
        toss.mesh.rotation.set(tf * toss.spin, tf * toss.spin * 0.7, tf * toss.spin * 1.3);
        if (toss.t >= 1) {
          if (toss.mesh.parentNode) toss.mesh.parentNode.removeChild(toss.mesh);
          tosses.splice(ti, 1);
          if (PM.sound) PM.sound.play('pop');
        }
      }
    }
    function dispose() {
      disposed = true;
      imageUrls.forEach(function (url) { try { URL.revokeObjectURL(url); } catch (e) {} });
      imageUrls = [];
      if (PM.gl && PM.gl.disposeObject) PM.gl.disposeObject(root);
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    return {
      group: root, setMood: setMood, setCosmetics: setCosmetics, tossPage: tossPage,
      update: update, refreshStamps: refreshStamps, dispose: dispose
    };
  }

  P.build = build;
})();
