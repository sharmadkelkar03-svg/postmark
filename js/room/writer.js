(function () {
  var PM = window.PM = window.PM || {};
  var THREE = window.THREE;
  var W = PM.roomWriter = PM.roomWriter || {};

  function build(ctx) {
    ctx = ctx || {};
    var root = new THREE.Group();
    var track = function (o) { if (ctx.track) ctx.track(o); return o; };
    var t = 0, mode = 'write', breathing = true;
    var parts = [];

    function mat(color, opts) {
      opts = opts || {};
      var m = new THREE.MeshStandardMaterial({
        color: color, roughness: opts.roughness == null ? 0.94 : opts.roughness,
        metalness: opts.metalness || 0, emissive: opts.emissive || '#000000',
        emissiveIntensity: opts.intensity || 0
      });
      return track(m);
    }
    function box(parent, w, h, d, x, y, z, material) {
      var m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), material);
      m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
      parent.add(m); return m;
    }
    function cyl(parent, r, h, x, y, z, material, seg) {
      var m = new THREE.Mesh(track(new THREE.CylinderGeometry(r, r, h, seg || 8)), material);
      m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
    }

    var skin = mat('#D9A87C');
    var hair = mat('#5A3526');
    var sweater = mat('#3E6B72');
    var sleeve = mat('#B3261E');
    var denim = mat('#32445F');
    var shoe = mat('#2A211C');
    var blush = mat('#C9654A');

    // Chair and seated body. Blocky proportions make the writer read at low res.
    var chair = new THREE.Group(); chair.position.set(1.65, 0, 3.95); root.add(chair);
    box(chair, 1.3, 0.18, 1.25, 0, 1.2, 0, mat('#8A4B35'));
    box(chair, 1.3, 1.75, 0.18, 0, 2.05, 0.6, mat('#8A4B35'));
    [-0.5, 0.5].forEach(function (x) { box(chair, 0.12, 1.05, 0.12, x, 0.55, 0.42, mat('#4A4A4A')); });

    var writer = new THREE.Group(); writer.position.set(1.62, 1.33, 3.08); root.add(writer);
    var torso = box(writer, 0.92, 1.02, 0.62, 0, 0.52, 0, sweater); parts.push({ object: torso, kind: 'breathe' });
    box(writer, 0.18, 0.72, 0.66, 0, 0.54, -0.34, sleeve);
    var neck = box(writer, 0.28, 0.22, 0.28, 0, 1.12, -0.04, skin);
    var head = new THREE.Group(); head.position.set(0, 1.52, -0.06); writer.add(head);
    box(head, 0.78, 0.8, 0.7, 0, 0, 0, skin);
    box(head, 0.84, 0.22, 0.76, 0, 0.38, 0, hair);
    box(head, 0.18, 0.42, 0.08, -0.39, 0.12, 0, hair);
    box(head, 0.18, 0.42, 0.08, 0.39, 0.12, 0, hair);
    box(head, 0.66, 0.12, 0.08, 0, 0.04, -0.38, hair);
    [-1, 1].forEach(function (s) {
      var eye = box(head, 0.1, 0.1, 0.04, s * 0.18, 0.04, -0.38, mat('#16181D'));
      eye.castShadow = false;
      var cheek = box(head, 0.12, 0.07, 0.03, s * 0.29, -0.13, -0.38, blush);
      cheek.castShadow = false;
    });
    var mouth = box(head, 0.16, 0.04, 0.03, 0, -0.23, -0.38, mat('#70413A'));
    mouth.castShadow = false;
    var glasses = new THREE.Group(); glasses.position.z = -0.41; head.add(glasses);
    [-1, 1].forEach(function (s) {
      var rim = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.018, 4, 10)), mat('#C6A15A', { metalness: 0.3 }));
      rim.position.set(s * 0.18, 0.03, 0); glasses.add(rim);
    });
    box(glasses, 0.12, 0.025, 0.03, 0, 0.03, 0, mat('#C6A15A'));

    var arms = [];
    [-1, 1].forEach(function (s) {
      var arm = new THREE.Group(); arm.position.set(s * 0.56, 0.9, -0.08); writer.add(arm);
      var upper = box(arm, 0.24, 0.72, 0.26, s * 0.12, -0.28, -0.18, sleeve);
      upper.rotation.z = s * 0.22;
      var fore = box(arm, 0.22, 0.66, 0.24, s * 0.02, -0.78, -0.52, skin);
      fore.rotation.x = -0.72;
      var hand = box(arm, 0.24, 0.16, 0.28, s * 0.02, -1.02, -0.78, skin);
      arms.push({ object: arm, side: s });
    });
    [-1, 1].forEach(function (s) {
      box(writer, 0.34, 0.32, 0.78, s * 0.26, -0.05, -0.42, denim);
      box(writer, 0.36, 0.2, 0.56, s * 0.26, -0.26, -0.68, shoe);
    });

    var mug = new THREE.Group(); mug.position.set(2.94, 2.36, 1.88); root.add(mug);
    cyl(mug, 0.2, 0.38, 0, 0.19, 0, mat('#C23A08'), 10);
    cyl(mug, 0.19, 0.02, 0, 0.39, 0, mat('#F6F0DF'), 10);

    if (ctx.addInteractive) {
      ctx.addInteractive({ object: writer, label: 'THE WRITER · TAP TO WAVE', action: function () {
        wave = 1;
        if (PM.sound) PM.sound.play('meow');
      }, sound: 'click' });
    }

    var wave = 0;
    function update(dt, time, reduce) {
      t += dt;
      wave = Math.max(0, wave - dt * 1.7);
      if (reduce) {
        head.rotation.y = -0.28; head.rotation.z = 0; torso.scale.setScalar(1);
        arms.forEach(function (a) { a.object.rotation.z = 0; });
        return;
      }
      torso.scale.set(1 + Math.sin(t * 1.6) * 0.008, 1 + Math.sin(t * 1.6) * 0.012, 1);
      // A small glance toward the camera keeps the three-quarter silhouette
      // readable while the hands still point at the keys.
      head.rotation.y = -0.28 + Math.sin(t * 0.7) * 0.06 + wave * Math.sin(t * 16) * 0.18;
      head.rotation.z = wave * Math.sin(t * 11) * 0.1;
      arms.forEach(function (a) {
        a.object.rotation.z = wave * (a.side > 0 ? -0.9 : 0) + Math.sin(t * 9.2 + a.side) * 0.018;
        a.object.position.y = 0.9 + Math.sin(t * 8.5 + a.side * 1.7) * 0.012;
      });
    }
    function setMode(next) {
      mode = next || 'write';
      writer.visible = mode !== 'mechanism';
      mug.visible = mode !== 'mechanism';
    }
    function setMood(values) {
      if (!values || !values.wallTint) return;
      try { sweater.color.copy(ctx.palette ? ctx.palette.accent2 : new THREE.Color('#5CE1E6')).lerp(new THREE.Color(values.wallTint), 0.18); } catch (e) {}
    }
    function dispose() {
      if (PM.gl && PM.gl.disposeObject) PM.gl.disposeObject(root);
      if (root.parentNode) root.parentNode.removeChild(root);
    }
    return { group: root, update: update, setMode: setMode, setMood: setMood, dispose: dispose };
  }
  W.build = build;
})();
