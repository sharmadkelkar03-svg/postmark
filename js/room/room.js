(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var R = PM.room = PM.room || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var stage = null, scene = null, camera = null, canvasHost = null, labelEl = null, sheetEl = null;
  var world = null, props = null, books = null, outside = null, moodOff = null;
  var writer = null, typewriter = null, lightRays = null;
  var interactives = [], hovered = null, hoverOutline = null, raycaster = null, pointer = { x: 0, y: 0 };
  var parallax = { x: 0, y: 0, tx: 0, ty: 0 }, cameraMode = 'shelf', dolly = 0, typingBlend = 0;
  var basePos = null, baseLook = null, lookAt = null, tracked = [], roomMotes = null;
  var opts = {}, built3D = false, listeners = [], active = false, reduce = false, quality = 'high';
  var sheetTitle = null, lastTime = 0, frameFn = null;
  var keyShelfHost = null, hintCard = null, entryT = 0, entryStart = null, entryLook = null;
  var railEl = null, soundBtn = null;
  var roomPost = null, pixelPreference = 'medium', autoPixelUntil = 0;
  var typingHud = null, typingHudPage = null, typingHudWords = null, typingHudSave = null;
  var typingHudTray = null, typingHudTrayPanel = null, typingHudDone = null, typingOnExit = null;
  var typingTray = null, typingTrayBody = null, bandObserver = null;
  var PARALLAX_MAX = 1.5 * Math.PI / 180;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function css(name, fallback) {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      return v || fallback;
    } catch (e) { return fallback; }
  }
  function color(v) {
    try { return (v && v.isColor) ? v.clone() : new THREE.Color(v || '#D8C7A6'); }
    catch (e) { return new THREE.Color('#D8C7A6'); }
  }
  function track(o) { if (o) tracked.push(o); return o; }
  function warmPalette() {
    var mix = function (a, b, f) {
      var ca = color(a), cb = color(b);
      return ca.lerp(cb, f);
    };
    return {
      accent: color(css('--accent', '#FF5B1F')),
      accent2: color(css('--accent2', '#C6FF3D')),
      accent3: color(css('--accent3', '#5CE1E6')),
      ink: color(css('--text', '#F2EFE6')),
      wall: mix(css('--surface2', '#1E2128'), '#E8D8B8', 0.72),
      wallDark: mix(css('--surface', '#16181D'), '#9E8668', 0.6),
      wood: mix(css('--surface2', '#1E2128'), '#A8754B', 0.76),
      woodDark: mix(css('--bg', '#0E0F12'), '#6E4931', 0.72),
      rug: mix(css('--surface2', '#1E2128'), '#9E5B45', 0.7),
      paper: color(css('--stamp-paper', '#EDE7D6'))
    };
  }
  function canvasTex(w, h, paint) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); if (x) paint(x, w, h);
    var t = new THREE.CanvasTexture(c); t.needsUpdate = true;
    if (t.encoding !== undefined && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    return track(t);
  }
  function makeTextures(pal) {
    var wallpaper = canvasTex(512, 512, function (x) {
      x.fillStyle = '#' + pal.wall.getHexString(); x.fillRect(0, 0, 512, 512);
      x.globalAlpha = 0.16; x.strokeStyle = '#' + pal.wallDark.getHexString(); x.lineWidth = 3;
      for (var g = 0; g <= 512; g += 64) {
        x.beginPath(); x.moveTo(g, 0); x.lineTo(g, 512); x.stroke();
      }
      x.globalAlpha = 0.2; x.fillStyle = '#' + pal.accent.getHexString();
      for (var y = 32; y < 512; y += 64) {
        for (var i = 0; i < 8; i++) {
          var cx = 32 + i * 64 + (y % 128 ? 0 : 32);
          x.beginPath(); x.moveTo(cx, y - 9); x.lineTo(cx + 9, y); x.lineTo(cx, y + 9); x.lineTo(cx - 9, y); x.closePath(); x.fill();
        }
      }
      x.globalAlpha = 1;
    });
    wallpaper.wrapS = wallpaper.wrapT = THREE.RepeatWrapping;
    wallpaper.repeat.set(3, 2);
    var wood = canvasTex(512, 512, function (x) {
      x.fillStyle = '#' + pal.wood.getHexString(); x.fillRect(0, 0, 512, 512);
      for (var row = 0; row < 8; row++) {
        var y = row * 64;
        x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, y, 512, 3);
        x.strokeStyle = 'rgba(255,255,255,.09)'; x.lineWidth = 2;
        for (var g = 0; g < 7; g++) {
          x.beginPath(); x.moveTo(0, y + 9 + g * 8);
          x.bezierCurveTo(150, y + 14 + g * 7, 330, y + 3 + g * 9, 512, y + 11 + g * 8);
          x.stroke();
        }
        if (row % 2) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(236, y, 3, 64); }
      }
    });
    wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
    wood.repeat.set(2.4, 2);
    var rug = canvasTex(512, 384, function (x) {
      x.fillStyle = '#' + pal.rug.getHexString(); x.fillRect(0, 0, 512, 384);
      x.strokeStyle = '#' + pal.accent2.getHexString(); x.lineWidth = 10;
      x.strokeRect(22, 22, 468, 340);
      x.strokeStyle = 'rgba(242,239,230,.35)'; x.lineWidth = 3;
      x.strokeRect(42, 42, 428, 300);
      x.fillStyle = 'rgba(242,239,230,.22)';
      for (var i = 0; i < 9; i++) {
        var cx = 74 + i * 46, cy = 192;
        x.beginPath(); x.moveTo(cx, cy - 34); x.lineTo(cx + 23, cy); x.lineTo(cx, cy + 34); x.lineTo(cx - 23, cy); x.closePath(); x.fill();
      }
      x.fillStyle = '#' + pal.accent.getHexString();
      for (var f = 0; f < 12; f++) x.fillRect(46 + f * 36, 358, 18, 10);
    });
    return { wallpaper: wallpaper, wood: wood, rug: rug };
  }

  function mat(color, opts) {
    opts = opts || {};
    var m = new THREE.MeshStandardMaterial({
      color: color, roughness: opts.roughness == null ? 0.92 : opts.roughness,
      metalness: opts.metalness || 0, map: opts.map || null
    });
    if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.intensity || 0.2; }
    return track(m);
  }
  function mesh(geo, material, parent, x, y, z, rot) {
    var m = new THREE.Mesh(track(geo), material);
    m.position.set(x || 0, y || 0, z || 0);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.castShadow = true; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }

  function addInteractive(entry) {
    if (!entry || !entry.object) return;
    entry.hover = 0;
    entry.target = 0;
    interactives.push(entry);
  }
  function removeInteractive(object) {
    if (!object) return;
    interactives = interactives.filter(function (e) {
      if (e.object === object) return false;
      var node = object;
      while (node) { if (e.object === node) return false; node = node.parent; }
      return true;
    });
  }
  function setHover(entry, on) {
    var next = on ? entry : null;
    if (next === hovered) return;
    if (hovered) hovered.target = 0;
    hovered = next;
    if (hovered) hovered.target = 1;
    if (labelEl) {
      labelEl.textContent = hovered ? hovered.label : '';
      labelEl.hidden = !hovered;
    }
    if (hovered && PM.sound && typeof PM.sound.play === 'function') PM.sound.play('hover');
  }
  function updateHover(dt) {
    interactives.forEach(function (e) {
      var want = e.target || 0;
      e.hover += (want - e.hover) * Math.min(1, dt * 9);
      if (want || e.hover > 0.01) e.object.scale.setScalar(1 + e.hover * 0.015);
      else if (e.hover !== 0) { e.hover = 0; e.object.scale.setScalar(1); }
    });
    if (hovered && hoverOutline) {
      hoverOutline.object = hovered.object;
      hoverOutline.update();
      hoverOutline.material.opacity = 0.25 + hovered.hover * 0.45;
      hoverOutline.visible = true;
    } else if (hoverOutline) hoverOutline.visible = false;
  }
  function findEntry(object) {
    var node = object;
    while (node) {
      for (var i = 0; i < interactives.length; i++) if (interactives[i].object === node) return interactives[i];
      node = node.parent;
    }
    return null;
  }
  function visibleInTree(o) {
    while (o) { if (!o.visible) return false; o = o.parent; }
    return true;
  }
  function pickAt(e) {
    if (!built3D || !camera || !canvasHost) return null;
    var r = canvasHost.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / Math.max(1, r.width)) * 2 - 1;
    pointer.y = -((e.clientY - r.top) / Math.max(1, r.height)) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    var roots = interactives.map(function (i) { return i.object; });
    var hits = raycaster.intersectObjects(roots, true);
    for (var i = 0; i < hits.length; i++) {
      if (!visibleInTree(hits[i].object)) continue;
      var entry = findEntry(hits[i].object);
      if (entry) return entry;
    }
    return null;
  }
  function moveLabel(e) {
    if (!labelEl || !canvasHost) return;
    var r = canvasHost.getBoundingClientRect();
    labelEl.style.left = clamp(e.clientX - r.left + 14, 4, Math.max(4, r.width - 220)) + 'px';
    labelEl.style.top = clamp(e.clientY - r.top - 36, 4, Math.max(4, r.height - 40)) + 'px';
  }

  function buildScene() {
    scene = new THREE.Scene();
    scene.background = color('#2A2621');
    scene.fog = new THREE.Fog('#D7D2B6', 22, 62);
    hoverOutline = new THREE.BoxHelper(new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.1, 0.1)), track(new THREE.MeshBasicMaterial())), '#C6FF3D');
    hoverOutline.material.transparent = true;
    hoverOutline.material.opacity = 0;
    hoverOutline.material.depthWrite = false;
    hoverOutline.visible = false;
    scene.add(hoverOutline);
    var pal = warmPalette(), textures = makeTextures(pal);
    var floorMat = mat('#FFFFFF', { map: textures.wood, roughness: 0.95 });
    var wallMat = mat('#FFFFFF', { map: textures.wallpaper, roughness: 1 });
    mesh(new THREE.PlaneGeometry(16, 14), floorMat, scene, 0, 0, 0, [-Math.PI / 2, 0, 0]);
    mesh(new THREE.PlaneGeometry(9.075, 8), wallMat, scene, -3.4625, 4, -6.05);
    mesh(new THREE.PlaneGeometry(2.575, 8), wallMat, scene, 6.7125, 4, -6.05);
    mesh(new THREE.PlaneGeometry(4.35, 2.15), wallMat, scene, 3.25, 1.075, -6.05);
    mesh(new THREE.PlaneGeometry(4.35, 1.85), wallMat, scene, 3.25, 7.075, -6.05);
    mesh(new THREE.PlaneGeometry(14, 8), wallMat, scene, -7.45, 4, 0, [0, Math.PI / 2, 0]);
    mesh(new THREE.PlaneGeometry(14, 8), wallMat, scene, 7.45, 4, 0, [0, -Math.PI / 2, 0]);
    var trim = mat('#6E4931');
    mesh(new THREE.BoxGeometry(16, 0.2, 0.24), trim, scene, 0, 0.12, -5.92);
    mesh(new THREE.BoxGeometry(0.24, 0.2, 14), trim, scene, -7.32, 0.12, 0);
    mesh(new THREE.BoxGeometry(0.24, 0.2, 14), trim, scene, 7.32, 0.12, 0);
    [-5, -1, 3].forEach(function (x) { mesh(new THREE.BoxGeometry(0.3, 0.36, 14), trim, scene, x, 7.5, 0, [0, 0, 0]); });

    var ambient = new THREE.HemisphereLight('#FFF0C8', '#4A3A2C', 0.72);
    scene.add(ambient);
    var key = new THREE.DirectionalLight('#FFF1C6', 1.0);
    key.position.set(5, 10, 6); key.target.position.set(0, 1, -1);
    scene.add(key, key.target);
    var interior = new THREE.PointLight('#FFD98A', 0.45, 18, 1.5);
    interior.position.set(-1.2, 5.2, 2.2); scene.add(interior);
    world = { pal: pal, textures: textures, ambient: ambient, key: key, interior: interior, rayLevel: 0.03 };

    // Four additive shafts imply light spilling through the window. They follow
    // the mood palette and are kept behind the interactive props.
    lightRays = new THREE.Group();
    var rayMat = track(new THREE.MeshBasicMaterial({
      color: '#FFF0C8', transparent: true, opacity: 0.05, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    for (var ri = 0; ri < 4; ri++) {
      var ray = mesh(new THREE.PlaneGeometry(0.85 + ri * 0.22, 7.4), rayMat, lightRays,
        1.0 + ri * 0.82, 3.35, -3.7 + ri * 0.55, [0, -0.16, -0.23]);
      ray.castShadow = false; ray.receiveShadow = false;
    }
    lightRays.userData.material = rayMat;
    scene.add(lightRays);

    var ctx = {
      scene: scene, palette: pal, textures: textures, quality: quality,
      track: track, addInteractive: addInteractive, removeInteractive: removeInteractive,
      books: function () { return opts.getBooks ? opts.getBooks() : []; },
      coverImage: function (b) { return opts.coverImage ? opts.coverImage(b) : ''; },
      stampImage: function (s) { return opts.stampImage ? opts.stampImage(s) : ''; },
      rarestStamps: function (n) { return opts.rarestStamps ? opts.rarestStamps(n) : []; },
      onBook: function (id) { if (opts.onBook) opts.onBook(id); },
      onNewBook: function () { if (opts.onNewBook) opts.onNewBook(); },
      onAction: function (name) { if (opts.onAction) opts.onAction(name); },
      onTypewriter: function () { if (opts.onTypewriter) opts.onTypewriter(); else if (opts.onAction) opts.onAction('typewriter'); }
    };
    outside = PM.roomOutside.build({ quality: quality, values: PM.roomMood.values() });
    scene.add(outside.group);
    props = PM.roomProps.build(ctx); scene.add(props.group);
    books = PM.roomBooks.build(ctx); scene.add(books.group);
    writer = (PM.roomWriter && PM.roomWriter.build) ? PM.roomWriter.build(ctx) : null;
    if (writer) scene.add(writer.group);
    typewriter = (PM.typewriter3d && PM.typewriter3d.build) ? PM.typewriter3d.build(ctx) : null;
    if (typewriter) scene.add(typewriter.group);

    var motesGeo = track(new THREE.BufferGeometry());
    var moteCount = quality === 'high' ? 54 : 20, positions = new Float32Array(moteCount * 3);
    for (var i = 0; i < moteCount; i++) {
      positions[i * 3] = Math.random() * 14 - 7;
      positions[i * 3 + 1] = Math.random() * 6 + 0.4;
      positions[i * 3 + 2] = Math.random() * 11 - 5.5;
    }
    motesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    roomMotes = new THREE.Points(motesGeo, track(new THREE.PointsMaterial({
      color: '#FFF0BE', size: 0.045, transparent: true, opacity: 0.35, depthWrite: false
    })));
    scene.add(roomMotes);
    roomMotes.geometry.setDrawRange(0, quality === 'high' ? 54 : 20);
    if (outside.setQuality) outside.setQuality(quality);

    camera = new THREE.PerspectiveCamera(39, 1, 0.1, 140);
    basePos = new THREE.Vector3(9.2, 7.7, 12.6);
    baseLook = new THREE.Vector3(0, 3.1, -1.6);
    // Arrival frames the doorway first, then eases to the desk-side shelf view.
    entryStart = new THREE.Vector3(10.8, 4.4, 16.4);
    entryLook = new THREE.Vector3(1.2, 4.2, -4.2);
    lookAt = entryLook.clone();
    camera.position.copy(entryStart);
    camera.lookAt(lookAt);
    var seenRoom = !!(PM.game && PM.game.state().settings.roomHintSeen);
    entryT = (seenRoom || (PM.ui && PM.ui.reducedMotion && PM.ui.reducedMotion())) ? 1 : 0;
    raycaster = new THREE.Raycaster();

    function resize(w, h) { if (camera) { camera.aspect = w / h; camera.updateProjectionMatrix(); } }
    var dirA = new THREE.Vector3(), dirB = new THREE.Vector3();
    function frame(dt, time) {
      reduce = PM.ui.reducedMotion();
      PM.roomMood.update(dt);
      parallax.x += (parallax.tx - parallax.x) * Math.min(1, dt * 2.4);
      parallax.y += (parallax.ty - parallax.y) * Math.min(1, dt * 2.4);
      var px = reduce ? 0 : parallax.x, py = reduce ? 0 : parallax.y;
      // Parallax is an angular nudge, never a camera swing: clamp the resulting
      // view rotation to 1.5 degrees before the (much larger) desk dolly.
      var ox = px * 0.36, oy = py * 0.2, lx = px * 0.08, ly = py * 0.05;
      dirA.subVectors(baseLook, basePos).normalize();
      dirB.set(baseLook.x + lx - basePos.x - ox, baseLook.y + ly - basePos.y - oy, baseLook.z - basePos.z).normalize();
      var angle = Math.acos(clamp(dirA.dot(dirB), -1, 1));
      if (angle > PARALLAX_MAX) {
        var f = PARALLAX_MAX / angle;
        ox *= f; oy *= f; lx *= f; ly *= f;
      }
      var typing = cameraMode === 'typing';
      dolly += (((cameraMode === 'desk' || typing) ? 1 : 0) - dolly) * Math.min(1, dt * 2.6);
      typingBlend += ((typing ? 1 : 0) - typingBlend) * Math.min(1, dt * (reduce ? 1 : 2.8));
      syncPixelScale(time);
      var desired = basePos.clone();
      desired.x += ox - dolly * 7.0;
      desired.y += oy - dolly * 2.35;
      desired.z -= dolly * 6.7;
      var desiredLook = baseLook.clone();
      desiredLook.x += lx;
      desiredLook.y += ly;
      desiredLook.z += dolly * 3.4;
      if (typingBlend > 0.001) {
        // Top-down desk shot: the typewriter paper stays framed while the rest
        // of the room remains visible around the transparent journal spread.
        var tp = new THREE.Vector3(1.42 + ox * 0.08, 5.65 + oy * 0.05, 1.92);
        var tl = new THREE.Vector3(1.42 + lx * 0.04, 4.02, 0.72);
        desired.lerp(tp, typingBlend);
        desiredLook.lerp(tl, typingBlend);
      }
      if (entryT < 1 && entryStart) {
        entryT = Math.min(1, entryT + dt / 1.35);
        var ef = entryT * entryT * (3 - 2 * entryT);
        desired.lerp(entryStart, 1 - ef);
        desiredLook.lerp(entryLook, 1 - ef);
      }
      var camSpeed = typing ? 3.6 : 3.1;
      camera.position.lerp(desired, Math.min(1, dt * camSpeed));
      lookAt.lerp(desiredLook, Math.min(1, dt * camSpeed));
      camera.lookAt(lookAt);
      if (props) props.update(dt, time, reduce);
      if (books) books.update(dt, time);
      if (writer) writer.update(dt, time, reduce);
      if (typewriter) typewriter.update(dt, time, reduce);
      if (outside) outside.update(dt, parallax, reduce);
      if (lightRays && lightRays.userData.material && !reduce) {
        lightRays.userData.material.opacity = (world.rayLevel || 0.03) * (1 + Math.sin(time * 0.7) * 0.09);
      }
      if (roomMotes && !reduce) {
        roomMotes.rotation.y += dt * 0.004;
        roomMotes.material.opacity = 0.22 + Math.sin(time * 0.5) * 0.06;
      }
      updateHover(dt);
    }
    function dispose() {
      if (hoverOutline) {
        if (hoverOutline.geometry) { try { hoverOutline.geometry.dispose(); } catch (e) {} }
        if (hoverOutline.material) { try { hoverOutline.material.dispose(); } catch (e) {} }
        hoverOutline = null;
      }
      if (outside && outside.dispose) { try { outside.dispose(); } catch (e) {} }
      if (props && props.dispose) { try { props.dispose(); } catch (e) {} }
      if (books && books.dispose) { try { books.dispose(); } catch (e) {} }
      if (writer && writer.dispose) { try { writer.dispose(); } catch (e) {} }
      if (typewriter && typewriter.dispose) { try { typewriter.dispose(); } catch (e) {} }
      if (lightRays && PM.gl && PM.gl.disposeObject) { try { PM.gl.disposeObject(lightRays); } catch (e) {} }
      if (scene) { while (scene.children.length) scene.remove(scene.children[0]); }
      tracked.forEach(function (o) { try { o.dispose && o.dispose(); } catch (e) {} });
      tracked = [];
      interactives = []; hovered = null;
      scene = null; camera = null; world = null; props = null; books = null; outside = null; roomMotes = null;
      writer = null; typewriter = null; lightRays = null;
    }
    var pixelPref = (PM.game && PM.game.state().settings.roomPixels) || 'medium';
    pixelPreference = pixelPref;
    var postConfig = {
      pixelScale: pixelPref === 'chunky' ? 4 : pixelPref === 'fine' ? 2 : 3,
      posterise: 0.5, outline: 0.34, bloom: 0.55, vignette: 0.62,
      grain: 0.05, dither: 0.045, tint: '#FFF3D0', tintAmount: 0.12
    };
    roomPost = postConfig;
    PM.gl.register('room', {
      scene: scene, camera: camera, host: canvasHost, frame: frame, resize: resize,
      dispose: dispose, reduce: false, post: postConfig,
      onDeactivate: function () { setHover(null, false); }
    });
    applyPostMood(PM.roomMood.values(), PM.roomMood.currentId());
    frameFn = frame;
    built3D = !!PM.gl.mount('room', canvasHost);
    if (!built3D) {
      PM.gl.unregister('room', true);
      return false;
    }
    PM.gl.activate('room');
    return true;
  }

  function applyCosmetics() {
    if (!props || !props.setCosmetics || !PM.game || !PM.config) return;
    var rank = PM.game.rank(), list = PM.config.rankCosmetics || [], data = null;
    for (var i = 0; i < list.length; i++) if (list[i].id === rank.id) data = list[i];
    if (!data && list.length) data = list[0];
    if (data) props.setCosmetics(data);
  }

  var POST_PRESETS = {
    sunny: { posterise: 0.38, outline: 0.26, bloom: 0.42, dither: 0.03, tint: 0.08 },
    dusk: { posterise: 0.5, outline: 0.32, bloom: 0.68, dither: 0.045, tint: 0.14 },
    rain: { posterise: 0.62, outline: 0.4, bloom: 0.36, dither: 0.06, tint: 0.16 },
    hail: { posterise: 0.72, outline: 0.46, bloom: 0.48, dither: 0.07, tint: 0.2 },
    city: { posterise: 0.66, outline: 0.38, bloom: 0.82, dither: 0.055, tint: 0.2 },
    candle: { posterise: 0.56, outline: 0.3, bloom: 0.9, dither: 0.04, tint: 0.18 },
    beach: { posterise: 0.34, outline: 0.24, bloom: 0.5, dither: 0.028, tint: 0.07 }
  };
  function applyPostMood(values, id) {
    if (!roomPost || !values) return;
    var p = POST_PRESETS[id] || POST_PRESETS.sunny;
    roomPost.posterise = p.posterise;
    roomPost.outline = p.outline;
    roomPost.bloom = p.bloom;
    roomPost.dither = p.dither;
    roomPost.tintAmount = p.tint;
    var c = color(values.sun || values.skyBottom || '#FFF3D0');
    roomPost.tint = '#' + c.getHexString();
    if (PM.gl && PM.gl.invalidate) PM.gl.invalidate('room');
  }
  function syncPixelScale(time) {
    if (!roomPost || (time && time * 1000 < autoPixelUntil)) return;
    var want = pixelPreference === 'chunky' ? 4 : pixelPreference === 'fine' ? 2 : 3;
    if (cameraMode === 'desk') want = Math.max(1, want - 1);
    if (roomPost.pixelScale !== want) {
      roomPost.pixelScale = want;
      if (PM.gl && PM.gl.resize) PM.gl.resize('room');
    }
  }
  function applyMood(values, id) {
    if (!world || !values) return;
    function c(v, fallback) { return color(v || fallback); }
    if (scene && scene.fog) {
      scene.fog.color.copy(c(values.fog, '#D7D2B6'));
      scene.fog.near = Number(values.fogNear) || 22;
      scene.fog.far = Number(values.fogFar) || 62;
    }
    world.ambient.color.copy(c(values.skyBottom, '#F7E8BE'));
    world.ambient.intensity = 0.24 + (Number(values.ambient) || 0.5);
    world.key.color.copy(c(values.sun, '#FFF3B4'));
    world.key.intensity = 0.2 + (Number(values.skyLight) || 0.7);
    world.interior.intensity = 0.18 + (Number(values.interior) || 0.4) * 0.65;
    world.interior.color.copy(c(values.sun, '#FFD98A'));
    if (outside) outside.setMood(values);
    if (props) props.setMood(values);
    if (books) books.setMood(values);
    if (writer && writer.setMood) writer.setMood(values);
    if (typewriter && typewriter.setMood) typewriter.setMood(values);
    if (lightRays && lightRays.userData.material) {
      lightRays.userData.material.color.copy(c(values.sun, '#FFF0C8'));
      world.rayLevel = 0.018 + (Number(values.skyLight) || 0.5) * 0.046;
    }
    if (roomMotes) roomMotes.material.color.copy(c(values.particleColor, '#FFF0BE'));
    applyPostMood(values, id);
    if (stage && id) stage.setAttribute('data-mood', id);
  }

  var RAIL_ICONS = {
    shelf: 'M2 3h16v3H2zM2 8h16v3H2zM2 13h16v4H2zM4 4h2v1H4zM4 9h2v1H4zM4 14h2v2H4z',
    pages: 'M3 2h14v16H3zM6 5h8v1H6zM6 8h8v1H6zM6 11h5v1H6z',
    decorate: 'M10 1l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM3 14l1 2 2 1-2 1-1 2-1-2-2-1 2-1z',
    bind: 'M3 3h14v14H3zM6 3v14M8 7h6v1H8zM8 10h6v1H8z',
    sheet: 'M4 2h12v16H4zM6 5h8v1H6zM6 8h8v1H6zM6 11h6v1H6z',
    mood: 'M2 12a8 8 0 1 1 16 0H2zM5 9h2M9 6h2M13 9h2M10 2v3',
    sound: 'M2 8h3l4-4v12l-4-4H2zM12 6c2 2 2 6 0 8M14 4c4 4 4 8 0 12',
    typewriter: 'M3 4h14v7H3zM6 11h8v6H6zM8 13h4v1H8zM2 17h16v2H2zM12 6h3v1h-3z',
    help: 'M7 2h6v3H7zM5 5h10v3H5zM7 8h6v4H7zM7 14h6v2H7z'
  };
  function iconRail() {
    var rail = h('div', { class: 'room-icon-rail', role: 'toolbar', 'aria-label': 'Room tools', 'aria-orientation': 'vertical' });
    var items = [
      { id: 'shelf', label: 'Shelf', action: function () { showHint(false); if (R.focusShelf) R.focusShelf(); if (keyShelfHost) { var b = keyShelfHost.querySelector('button'); if (b) b.focus(); } } },
      { id: 'pages', label: 'Pages', action: function () { if (opts.onAction) opts.onAction('pages'); } },
      { id: 'decorate', label: 'Decorate', action: function () { if (opts.onAction) opts.onAction('decorate'); } },
      { id: 'bind', label: 'Bind booklet', action: function () { if (opts.onAction) opts.onAction('bind'); } },
      { id: 'sheet', label: 'New sheet', action: function () { if (opts.onAction) opts.onAction('newpage'); } },
      { id: 'typewriter', label: 'Typewriter', action: function () { if (opts.onTypewriter) opts.onTypewriter(); else if (opts.onAction) opts.onAction('typewriter'); } },
      { id: 'mood', label: 'Mood', action: function () { var d = stage && stage.querySelector('.room-mood-chip.is-active, .room-mood-chip[aria-pressed="true"], .room-mood-chip'); if (d) d.focus(); } },
      { id: 'sound', label: 'Sound', action: function () { if (PM.sound && PM.sound.ambienceToggle) PM.sound.ambienceToggle(); } },
      { id: 'help', label: 'Help', action: function () { showHint(true); } }
    ];
    function showHint(force) {
      if (hintCard) { if (hintCard.parentNode) hintCard.parentNode.removeChild(hintCard); hintCard = null; if (!force) return; }
      if (!stage) return;
      hintCard = h('aside', { class: 'room-hint-card', role: 'note', 'aria-label': 'Caveat tip' },
        h('span', { class: 'bracket-label', text: '<CAVEAT_SAYS>_' }),
        h('strong', { text: 'Mind the corners.' }),
        h('p', { class: 'hand', text: '↳ pull out a journal, set the mood, press any key. The lamp, radio, cat, curtains and window answer a click too.' }),
        h('button', {
          type: 'button', class: 'btn btn-ghost room-hint-close', text: 'GOT IT',
          onclick: function () {
            if (PM.game) PM.game.setSetting('roomHintSeen', true);
            if (hintCard && hintCard.parentNode) hintCard.parentNode.removeChild(hintCard);
            hintCard = null;
          }
        })
      );
      stage.appendChild(hintCard);
    }
    items.forEach(function (item) {
      var btn = h('button', {
        type: 'button', class: 'room-rail-btn', 'data-tool': item.id,
        'aria-label': item.label, 'aria-pressed': 'false',
        onclick: function () {
          if (PM.sound) PM.sound.play('click');
          item.action();
        }
      }, h('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true', shapeRendering: 'crispEdges' },
        h('path', { d: RAIL_ICONS[item.id], fill: 'currentColor' })),
        h('span', { class: 'room-rail-tip', 'aria-hidden': 'true', text: item.label.toUpperCase() }));
      rail.appendChild(btn);
    });
    rail._showHint = showHint;
    return rail;
  }
  function renderKeyProxies() {
    if (!keyShelfHost || !keyShelfHost.parentNode) return;
    keyShelfHost.textContent = '';
    keyShelfHost.appendChild(h('span', { class: 'room-key-note mono', text: 'SHELF' }));
    (opts.getBooks ? opts.getBooks() : []).forEach(function (b) {
      var label = (b && b.title) || 'Untitled book';
      keyShelfHost.appendChild(h('button', {
        type: 'button', class: 'room-key-proxy',
        'aria-label': 'Take book: ' + label,
        text: 'BOOK · ' + label.slice(0, 22).toUpperCase(),
        onclick: function () { if (opts.onBook) opts.onBook(b.id); }
      }));
    });
    keyShelfHost.appendChild(h('button', {
      type: 'button', class: 'room-key-proxy',
      'aria-label': 'Change room mood preset',
      text: 'MOOD PRESET · NEXT',
      onclick: function () { if (PM.roomMood) PM.roomMood.step(1); }
    }));
    keyShelfHost.appendChild(h('button', {
      type: 'button', class: 'room-key-proxy',
      'aria-label': 'Bind a new book',
      text: '+ NEW BOOK',
      onclick: function () { if (opts.onNewBook) opts.onNewBook(); }
    }));
  }
  function showHintCard() {
    var s = (PM.game && PM.game.state().settings) || {};
    if (s.roomHintSeen || !stage || !railEl) return;
    if (typeof railEl._showHint === 'function') railEl._showHint(true);
  }

  // The paper panel is sized from the real fixed chrome, not guessed media
  // queries. This keeps the toolbar fully reserved at every viewport size.
  function measureBands() {
    if (!stage) return;
    var top = document.querySelector('.topbar');
    var navTop = document.querySelector('.nav-desktop');
    var navBottom = document.querySelector('.tabbar');
    var topH = top ? Math.ceil(top.getBoundingClientRect().bottom) : 68;
    if (navTop && getComputedStyle(navTop).display !== 'none') {
      topH = Math.max(topH, Math.ceil(navTop.getBoundingClientRect().bottom));
    }
    var hudH = (typingHud && !typingHud.hidden) ? Math.ceil(typingHud.getBoundingClientRect().height) : 72;
    var bottomChrome = 12;
    if (navBottom && getComputedStyle(navBottom).display !== 'none') {
      bottomChrome += Math.ceil(navBottom.getBoundingClientRect().height);
    }
    stage.style.setProperty('--topnav-h', Math.max(0, topH) + 'px');
    stage.style.setProperty('--toolbar-h', Math.max(0, hudH + bottomChrome) + 'px');
  }
  function watchBands() {
    if (bandObserver) return;
    if (typeof ResizeObserver !== 'undefined') {
      bandObserver = new ResizeObserver(function () { measureBands(); });
      [document.querySelector('.topbar'), document.querySelector('.nav-desktop'),
        document.querySelector('.tabbar'), typingHud].forEach(function (el) {
        if (el) bandObserver.observe(el);
      });
    } else {
      listen(window, 'resize', measureBands);
    }
    measureBands();
    requestAnimationFrame(measureBands);
  }

  function buildDom(root) {
    var canvasHostEl = h('div', { class: 'room-canvas-host' });
    var fallback = h('div', { class: 'room-fallback' },
      h('div', { class: 'room-fallback-sky', 'aria-hidden': 'true' },
        h('span', { class: 'room-fx room-fx-rain' }),
        h('span', { class: 'room-fx room-fx-stars' })),
      h('div', { class: 'room-fallback-head' },
        h('span', { class: 'bracket-label', text: '<FIELD_JOURNAL>_' }),
        h('h1', { id: 'journal-title', 'data-main-heading': '', text: 'JOURNAL' }),
        h('p', { class: 'hand', text: '↳ a quiet room for the days in between' })),
      h('div', { id: 'room-fallback', class: 'room-fallback-grid j-shelf' })
    );
    var moodHost = h('div', { class: 'room-mood-host' });
    var label = h('div', { class: 'room-hover-label mono', role: 'status', 'aria-live': 'polite' });
    label.hidden = true;
    sheetTitle = h('strong', { class: 'room-sheet-title mono', text: 'JOURNAL' });
    var back = h('button', {
      type: 'button', class: 'btn room-putback', 'data-sound': 'page', text: '↩ PUT BACK',
      onclick: function () {
        if (PM.sound) PM.sound.play('page');
        if (opts.onAction) opts.onAction('putback');
      }
    });
    var sheet = h('div', { class: 'room-sheet' },
      h('div', { class: 'room-sheet-head' }, sheetTitle, back),
      h('div', { class: 'room-sheet-scroll' }, opts.content || h('div'))
    );
    sheetEl = sheet;
    var keyHost = h('div', { class: 'room-keyboard-path', role: 'group', 'aria-label': 'Shelf books and mood dial' });
    railEl = iconRail();
    soundBtn = railEl.querySelector('[data-tool="sound"]');
    typingHudPage = h('span', { class: 'room-type-hud-page mono', text: 'PAGE 01 / 01' });
    typingHudWords = h('span', { class: 'room-type-hud-words mono', text: '0 WORDS' });
    typingHudSave = h('span', { class: 'room-type-hud-save mono', text: 'SAVED', 'aria-live': 'polite' });
    typingHudTrayPanel = h('div', { class: 'room-type-tray', hidden: true });
    typingHudTray = h('button', {
      type: 'button', class: 'btn room-type-btn', 'aria-expanded': 'false', text: 'STICKERS / EMOJI',
      onclick: function () {
        var open = typingHudTrayPanel.hidden;
        typingHudTrayPanel.hidden = !open;
        typingHudTray.setAttribute('aria-expanded', String(open));
        if (opts.onTypingTray) opts.onTypingTray(open);
      }
    });
    typingHudDone = h('button', {
      type: 'button', class: 'btn btn-primary room-type-btn room-type-done', text: 'DONE',
      onclick: function () { R.exitTyping(true); }
    });
    var typingHudEsc = h('button', {
      type: 'button', class: 'btn room-type-btn', text: 'ESC EXIT', 'aria-label': 'Exit typing mode',
      onclick: function () { R.exitTyping(false); }
    });
    typingHud = h('div', { class: 'room-typing-hud', hidden: true, 'aria-label': 'Typing mode controls' },
      h('div', { class: 'room-type-hud-left' }, typingHudEsc, typingHudPage, typingHudWords, typingHudSave),
      h('div', { class: 'room-type-hud-right' }, typingHudTray, typingHudDone),
      typingHudTrayPanel
    );
    typingTrayBody = h('div', { class: 'room-typing-tray-body' });
    var typingTrayClose = h('button', {
      type: 'button', class: 'btn btn-icon', 'aria-label': 'Close sticker and emoji tray', text: '×',
      onclick: function () { R.closeTypingTray(); }
    });
    typingTray = h('aside', {
      class: 'room-typing-tray', hidden: true, 'aria-label': 'Stickers and emoji tray', role: 'dialog'
    },
      h('div', { class: 'room-typing-tray-head' },
        h('strong', { class: 'mono', text: 'INSERT AT CARET' }), typingTrayClose),
      typingTrayBody
    );
    stage = h('section', { class: 'room-stage', 'aria-label': 'Procedural journal study room' },
      h('h1', { class: 'room-sr-title', 'data-main-heading': '', text: 'JOURNAL' }),
      canvasHostEl, fallback, label, railEl, keyHost, moodHost, sheet, typingHud, typingTray);
    root.insertBefore(stage, root.firstChild);
    canvasHost = canvasHostEl;
    labelEl = label;
    keyShelfHost = keyHost;
    renderKeyProxies();
    if (PM.roomMood && PM.roomMood.controls) PM.roomMood.controls(moodHost);
    watchBands();
    return stage;
  }

  function onMove(e) {
    if (reduce || !built3D) return;
    var r = canvasHost.getBoundingClientRect();
    parallax.tx = clamp(((e.clientX - r.left) / Math.max(1, r.width) - 0.5) * 2, -1, 1);
    parallax.ty = clamp(((e.clientY - r.top) / Math.max(1, r.height) - 0.5) * 2, -1, 1);
  }
  function onPointerMove(e) {
    if (!built3D) return;
    onMove(e); moveLabel(e);
    setHover(pickAt(e), true);
  }
  function onPointerLeave() { setHover(null, false); }
  function onClick(e) {
    if (!built3D) return;
    var entry = pickAt(e);
    if (!entry) return;
    if (PM.sound) PM.sound.play(entry.sound || 'click');
    if (typeof entry.action === 'function') entry.action();
  }
  function onOrient(e) {
    if (reduce || !built3D) return;
    parallax.tx = clamp((Number(e.gamma) || 0) / 48, -0.6, 0.6);
    parallax.ty = clamp(((Number(e.beta) || 45) - 45) / 60, -0.6, 0.6);
  }
  function onKey(e) {
    if (!active) return;
    if (e.key === 'Escape' && cameraMode === 'typing') {
      if (document.querySelector('.dlg-backdrop, .fb-viewer')) return;
      e.preventDefault();
      R.exitTyping(false);
      return;
    }
    if (!PM.roomMood) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('.dlg-backdrop, .fb-viewer')) return;
    e.preventDefault();
    PM.roomMood.step(e.key === 'ArrowLeft' ? -1 : 1);
  }
  function listen(target, name, fn, capture) {
    target.addEventListener(name, fn, capture);
    listeners.push(function () { target.removeEventListener(name, fn, capture); });
  }

  R.attach = function (root, config) {
    if (!root) return null;
    opts = config || {};
    active = true;
    reduce = !!(PM.ui && PM.ui.reducedMotion && PM.ui.reducedMotion());
    var initialQuality = (PM.game && PM.game.state().settings.roomQuality);
    quality = initialQuality === 'high' ? 'high' : initialQuality === 'balanced' ? 'balanced' : 'low';
    buildDom(root);
    showHintCard();
    listen(document, 'keydown', onKey);
    if (PM.gl && PM.gl.setQuality) PM.gl.setQuality(quality);
    if (!PM.gl || !PM.gl.ensure || !PM.gl.ensure() || !THREE) {
      stage.classList.add('is-fallback');
      built3D = false;
    } else {
      built3D = buildScene();
      stage.classList.toggle('is-fallback', !built3D);
    }
    if (!built3D) {
      if (canvasHost) canvasHost.hidden = true;
    } else {
      listen(canvasHost, 'pointermove', onPointerMove, { passive: true });
      listen(canvasHost, 'pointerleave', onPointerLeave);
      listen(canvasHost, 'click', onClick);
      listen(window, 'pointermove', onMove, { passive: true });
      listen(window, 'deviceorientation', onOrient);
    }
    moodOff = PM.roomMood ? PM.roomMood.onChange(function (detail) {
      applyMood(detail.values, detail.id);
    }) : null;
    listen(document, 'pm:xp', applyCosmetics);
    listen(document, 'pm:rankup', applyCosmetics);
    listen(document, 'pm:settings', function (e) {
      var key = e && e.detail && e.detail.key;
      if (key === 'roomQuality' || !key) {
        var rq = (PM.game && PM.game.state().settings.roomQuality);
        var next = rq === 'high' ? 'high' : rq === 'balanced' ? 'balanced' : 'low';
        if (next !== quality) {
          quality = next;
          if (PM.gl) PM.gl.setQuality(quality);
          if (world) {
            world.key.castShadow = quality === 'high' && !reduce;
            world.key.shadow.mapSize.set(quality === 'high' ? 1024 : 512, quality === 'high' ? 1024 : 512);
          }
          if (outside && outside.setQuality) outside.setQuality(quality);
          if (roomMotes && roomMotes.geometry && roomMotes.geometry.setDrawRange) {
            roomMotes.geometry.setDrawRange(0, quality === 'high' ? 54 : 20);
          }
        }
      }
    });
    listen(document, 'pm:pixel', function (e) {
      if (e && e.detail && e.detail.auto && roomPost) autoPixelUntil = performance.now() + 5000;
    });
    listen(document, 'pm:settings', function (e) {
      var key = e && e.detail && e.detail.key;
      if (key === 'roomPixels' || !key) {
        var s = (PM.game && PM.game.state().settings) || {};
        pixelPreference = s.roomPixels || 'medium';
        autoPixelUntil = 0;
        if (roomPost) syncPixelScale(0);
      }
    });
    listen(document, 'pm:quality', function (e) {
      quality = e && e.detail && e.detail.quality === 'high' ? 'high' : e && e.detail && e.detail.quality === 'balanced' ? 'balanced' : 'low';
      if (outside && outside.setQuality) outside.setQuality(quality);
      if (world) world.key.castShadow = quality === 'high' && !reduce;
      if (roomMotes && roomMotes.geometry && roomMotes.geometry.setDrawRange) {
        roomMotes.geometry.setDrawRange(0, quality === 'high' ? 54 : 20);
      }
    });
    if (world && PM.gl) {
      world.key.castShadow = quality === 'high' && !reduce;
      world.key.shadow.mapSize.set(quality === 'high' ? 1024 : 512, quality === 'high' ? 1024 : 512);
      world.key.shadow.radius = 3;
    }
    applyMood(PM.roomMood.values(), PM.roomMood.currentId());
    applyCosmetics();
    if (PM.sound && PM.sound.ambienceScene) PM.sound.ambienceScene(true);
    return stage;
  };

  R.leave = function () {
    if (!active) return;
    active = false;
    listeners.forEach(function (off) { try { off(); } catch (e) {} });
    listeners = [];
    if (bandObserver) { try { bandObserver.disconnect(); } catch (e) {} bandObserver = null; }
    if (moodOff) { moodOff(); moodOff = null; }
    if (PM.sound && PM.sound.ambienceBoost) PM.sound.ambienceBoost(false);
    if (PM.sound && PM.sound.ambienceScene) PM.sound.ambienceScene(false);
    if (PM.gl && PM.gl.active() === 'room') PM.gl.deactivate('room');
    if (PM.gl) PM.gl.unregister('room', true);
    frameFn = null;
    built3D = false;
    if (stage && stage.parentNode) stage.parentNode.removeChild(stage);
    stage = null; canvasHost = null; labelEl = null;
    keyShelfHost = null; hintCard = null; sheetTitle = null; sheetEl = null;
    railEl = null; soundBtn = null;
    roomPost = null; autoPixelUntil = 0;
    typingHud = null; typingHudPage = null; typingHudWords = null; typingHudSave = null;
    typingHudTray = null; typingHudTrayPanel = null; typingHudDone = null; typingOnExit = null;
    typingTray = null; typingTrayBody = null;
    writer = null; typewriter = null; lightRays = null;
    entryStart = null; entryLook = null; entryT = 0;
    cameraMode = 'shelf'; dolly = 0; typingBlend = 0;
    parallax.x = parallax.y = parallax.tx = parallax.ty = 0;
    interactives = []; hovered = null; hoverOutline = null;
    opts = {};
  };
  R.active = function () { return active; };
  R.is3D = function () { return built3D; };
  R.isFallback = function () { return active && !built3D; };
  R.showReading = function (title) {
    if (!stage) return;
    if (sheetTitle && title) sheetTitle.textContent = String(title).toUpperCase();
    stage.classList.add('is-reading');
    if (sheetEl) sheetEl.classList.add('is-open');
    if (cameraMode !== 'typing') cameraMode = 'desk';
  };
  R.hideReading = function () {
    if (!stage) return;
    if (cameraMode === 'typing') R.exitTyping(false);
    stage.classList.remove('is-reading');
    if (sheetEl) sheetEl.classList.remove('is-open');
    cameraMode = 'shelf';
  };
  R.focusDesk = R.showReading;
  R.focusShelf = R.hideReading;
  R.enterTyping = function (config) {
    if (!stage) return;
    config = config || {};
    typingOnExit = config.onExit || null;
    stage.classList.add('is-reading', 'is-typing');
    if (sheetEl) sheetEl.classList.add('is-open');
    if (typingHud) typingHud.hidden = false;
    if (typingHudTrayPanel) { typingHudTrayPanel.hidden = true; if (typingHudTray) typingHudTray.setAttribute('aria-expanded', 'false'); }
    if (typingTray) typingTray.hidden = true;
    cameraMode = 'typing';
    if (config.title && sheetTitle) sheetTitle.textContent = String(config.title).toUpperCase();
    R.setTypingHud(config.hud || {});
    measureBands();
    requestAnimationFrame(measureBands);
  };
  R.exitTyping = function (done) {
    if (cameraMode !== 'typing' && !(stage && stage.classList.contains('is-typing'))) return;
    var cb = typingOnExit;
    typingOnExit = null;
    if (stage) stage.classList.remove('is-typing', 'is-type-mode');
    if (typingHud) typingHud.hidden = true;
    if (typingHudTrayPanel) typingHudTrayPanel.hidden = true;
    if (typingTray) typingTray.hidden = true;
    if (typingHudTray) typingHudTray.setAttribute('aria-expanded', 'false');
    cameraMode = 'desk';
    if (typeof cb === 'function') { try { cb(!!done); } catch (e) {} }
  };
  R.isTyping = function () { return cameraMode === 'typing'; };
  R.setTypingHud = function (hud) {
    hud = hud || {};
    if (typingHudPage && hud.page != null) typingHudPage.textContent = String(hud.page);
    if (typingHudWords && hud.words != null) typingHudWords.textContent = String(hud.words);
    if (typingHudSave && hud.save != null) typingHudSave.textContent = String(hud.save);
  };
  R.getTypingTrayPanel = function () { return typingHudTrayPanel; };
  R.getTypingTray = function () { return typingTray; };
  R.getTypingTrayBody = function () { return typingTrayBody; };
  R.setTypingTrayOpen = function (open) {
    if (typingTray) typingTray.hidden = !open;
    if (typingHudTrayPanel) typingHudTrayPanel.hidden = !!open;
    if (typingHudTray) typingHudTray.setAttribute('aria-expanded', String(!!open));
    measureBands();
  };
  R.closeTypingTray = function () {
    R.setTypingTrayOpen(false);
    if (typingHudTray) { try { typingHudTray.focus({ preventScroll: true }); } catch (e) { typingHudTray.focus(); } }
  };
  R.applyMood = applyMood;
  // M5 bridge: the desk UI drives the same 3D machine used by the room. All of
  // these are no-ops in the 2D fallback so writing always keeps working.
  R.machine = function () { return built3D ? typewriter : null; };
  R.machineAction = function (name, value) {
    if (!typewriter || typeof typewriter[name] !== 'function') return false;
    typewriter[name](value);
    return true;
  };
  R.setMachineMode = function (mode, exploded) {
    if (typewriter) {
      if (typeof typewriter.setMode === 'function') typewriter.setMode(mode);
      if (typeof typewriter.setExploded === 'function') typewriter.setExploded(!!exploded);
    }
    if (writer && typeof writer.setMode === 'function') writer.setMode(mode === 'mechanism' ? 'mechanism' : 'write');
    if (stage) stage.classList.toggle('is-mechanism', mode === 'mechanism');
  };
  R.refreshBooks = function () {
    renderKeyProxies();
    if (books && books.refresh) books.refresh(opts.getBooks ? opts.getBooks() : []);
  };
  R.refreshStamps = function (list) { if (props && props.refreshStamps) props.refreshStamps(list); };
  R.tossPage = function () { if (props && props.tossPage) props.tossPage(); };
  R.pickBook = function (id) { return books && books.pick ? books.pick(id) : Promise.resolve(false); };
  R.putBookBack = function () { if (books && books.unpick) books.unpick(); R.hideReading(); };
  R.showBookTypes = function (callback) {
    if (stage) stage.classList.add('is-picking');
    if (books && books.showTypes) books.showTypes(callback); else if (callback) callback(null);
  };
  R.hideBookTypes = function () {
    if (stage) stage.classList.remove('is-picking');
    if (books && books.hideTypes) books.hideTypes();
  };
})();
