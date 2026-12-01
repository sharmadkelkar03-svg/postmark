(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  var THREE = window.THREE;

  // One postal van, built in world units. VAN_SCALE is the only scale applied
  // to the model: the geometry is measured once and this single value is set
  // so the finished bounding box is 4.2 units long.
  var VAN_SCALE = 1;
  var HALF_W = 1.05, HALF_L = 2.1;
  var RADIUS = 1.35;
  var MAX_SPEED = 22, ACCEL = 13, BRAKE = 21, DRAG = 1.2, GRIP = 7.5, DRIFT = 1.2, MAX_CRATES = 28;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function roundedBox(w, h, d, r) {
    // r128 has no RoundedBoxGeometry; an extruded rounded rectangle with a
    // bevel gives one closed, rounded solid without extra coplanar shells.
    var iw = Math.max(0.01, w - 2 * r), ih = Math.max(0.01, h - 2 * r);
    var x = -iw / 2, y = -ih / 2;
    var shape = new THREE.Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + iw - r, y);
    shape.quadraticCurveTo(x + iw, y, x + iw, y + r);
    shape.lineTo(x + iw, y + ih - r);
    shape.quadraticCurveTo(x + iw, y + ih, x + iw - r, y + ih);
    shape.lineTo(x + r, y + ih);
    shape.quadraticCurveTo(x, y + ih, x, y + ih - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    var depth = Math.max(0.01, d - 2 * r);
    var geo = new THREE.ExtrudeGeometry(shape, {
      depth: depth, steps: 1, curveSegments: 4,
      bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 2
    });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    return geo;
  }

  function create(opts) {
    opts = opts || {};
    var theme = opts.theme || 'midnight', world = opts.world || null;
    var dusk = theme === 'midnight' || theme === 'phosphor' || theme === 'vintage';
    var p = D.world.palette(theme);
    var group = new THREE.Group(), model = new THREE.Group();
    var cream = '#F3E9D2', orange = '#E8762A', ink = '#2C3038';
    var glass = dusk ? '#9DC7D0' : '#BBDCE4';

    function material(color, options) {
      options = options || {};
      var m = new THREE.MeshStandardMaterial({
        color: color, roughness: options.roughness == null ? 0.78 : options.roughness, metalness: 0
      });
      if (options.emissive) { m.emissive = new THREE.Color(options.emissive); m.emissiveIntensity = options.intensity || 0; }
      if (options.decal) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -1; }
      if (options.transparent) {
        m.transparent = true; m.opacity = options.opacity == null ? 0.7 : options.opacity; m.depthWrite = false;
      }
      return m;
    }
    function mesh(parent, geo, color, x, y, z, options, rot) {
      var m = new THREE.Mesh(geo, material(color, options));
      m.position.set(x, y, z);
      if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
      m.castShadow = !(options && options.cast === false);
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    function box(parent, w, h, d, color, x, y, z, options, rot) {
      return mesh(parent, new THREE.BoxGeometry(w, h, d), color, x, y, z, options, rot);
    }
    function quad(parent, points, color, options) {
      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute([
        points[0][0], points[0][1], points[0][2],
        points[1][0], points[1][1], points[1][2],
        points[2][0], points[2][1], points[2][2],
        points[3][0], points[3][1], points[3][2]
      ], 3));
      geo.setIndex([0, 1, 2, 0, 2, 3]);
      geo.computeVertexNormals();
      var m = new THREE.Mesh(geo, material(color, options));
      m.castShadow = false; m.receiveShadow = false;
      parent.add(m);
      return m;
    }
    function postTexture(text) {
      var c = document.createElement('canvas'); c.width = 256; c.height = 128;
      var x = c.getContext('2d'); if (!x) return null;
      x.clearRect(0, 0, 256, 128);
      x.fillStyle = orange; x.fillRect(8, 16, 240, 96);
      x.strokeStyle = cream; x.lineWidth = 5; x.strokeRect(15, 23, 226, 82);
      x.fillStyle = cream; x.font = '700 58px "IBM Plex Mono", monospace';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(text, 128, 64);
      var t = new THREE.CanvasTexture(c); t.needsUpdate = true;
      if (t.encoding !== undefined && THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
      return t;
    }

    // --- compact single-box postal van -----------------------------------
    mesh(model, roundedBox(2.1, 1.4, 3.0, 0.2), cream, 0, 1.32, 0.6, {});
    mesh(model, roundedBox(1.86, 0.72, 1.2, 0.16), cream, 0, 0.98, -1.5, {});
    box(model, 2.02, 0.16, 4.0, ink, 0, 0.62, 0, { cast: false });
    box(model, 2.12, 0.1, 1.1, orange, 0, 2.07, 0.9, { cast: false });

    // orange/cream belt line and POST roundel on both sides
    for (var side = -1; side <= 1; side += 2) {
      box(model, 0.035, 0.24, 2.86, orange, side * 1.055, 1.08, 0.6, { decal: true, cast: false });
      box(model, 0.035, 0.1, 2.86, orange, side * 1.055, 1.94, 0.6, { decal: true, cast: false });
    }
    var decalMap = postTexture('POST');
    if (decalMap) {
      var decalMat = new THREE.MeshBasicMaterial({
        map: decalMap, transparent: true, side: THREE.DoubleSide, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
      });
      for (var ds = -1; ds <= 1; ds += 2) {
        var decal = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.43), decalMat);
        decal.rotation.y = ds * Math.PI / 2;
        decal.position.set(ds * 1.075, 1.42, 0.85);
        decal.castShadow = false; model.add(decal);
      }
    }

    // big raked windscreen and small side lights
    quad(model, [
      [-0.93, 1.36, -0.9], [0.93, 1.36, -0.9],
      [0.93, 1.97, -1.16], [-0.93, 1.97, -1.16]
    ], glass, { transparent: true, opacity: 0.82, roughness: 0.16, emissive: dusk ? p.accent3 : null, intensity: dusk ? 0.18 : 0 });
    for (var ws = -1; ws <= 1; ws += 2) {
      box(model, 0.03, 0.5, 0.72, glass, ws * 1.065, 1.62, -0.32, { transparent: true, opacity: 0.78, roughness: 0.2, cast: false });
      box(model, 0.02, 0.16, 0.5, ink, ws * 1.07, 1.98, -0.32, { cast: false });
    }

    // sliding side door on the kerb side, with a visible runner and handle
    box(model, 0.035, 1.24, 1.62, '#E7DCC0', 1.075, 1.36, 0.62, { decal: true, cast: false });
    box(model, 0.04, 0.055, 1.6, orange, 1.075, 1.95, 0.62, { decal: true, cast: false });
    box(model, 0.06, 0.09, 0.26, ink, 1.065, 1.38, 1.16, { cast: false });
    box(model, 0.02, 1.2, 0.035, orange, 1.085, 1.36, -0.2, { decal: true, cast: false });

    // round headlights, tail lamps and bumpers
    var headlights = [];
    for (var hx = -1; hx <= 1; hx += 2) {
      mesh(model, new THREE.CylinderGeometry(0.2, 0.2, 0.08, 18), cream,
        hx * 0.72, 1.0, -2.095, {}, [Math.PI / 2, 0, 0]);
      headlights.push(mesh(model, new THREE.CylinderGeometry(0.15, 0.15, 0.1, 18), orange,
        hx * 0.72, 1.0, -2.14, { emissive: p.accent2, intensity: dusk ? 1.2 : 0.12 }, [Math.PI / 2, 0, 0]));
    }
    var tail = [];
    for (var tx = -1; tx <= 1; tx += 2) {
      tail.push(box(model, 0.26, 0.3, 0.06, '#B54632', tx * 0.82, 1.02, 2.12,
        { emissive: '#E8762A', intensity: 0.5, decal: true }));
    }
    box(model, 1.9, 0.18, 0.16, '#4B5057', 0, 0.72, -2.12, { cast: false });
    box(model, 2.0, 0.18, 0.16, '#4B5057', 0, 0.72, 2.12, { cast: false });

    // roof postal-horn emblem (no rack, no flatbed)
    mesh(model, new THREE.CylinderGeometry(0.1, 0.12, 0.1, 12), orange, 0, 2.1, 0.35, {});
    mesh(model, new THREE.ConeGeometry(0.17, 0.32, 14), cream, 0, 2.12, 0.19, {}, [-Math.PI / 2, 0, 0]);

    var wheels = [], wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16);
    var hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.24, 12);
    for (var wx = -1; wx <= 1; wx += 2) {
      for (var wz = -1; wz <= 1; wz += 2) {
        var wheel = new THREE.Mesh(wheelGeo, material(ink, { roughness: 1 }));
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx * 0.94, 0.34, wz < 0 ? -1.35 : 1.35);
        wheel.castShadow = true; wheel.receiveShadow = true; model.add(wheel); wheels.push(wheel);
        var hub = new THREE.Mesh(hubGeo, material('#D9D2C0', { roughness: 0.55 }));
        hub.rotation.z = Math.PI / 2;
        hub.position.set(wx * 0.96, 0.34, wz < 0 ? -1.35 : 1.35);
        hub.castShadow = true; model.add(hub);
      }
    }

    // cargo lives inside the single box; no roof load and no flatbed
    var cargoGroup = new THREE.Group(); model.add(cargoGroup);
    var crates = [], COLS = 4, ROWS = 4, LAYERS = 2;
    for (var i = 0; i < COLS * ROWS * LAYERS; i++) {
      var crate = box(cargoGroup, 0.34, 0.3, 0.42, i % 2 ? '#B98A57' : '#C99A63', 0, 0, 0, {});
      box(crate, 0.36, 0.05, 0.44, ink, 0, 0.13, 0, { cast: false });
      var col = i % COLS, row = Math.floor(i / COLS) % ROWS;
      var layer = Math.floor(i / (COLS * ROWS));
      crate.position.set((col - 1.5) * 0.43, 0.82 + layer * 0.33, 0.2 + row * 0.5);
      crate.visible = false; crates.push(crate);
    }

    // Measure the model once, then apply the only scale in the file.
    // Smoke puffs are added afterwards: hidden puffs would otherwise stretch
    // the measured bounding box below the wheels.
    var raw = new THREE.Box3().setFromObject(model), rawSize = new THREE.Vector3();
    raw.getSize(rawSize);
    VAN_SCALE = 4.2 / Math.max(0.01, rawSize.z);
    group.scale.setScalar(VAN_SCALE);
    group.add(model);

    function measuredSize() {
      var b = new THREE.Box3().setFromObject(group), v = new THREE.Vector3();
      b.getSize(v);
      return v;
    }
    var size = measuredSize();
    if (size.z >= 5) {
      VAN_SCALE *= 4.6 / size.z;
      group.scale.setScalar(VAN_SCALE);
      size = measuredSize();
    }
    console.log('[depot] van bounding box', {
      x: Number(size.x.toFixed(2)), y: Number(size.y.toFixed(2)), z: Number(size.z.toFixed(2)),
      scale: Number(VAN_SCALE.toFixed(3))
    });
    console.assert(size.z < 5, 'Postal van length must be under 5 world units');

    var smoke = [];
    for (var s = 0; s < 6; s++) {
      var puff = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4),
        new THREE.MeshBasicMaterial({ color: cream, transparent: true, opacity: 0, depthWrite: false }));
      puff.visible = false; model.add(puff);
      smoke.push({ mesh: puff, life: 0, vx: 0, vz: 0 });
    }

    var camera = new THREE.PerspectiveCamera(42, 1, 1, 600);
    var target = new THREE.Vector3(), desired = new THREE.Vector3(), shake = 0;
    var state = {
      x: 0, z: 0, heading: 0, vx: 0, vz: 0, distance: 0, zoom: 1, bob: 0,
      cargo: 0, prevForward: 0, cameraReady: false, lastBump: -10
    };
    var forwardOut = { x: 0, z: -1 }, positionOut = { x: 0, z: 0, heading: 0 };
    var updateOut = { distance: 0, speed: 0, hit: false };
    var fallbackResolve = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
    var footprint = { hw: HALF_W * VAN_SCALE, hl: HALF_L * VAN_SCALE, heading: 0 };

    function ground(x, z) {
      if (world && world.surfaceAt) return world.surfaceAt(x, z);
      return world && world.heightAt ? world.heightAt(x, z) : 0;
    }
    function setPosition(x, z, heading) {
      state.x = x; state.z = z; state.heading = heading || 0;
      state.vx = 0; state.vz = 0; state.cameraReady = false;
      group.position.set(x, ground(x, z), z);
      group.rotation.y = -state.heading;
    }
    function forward() {
      forwardOut.x = Math.sin(state.heading);
      forwardOut.z = -Math.cos(state.heading);
      return forwardOut;
    }
    function emitSmoke(x, z, strength) {
      for (var i = 0; i < smoke.length; i++) {
        var sm = smoke[i];
        if (sm.life > 0) continue;
        sm.life = 0.7 + Math.random() * 0.3;
        sm.mesh.visible = true;
        sm.mesh.position.set(
          (x - state.x + (Math.random() - 0.5) * 0.6) / VAN_SCALE,
          (ground(x, z) + 0.5 - group.position.y) / VAN_SCALE,
          (z - state.z + (Math.random() - 0.5) * 0.6) / VAN_SCALE
        );
        sm.mesh.scale.setScalar(0.6 + strength * 0.55);
        sm.vx = (Math.random() - 0.5) * 1.6; sm.vz = (Math.random() - 0.5) * 1.6;
        return;
      }
    }
    function updateSmoke(dt) {
      for (var i = 0; i < smoke.length; i++) {
        var sm = smoke[i];
        if (sm.life <= 0) continue;
        sm.life -= dt;
        if (sm.life <= 0) { sm.mesh.visible = false; sm.mesh.material.opacity = 0; continue; }
        sm.mesh.position.x += sm.vx * dt / VAN_SCALE; sm.mesh.position.z += sm.vz * dt / VAN_SCALE;
        sm.mesh.position.y += dt * 1.2 / VAN_SCALE;
        sm.mesh.scale.multiplyScalar(1 + dt * 1.8);
        sm.mesh.material.opacity = Math.min(0.45, sm.life * 0.5);
      }
    }
    function doorLimit() {
      if (!world || !world.doors) return 1;
      var nearest = Infinity;
      for (var i = 0; i < world.doors.length; i++) {
        var d = world.doors[i], dx = state.x - d.x, dz = state.z - d.z;
        nearest = Math.min(nearest, Math.sqrt(dx * dx + dz * dz));
      }
      if (nearest >= 20) return 1;
      return 0.42 + 0.58 * Math.max(0, Math.min(1, (nearest - 7) / 13));
    }
    function update(dt, input, w, time) {
      if (w && w !== world) world = w;
      input = input || {};
      var throttle = clamp(input.throttle || 0, -1, 1);
      var steer = clamp(input.steer || 0, -1, 1);
      var fx = Math.sin(state.heading), fz = -Math.cos(state.heading);
      var rx = -fz, rz = fx;
      var vf = state.vx * fx + state.vz * fz, vl = state.vx * rx + state.vz * rz;
      if (throttle > 0) vf += ACCEL * throttle * dt;
      else if (throttle < 0) vf -= (vf > 0.4 ? BRAKE : ACCEL * 0.6) * -throttle * dt;
      vf *= Math.exp(-DRAG * (throttle ? 0.3 : 1) * dt);
      vl *= Math.exp(-(input.handbrake ? DRIFT : GRIP) * dt);
      var limit = MAX_SPEED * doorLimit();
      vf = Math.max(-limit * 0.45, Math.min(limit, vf));
      var ratio = Math.min(1, Math.abs(vf) / MAX_SPEED);
      var turnRate = 1.7 - 0.7 * ratio;
      state.heading += steer * turnRate * dt * (vf < -0.5 ? -1 : 1);
      fx = Math.sin(state.heading); fz = -Math.cos(state.heading);
      rx = -fz; rz = fx;
      state.vx = fx * vf + rx * vl; state.vz = fz * vf + rz * vl;
      var nx = state.x + state.vx * dt, nz = state.z + state.vz * dt;
      footprint.heading = state.heading;
      var next = world && world.resolve
        ? world.resolve(state.x, state.z, nx, nz, RADIUS, footprint) : fallbackResolve;
      if (next === fallbackResolve) {
        fallbackResolve.x = nx; fallbackResolve.z = nz;
        fallbackResolve.nx = 0; fallbackResolve.nz = 0; fallbackResolve.hit = false;
      }
      var dx = next.x - state.x, dz = next.z - state.z;
      if (next.hit) {
        var vn = state.vx * next.nx + state.vz * next.nz;
        if (vn < 0) { state.vx -= vn * next.nx; state.vz -= vn * next.nz; }
        shake = Math.min(0.5, shake + 0.08 + ratio * 0.14);
        if (Math.abs(vf) > 4) emitSmoke(next.x, next.z, 0.8);
        if (Math.abs(vf) > 2 && (time || 0) - state.lastBump > 0.22) {
          state.lastBump = time || 0;
          if (PM.sound) PM.sound.play('bump');
        }
      }
      state.x = next.x; state.z = next.z;
      state.distance += Math.sqrt(dx * dx + dz * dz);
      state.prevForward = vf;
      state.spin = (state.spin || 0) + vf * dt / 0.34;
      state.bob = Math.sin((time || 0) * 9) * Math.min(1, Math.abs(vf) / MAX_SPEED) * 0.045;
      if (input.handbrake && Math.abs(vl) > 2 && Math.random() < 0.45) emitSmoke(state.x, state.z, 1);
      group.position.set(state.x, ground(state.x, state.z) + state.bob, state.z);
      group.rotation.y = -state.heading;
      model.rotation.z = clamp(vl * 0.006, -0.05, 0.05);
      for (var w = 0; w < wheels.length; w++) wheels[w].rotation.x = state.spin;
      updateSmoke(dt);
      updateOut.distance = Math.sqrt(dx * dx + dz * dz); updateOut.speed = Math.abs(vf); updateOut.hit = next.hit;
      return updateOut;
    }
    function idle(dt, time) {
      state.bob = Math.sin(time * 1.8) * 0.018;
      group.position.y = ground(state.x, state.z) + state.bob;
      updateSmoke(dt);
    }
    function updateCamera(dt, mode) {
      var fx = Math.sin(state.heading), fz = -Math.cos(state.heading), rx = -fz, rz = fx;
      var back = 14 * state.zoom, height = 8 * state.zoom;
      var tx = state.x + fx * 3, tz = state.z + fz * 3;
      var cx = state.x - fx * back, cz = state.z - fz * back;
      target.set(tx, ground(tx, tz) + 1.35, tz);
      desired.set(cx, ground(cx, cz) + height, cz);
      if (!state.cameraReady) { camera.position.copy(desired); state.cameraReady = true; }
      else camera.position.lerp(desired, 1 - Math.exp(-5.5 * dt));
      shake = Math.max(0, shake - dt * 1.4);
      if (shake > 0.001) {
        camera.position.x += (Math.random() - 0.5) * shake;
        camera.position.y += (Math.random() - 0.5) * shake * 0.6;
      }
      camera.lookAt(target);
      if (mode === 'preview') {
        var px = state.x - fx * 15 + rx * 11, pz = state.z - fz * 15 + rz * 11;
        camera.position.set(px, ground(px, pz) + 13, pz);
        camera.lookAt(state.x, ground(state.x, state.z) + 1.2, state.z);
      }
    }
    function zoom(delta) { state.zoom = clamp(state.zoom + delta * 0.06, 0.65, 1.7); return state.zoom; }
    function setCargoCount(n) {
      n = clamp(Math.floor(Number(n) || 0), 0, MAX_CRATES);
      state.cargo = n;
      for (var i = 0; i < crates.length; i++) crates[i].visible = i < n;
      return state.cargo;
    }
    function setLighting(on) {
      for (var i = 0; i < headlights.length; i++) headlights[i].material.emissiveIntensity = on ? 1.5 : 0.12;
      for (var j = 0; j < tail.length; j++) tail[j].material.emissiveIntensity = on ? 0.8 : 0.25;
    }
    function dispose() {
      var geos = [], mats = [], tex = [];
      group.traverse(function (o) {
        if (o.geometry && geos.indexOf(o.geometry) === -1) geos.push(o.geometry);
        if (o.material && mats.indexOf(o.material) === -1) {
          mats.push(o.material);
          if (o.material.map && tex.indexOf(o.material.map) === -1) tex.push(o.material.map);
        }
      });
      geos.forEach(function (g) { try { g.dispose(); } catch (e) {} });
      mats.forEach(function (m) { try { m.dispose(); } catch (e) {} });
      tex.forEach(function (t) { try { t.dispose(); } catch (e) {} });
      if (group.parent) group.parent.remove(group);
    }
    setCargoCount(0);
    return {
      group: group, camera: camera, setPosition: setPosition, forward: forward, update: update, idle: idle,
      updateCamera: updateCamera, zoom: zoom, setCargoCount: setCargoCount,
      getCargoCount: function () { return state.cargo; },
      getPosition: function () {
        positionOut.x = state.x; positionOut.z = state.z; positionOut.heading = state.heading;
        return positionOut;
      },
      getSpeed: function () { return Math.abs(state.prevForward); }, getDistance: function () { return state.distance; },
      setLighting: setLighting, shake: function (n) { shake = Math.min(0.7, shake + n); }, dispose: dispose,
      radius: RADIUS, maxSpeed: MAX_SPEED, footprint: footprint
    };
  }
  D.van = {
    create: create,
    constants: { maxSpeed: MAX_SPEED, radius: RADIUS, halfWidth: HALF_W, halfLength: HALF_L }
  };
})();
