(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var O = PM.roomOutside = PM.roomOutside || {};

  function col(v, fallback) {
    if (!THREE) return v || fallback;
    try { return (v && v.isColor) ? v.clone() : new THREE.Color(v || fallback); }
    catch (e) { return new THREE.Color(fallback); }
  }
  function setColor(mat, v, fallback) {
    if (!mat || !mat.color) return;
    var c = col(v, fallback);
    mat.color.copy(c);
  }
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  function skyGeometry(w, h) {
    var g = new THREE.PlaneGeometry(w, h, 1, 1);
    var colors = new Float32Array(12);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return g;
  }
  function paintSky(geo, top, bottom) {
    var a = col(top, '#7FBCE0'), b = col(bottom, '#F7E8BE'), arr = geo.attributes.color.array;
    // PlaneGeometry vertex order: top-left, top-right, bottom-left, bottom-right.
    [a, a, b, b].forEach(function (c, i) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; });
    geo.attributes.color.needsUpdate = true;
  }
  function hills(color, seed, width, height, z) {
    var r = rng(seed), pts = [], n = 16;
    for (var i = 0; i < n; i++) {
      var x = -width / 2 + i * width / (n - 1);
      var y = 0.5 + r() * height + Math.sin(i * 0.7 + seed) * height * 0.35;
      pts.push([x, y]);
    }
    var verts = [], baseY = -3;
    for (var j = 0; j < pts.length - 1; j++) {
      verts.push(pts[j][0], baseY, z, pts[j + 1][0], baseY, z, pts[j][0], pts[j][1], z);
      verts.push(pts[j + 1][0], baseY, z, pts[j + 1][0], pts[j][1], z, pts[j][0], pts[j][1], z);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return g;
  }

  function build(opts) {
    opts = opts || {};
    var quality = opts.quality === 'high' ? 'high' : 'low';
    var values = opts.values || PM.roomMood.values();
    var root = new THREE.Group();
    root.position.set(3.25, 0, -8.1);
    root.renderOrder = -1;

    var skyGeo = skyGeometry(46, 24);
    paintSky(skyGeo, values.skyTop, values.skyBottom);
    var skyMat = new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, fog: false, side: THREE.DoubleSide });
    var sky = new THREE.Mesh(skyGeo, skyMat);
    sky.position.set(0, 6.2, -25);
    root.add(sky);

    var sunMat = new THREE.MeshBasicMaterial({ color: col(values.sun, '#FFF3B4'), transparent: true, opacity: 0.94, fog: false, depthWrite: false });
    var sun = new THREE.Mesh(new THREE.CircleGeometry(1.45, 20), sunMat);
    sun.position.set(-8.5, Number(values.sunY) || 8, -23.8);
    root.add(sun);
    var halo = new THREE.Mesh(new THREE.RingGeometry(1.7, 2.1, 20), new THREE.MeshBasicMaterial({
      color: col(values.sun, '#FFF3B4'), transparent: true, opacity: 0.24, fog: false, depthWrite: false, side: THREE.DoubleSide
    }));
    halo.position.copy(sun.position); halo.position.z += 0.02;
    root.add(halo);

    var farLayer = new THREE.Group(), midLayer = new THREE.Group(), nearLayer = new THREE.Group();
    root.add(farLayer, midLayer, nearLayer);

    var farMat = new THREE.MeshBasicMaterial({ color: col(values.land2, '#6F8A50'), fog: false, side: THREE.DoubleSide });
    var farHills = new THREE.Mesh(hills(col(values.land2, '#6F8A50'), 7, 46, 3.2, -20), farMat);
    farHills.position.y = 2.4; farLayer.add(farHills);
    var midMat = new THREE.MeshBasicMaterial({ color: col(values.land, '#8FA862'), fog: false, side: THREE.DoubleSide });
    var midHills = new THREE.Mesh(hills(col(values.land, '#8FA862'), 19, 42, 2.1, -17), midMat);
    midHills.position.y = 1.6; midLayer.add(midHills);

    var country = new THREE.Group();
    midLayer.add(country);
    var treeMat = new THREE.MeshBasicMaterial({ color: '#435C3E', fog: false });
    var trunkMat = new THREE.MeshBasicMaterial({ color: '#6B4B35', fog: false });
    for (var t = 0; t < 14; t++) {
      var tx = -18 + t * 2.75 + (t % 2 ? 0.5 : -0.4);
      var th = 1.5 + (t % 3) * 0.45;
      var trunk = new THREE.Mesh(new THREE.BoxGeometry(0.18, th * 0.45, 0.18), trunkMat);
      trunk.position.set(tx, th * 0.2, -15.5 + (t % 3)); country.add(trunk);
      var crown = new THREE.Mesh(new THREE.ConeGeometry(0.7 + (t % 2) * 0.2, th, 6), treeMat);
      crown.position.set(tx, th * 0.78, -15.5 + (t % 3)); country.add(crown);
    }
    var field = new THREE.Mesh(new THREE.PlaneGeometry(46, 6), new THREE.MeshBasicMaterial({ color: '#7E9458', fog: false }));
    field.position.set(0, -1.2, -14.4); country.add(field);

    var city = new THREE.Group();
    midLayer.add(city);
    var cityMat = new THREE.MeshBasicMaterial({ color: '#1B2440', fog: false });
    var windowMat = new THREE.MeshBasicMaterial({ color: '#F6D98A', fog: false });
    for (var b = 0; b < 18; b++) {
      var bw = 1.2 + (b % 4) * 0.28, bh = 3 + (b * 7 % 9);
      var tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 1.2), cityMat);
      tower.position.set(-18 + b * 2.1, bh / 2 - 1.4, -16.5 - (b % 3)); city.add(tower);
      for (var w = 0; w < 3; w++) {
        var win = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.26), windowMat);
        win.position.set(tower.position.x - 0.3 + w * 0.3, tower.position.y + 0.6 - (w % 2) * 0.8, tower.position.z + 0.61);
        city.add(win);
      }
    }

    var sea = new THREE.Mesh(new THREE.PlaneGeometry(46, 7), new THREE.MeshBasicMaterial({ color: '#7FB3A4', fog: false }));
    sea.position.set(0, -1.4, -15.2);
    midLayer.add(sea);

    var clouds = new THREE.Group();
    farLayer.add(clouds);
    var cloudMat = new THREE.MeshBasicMaterial({ color: '#F6EDD7', transparent: true, opacity: 0.72, fog: false, depthWrite: false });
    for (var c = 0; c < 6; c++) {
      var puff = new THREE.Group();
      for (var q = 0; q < 3; q++) {
        var cube = new THREE.Mesh(new THREE.BoxGeometry(1.8 + q * 0.5, 0.7, 0.4), cloudMat);
        cube.position.set(q * 1.1 - 1, (q % 2) * 0.25, 0); puff.add(cube);
      }
      puff.position.set(-17 + c * 7, 7 + (c % 3) * 1.7, -22);
      clouds.add(puff);
    }

    var particleGeo = new THREE.BoxGeometry(0.06, 0.32, 0.06);
    var particleMat = new THREE.MeshBasicMaterial({
      color: col(values.particleColor, '#FFF0BE'), transparent: true, opacity: 0.7,
      depthWrite: false, fog: false
    });
    var count = 190, visibleCount = quality === 'high' ? 190 : 72;
    var particles = new THREE.InstancedMesh(particleGeo, particleMat, count);
    particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage || 35048);
    particles.frustumCulled = false;
    nearLayer.add(particles);
    var r = rng(4815), seeds = [];
    for (var i = 0; i < count; i++) {
      seeds.push({ x: r() * 34 - 17, y: r() * 17 - 2, z: -12 - r() * 9, s: 0.4 + r() * 1.6, p: r() * 6.28 });
    }
    var dummy = new THREE.Object3D(), mode = values.particle || 'dust', density = Number(values.particleCount) || 1;

    function paintParticles() {
      for (var i = 0; i < count; i++) {
        var p = seeds[i];
        dummy.position.set(p.x, p.y, p.z);
        var sz = mode === 'stars' ? 0.035 * p.s : mode === 'hail' ? 0.13 * p.s : 0.08 * p.s;
        dummy.scale.set(sz, mode === 'rain' ? 0.42 * p.s : sz, sz);
        dummy.rotation.set(0, 0, mode === 'rain' ? -0.25 : 0);
        dummy.updateMatrix();
        particles.setMatrixAt(i, dummy.matrix);
      }
      particles.instanceMatrix.needsUpdate = true;
    }
    paintParticles();

    // Storm flashes are drawn behind the window frame. A matching audio rumble
    // is fired at the same moment from the ambience engine.
    var flashMat = new THREE.MeshBasicMaterial({
      color: '#EAF4FF', transparent: true, opacity: 0, depthWrite: false,
      fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    var flash = new THREE.Mesh(new THREE.PlaneGeometry(46, 24), flashMat);
    flash.position.set(0, 6.2, -12.5);
    flash.renderOrder = 2;
    root.add(flash);
    var storm = false, nextFlash = -1, flashClock = -1, flashPeak = 0;

    var applied = { outside: '', particle: '' }, px = 0, py = 0, tx = 0, ty = 0, clock = 0;
    function setMood(v, immediate) {
      values = v || values;
      paintSky(skyGeo, values.skyTop, values.skyBottom);
      setColor(sunMat, values.sun, '#FFF3B4');
      setColor(halo.material, values.sun, '#FFF3B4');
      setColor(farMat, values.land2, '#6F8A50');
      setColor(midMat, values.land, '#8FA862');
      setColor(particleMat, values.particleColor, '#FFF0BE');
      sun.position.y = Number(values.sunY) || 8;
      halo.position.y = sun.position.y;
      var kind = values.outside || 'country';
      country.visible = kind === 'country';
      city.visible = kind === 'city';
      sea.visible = kind === 'beach';
      clouds.visible = kind === 'country' || kind === 'beach';
      cloudMat.opacity = kind === 'beach' ? 0.5 : 0.72;
      if (kind === 'dark') cloudMat.opacity = 0.14;
      storm = kind === 'storm';
      if (storm) {
        if (nextFlash < 0) nextFlash = 3 + Math.random() * 5;
      } else {
        nextFlash = -1; flashClock = -1; flashPeak = 0; flashMat.opacity = 0;
      }
      var particleKind = values.particle || 'dust';
      if (particleKind !== applied.particle) {
        mode = particleKind;
        applied.particle = particleKind;
        particles.visible = particleKind !== 'spray' || count > 0;
        particleGeo.dispose();
        particleGeo = particleKind === 'hail' ? new THREE.IcosahedronGeometry(0.08, 0)
          : particleKind === 'stars' ? new THREE.BoxGeometry(0.09, 0.09, 0.09)
            : new THREE.BoxGeometry(0.06, 0.32, 0.06);
        particles.geometry = particleGeo;
        paintParticles();
      }
      density = Number(values.particleCount) || 1;
      particleMat.opacity = mode === 'stars' ? 0.86 : mode === 'rain' ? 0.52 : mode === 'hail' ? 0.8 : 0.5;
      applied.outside = kind;
      if (immediate) { px = 0; py = 0; }
    }
    function update(dt, parallax, reduce) {
      clock += dt;
      if (storm) {
        if (nextFlash > 0) nextFlash -= dt;
        if (nextFlash <= 0) {
          nextFlash = 5 + Math.random() * 7;
          flashClock = 0;
          if (PM.sound && PM.sound.thunder) PM.sound.thunder();
        }
        if (flashClock >= 0) {
          flashClock += dt;
          var c = flashClock;
          flashPeak = c < 0.07 ? 0.9 : c < 0.15 ? 0.05 : c < 0.26 ? 0.72
            : c < 0.42 ? 0.08 : c < 0.52 ? 0.4 : Math.max(0, 0.4 * (1 - (c - 0.52) / 0.7));
          flashMat.opacity = reduce ? 0 : flashPeak;
          if (c > 1.25) { flashClock = -1; flashPeak = 0; flashMat.opacity = 0; }
        }
      }
      tx = parallax && typeof parallax.x === 'number' ? parallax.x : 0;
      ty = parallax && typeof parallax.y === 'number' ? parallax.y : 0;
      if (!reduce) {
        px += (tx - px) * Math.min(1, dt * 2.2);
        py += (ty - py) * Math.min(1, dt * 2.2);
        clouds.position.x = px * 1.1 + Math.sin(clock * 0.07) * 0.3;
        farLayer.position.x = px * 0.55;
        midLayer.position.x = px * 1.15;
        nearLayer.position.x = px * 1.9;
        farLayer.position.y = py * 0.2;
        midLayer.position.y = py * 0.45;
        nearLayer.position.y = py * 0.8;
        if (mode === 'stars') {
          particleMat.opacity = 0.66 + Math.sin(clock * 1.2) * 0.16;
        } else if (particles.visible) {
          var speed = mode === 'rain' ? 15 : mode === 'hail' ? 21 : mode === 'spray' ? 2.4 : 0.45;
          for (var i = 0; i < count; i++) {
            var p = seeds[i];
            p.y -= speed * dt * (0.7 + p.s * 0.25);
            p.x += (mode === 'rain' || mode === 'hail' ? 1.8 : 0.22) * dt;
            if (p.y < -3) { p.y = 15 + (i % 5); p.x = -17 + ((i * 37) % 34); }
            if (p.x > 17) p.x = -17;
            dummy.position.set(p.x, p.y, p.z);
            var sz = mode === 'hail' ? 0.12 * p.s : 0.07 * p.s;
            dummy.scale.set(sz, mode === 'rain' ? 0.42 * p.s : sz, sz);
            dummy.rotation.z = mode === 'rain' ? -0.25 : clock * (mode === 'hail' ? 2 : 0.2) + p.p;
            dummy.updateMatrix();
            particles.setMatrixAt(i, dummy.matrix);
          }
          particles.instanceMatrix.needsUpdate = true;
        }
      }
      particles.count = Math.max(1, Math.floor(visibleCount * Math.min(1, density)));
    }
    function setQuality(value) {
      visibleCount = value === 'high' ? count : Math.min(72, count);
      particles.count = Math.max(1, Math.floor(visibleCount * Math.min(1, density)));
    }

    function dispose() {
      if (PM.gl && PM.gl.disposeObject) PM.gl.disposeObject(root);
      if (root.parentNode) root.parentNode.removeChild(root);
    }

    setMood(values, true);
    return { group: root, setMood: setMood, update: update, setQuality: setQuality, dispose: dispose };
  }

  O.build = build;
})();
