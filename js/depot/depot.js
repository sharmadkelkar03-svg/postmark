(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  var THREE = window.THREE;
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var VISIT_KEY = 'pm_depot_visited_v3', HELP_KEY = 'pm_depot_help_v1';
  var FLOW = ['post_office', 'sorting_hall', 'shipyard'];

  var footer = null, canvasHost = null, previewFallback = null, hudHost = null, touchHost = null;
  var panelHost = null, helpCard = null, takeVan = null, resizeObserver = null, intersectionObserver = null;
  var worldObj = null, vanObj = null, controlsObj = null, hudObj = null, previewTag = null, glEntry = null;
  var armed = false, paused = false, helpOpen = false, panelOpen = false, visible = true, reduce = false;
  var previewOn = false, quality = 'low', density = 'balanced', theme = 'midnight', prevSettings = {};
  var posterMode = false, accumulator = 0, driveBuffer = 0;
  var qualityBtn = null, stageQualityBtn = null, qualityNote = null, fpsLowStart = 0, fpsFrames = 0, fpsTime = 0, autoDropped = false;
  var sceneError = null;
  var domOffs = [], docOffs = [], cargoOff = null;
  var hudState = { speed: 0, cargo: 0, capacity: 8, visited: null, time: 0, objective: '', objectiveId: null, van: null, prompt: '' };
  function glCanvas() { return PM.gl && PM.gl.canvas ? PM.gl.canvas() : null; }
  function resetFps() { fpsLowStart = 0; fpsFrames = 0; fpsTime = performance.now(); }
  var prevSide = 'near', cargoWanted = 0, visited = {}, booted = false, seed = 0;

  function readJson(key, fallbackValue) {
    try { var v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallbackValue; }
    catch (e) { return fallbackValue; }
  }
  function writeJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {} }
  function settings() { return (PM.game && PM.game.state().settings) || {}; }
  function engine(on, ratio) { if (PM.sound && PM.sound.engine) PM.sound.engine(on, ratio); }
  function listen(target, name, fn, opts) {
    if (!target || !target.addEventListener) return function () {};
    target.addEventListener(name, fn, opts);
    return function () { try { target.removeEventListener(name, fn, opts); } catch (e) {} };
  }
  function syncGlPixelRatio() {
    if (!glEntry) return;
    glEntry.pixelRatio = quality === 'high' ? 1.5 : 1;
  }
  function syncCargo() {
    var n = PM.cargo ? PM.cargo.used() : cargoWanted;
    cargoWanted = Math.max(0, Math.min(28, Math.floor(Number(n) || 0)));
    if (vanObj) vanObj.setCargoCount(cargoWanted);
    return cargoWanted;
  }
  function isMobileLike() {
    try {
      return !!(window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(max-width: 767px)').matches));
    } catch (e) { return window.innerWidth <= 767; }
  }
  function updateQualityUi() {
    var hi = quality === 'high';
    [qualityBtn, stageQualityBtn].forEach(function (btn) {
      if (!btn) return;
      btn.textContent = hi ? 'QUALITY: HIGH' : 'QUALITY: LOW';
      btn.setAttribute('aria-pressed', String(hi));
      btn.setAttribute('aria-label', hi ? 'Quality high. Switch to low.' : 'Quality low. Switch to high.');
    });
    if (qualityNote) qualityNote.textContent = hi ? 'HIGH / SHADOWS' : 'LOW / FAST';
  }
  function setQuality(next, opts) {
    opts = opts || {};
    var q = next === 'high' && !isMobileLike() ? 'high' : 'low';
    if (quality === q && !opts.force) { updateQualityUi(); return; }
    quality = q;
    autoDropped = autoDropped || !!opts.auto;
    if (PM.gl && PM.gl.setQuality) PM.gl.setQuality(quality);
    syncGlPixelRatio();
    if (glEntry && PM.gl && PM.gl.resize) PM.gl.resize('depot');
    if (PM.game && PM.game.setSetting && !opts.silent) PM.game.setSetting('depotQuality', quality);
    updateQualityUi();
    if (opts.rebuild !== false && (worldObj || armed)) rebuildWorld();
    if (opts.toast) PM.ui.toast(opts.toast, { type: opts.auto ? 'warn' : 'info', duration: 2600 });
  }
  function emit(name, detail) {
    var payload = detail || {};
    try {
      document.dispatchEvent(new CustomEvent('pm:depot:' + name, { detail: payload }));
      document.dispatchEvent(new CustomEvent('depot:' + name, { detail: payload }));
    } catch (e) { /* old browser */ }
  }
  function on(name, fn) {
    var key = 'pm:depot:' + name, handler = function (e) { fn(e && e.detail); };
    document.addEventListener(key, handler);
    return function () { document.removeEventListener(key, handler); };
  }

  function drawFallback(target, w, h) {
    if (!target || !target.getContext) return;
    var c = target.getContext('2d'); if (!c) return;
    var rect = target.getBoundingClientRect ? target.getBoundingClientRect() : null;
    w = Math.max(1, Math.round((rect && rect.width) || w || target.width || 320));
    h = Math.max(1, Math.round((rect && rect.height) || h || target.height || 160));
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    target.width = Math.max(1, Math.round(w * dpr));
    target.height = Math.max(1, Math.round(h * dpr));
    if (c.setTransform) c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var s = settings(), vintage = s.theme === 'vintage';
    var dusk = vintage || s.theme === 'midnight' || s.theme === 'phosphor';
    var root = getComputedStyle(document.documentElement);
    var v = function (k, d) { return (root.getPropertyValue(k) || '').trim() || d; };
    var acc = vintage ? '#A8A8A8' : v('--accent', '#FF5B1F');
    var acc2 = vintage ? '#D2D2D2' : v('--accent2', '#C6FF3D');
    var acc3 = vintage ? '#8C8C8C' : v('--accent3', '#5CE1E6');
    c.imageSmoothingEnabled = true;
    c.fillStyle = dusk ? '#3E5C4B' : '#A9D49A'; c.fillRect(0, 0, w, h);
    c.fillStyle = dusk ? '#454C52' : '#8D949B';
    c.fillRect(0, h * 0.34, w, h * 0.1); c.fillRect(w * 0.47, 0, w * 0.08, h);
    c.fillStyle = dusk ? '#3C6E86' : '#9ED9EA';
    c.fillRect(0, h * 0.46, w, h * 0.12);
    c.fillStyle = '#B98A57'; c.fillRect(w * 0.44, h * 0.42, w * 0.12, h * 0.2);
    var roofs = [acc, acc2, acc3, v('--text', '#F2EFE6')];
    for (var i = 0; i < 5; i++) {
      var bx = w * (0.05 + i * 0.19), by = h * (i % 2 ? 0.2 : 0.61), bw = w * 0.12, bh = h * 0.16;
      c.fillStyle = dusk ? '#CFC9B8' : '#F1E9D5'; c.fillRect(bx, by, bw, bh);
      c.fillStyle = roofs[i % roofs.length];
      c.beginPath(); c.moveTo(bx - 3, by); c.lineTo(bx + bw / 2, by - h * 0.08); c.lineTo(bx + bw + 3, by); c.closePath(); c.fill();
      c.fillStyle = dusk ? acc2 : '#9DC7D0'; c.fillRect(bx + bw * 0.3, by + bh * 0.35, bw * 0.4, bh * 0.3);
    }
    for (var t = 0; t < 6; t++) {
      var tx = w * (0.03 + t * 0.18), ty = h * (t % 2 ? 0.82 : 0.05);
      c.fillStyle = vintage ? '#767676' : '#6E9B67'; c.beginPath(); c.arc(tx, ty, h * 0.045, 0, Math.PI * 2); c.fill();
      c.fillStyle = vintage ? '#5A5A5A' : '#7C5B43'; c.fillRect(tx - 1, ty + h * 0.03, 2, h * 0.05);
    }
    c.fillStyle = '#EDE7D6'; c.fillRect(w * 0.46, h * 0.68, w * 0.1, h * 0.07);
    c.fillStyle = acc; c.fillRect(w * 0.46, h * 0.72, w * 0.1, h * 0.02);
    c.fillStyle = '#2C3038';
    c.fillRect(w * 0.47, h * 0.75, w * 0.025, h * 0.025); c.fillRect(w * 0.53, h * 0.75, w * 0.025, h * 0.025);
  }

  // Scene-only listeners are attached with the scene and removed with it, so
  // leaving the route never leaves stale document handlers behind.
  function attachDomListeners() {
    if (domOffs.length || !footer) return;
    domOffs.push(listen(canvasHost, 'click', function () {
      if (!armed && !posterMode && THREE && previewOn) arm();
    }));
    domOffs.push(listen(previewFallback, 'click', function () {
      if (!armed && !posterMode && THREE) arm();
    }));
    domOffs.push(listen(document, 'pointerdown', function (e) {
      if (armed && footer && !footer.contains(e.target)) disarm();
    }));
    domOffs.push(listen(document, 'keydown', function (e) {
      if (armed && e.key === 'Escape') { hideHelp(); disarm(); }
    }));
  }
  function detachDomListeners() {
    domOffs.forEach(function (off) { off(); });
    domOffs = [];
  }
  function observeResize() {
    if (!window.ResizeObserver || !canvasHost) return;
    if (!resizeObserver) {
      resizeObserver = new ResizeObserver(function () {
        if (!canvasHost || !vanObj) return;
        if (PM.gl && PM.gl.active() === 'depot') PM.gl.resize('depot');
        else resize();
      });
    }
    try { resizeObserver.observe(canvasHost); } catch (e) {}
  }
  function unobserveResize() {
    if (!resizeObserver) return;
    try { resizeObserver.disconnect(); } catch (e) {}
    resizeObserver = null;
  }

  function buildDom() {
    var skipVan = h('button', {
      type: 'button', class: 'btn depot-skip-footer', text: 'SKIP THE DRIVE',
      'aria-label': 'Skip the drive and load parcels from a panel', onclick: function () { openSkip(); }
    });
    var disarmBtn = h('button', { type: 'button', class: 'btn depot-disarm', text: 'BACK TO PREVIEW', onclick: function () { disarm(); } });
    function makeQualityBtn() {
      return h('button', {
        type: 'button', class: 'depot-quality-btn', 'aria-pressed': 'false', text: 'QUALITY: LOW',
        'aria-label': 'Quality low. Switch to high.',
        onclick: function () { setQuality(quality === 'high' ? 'low' : 'high', { rebuild: true }); }
      });
    }
    qualityBtn = makeQualityBtn();
    stageQualityBtn = makeQualityBtn();
    takeVan = h('button', {
      type: 'button', class: 'btn btn-primary depot-take', text: 'TAKE THE VAN',
      'data-sound': 'pop', onclick: function () { arm(); }
    });
    footer = h('footer', { class: 'depot-footer', id: 'depot-footer', 'aria-label': 'Postal depot' },
      h('div', { class: 'depot-footer-dither', 'aria-hidden': 'true' }),
      h('div', { class: 'depot-footer-inner' },
        h('div', { class: 'depot-footer-copy' },
          h('span', { class: 'bracket-label', text: '<POSTAL_DEPOT>_' }),
          h('p', { class: 'depot-footer-line', text: 'Load the van, cross the bridge, call on the village.' }),
          h('p', { class: 'depot-footer-sub mono', text: 'A LIVE TOY TOWN AT THE END OF THE PAGE' })
        ),
        h('div', { class: 'depot-preview-frame' },
          canvasHost = h('div', { class: 'depot-canvas-host' }),
          previewFallback = h('canvas', { class: 'depot-fallback', width: '640', height: '360', role: 'img', 'aria-label': 'Illustrated postal depot' }),
          previewTag = h('span', { class: 'depot-preview-tag mono', text: 'LIVE / TOY TOWN' })
        ),
        h('div', { class: 'depot-footer-cta' }, takeVan, skipVan,
          h('span', { class: 'depot-footer-hint mono', text: 'TAKE THE VAN TO DRIVE' }),
          qualityNote = h('span', { class: 'depot-quality mono', text: 'LOW / FAST' })
        )
      ),
      h('div', { class: 'depot-stage' },
        h('div', { class: 'depot-stage-head' },
          h('span', { class: 'bracket-label', text: '<POSTAL_DEPOT>_' }),
          h('span', { class: 'depot-stage-tip mono', text: 'WASD DRIVE · SPACE DRIFT · E ENTER / SHIP · H HORN · ESC LEAVE' }),
          h('div', { style: 'display:flex;gap:8px;align-items:center;pointer-events:auto;' }, stageQualityBtn, disarmBtn)),
        hudHost = h('div', { class: 'depot-hud-host' }),
        touchHost = h('div', { class: 'depot-touch-host' }),
        panelHost = h('div', { class: 'depot-panel-host' })
      )
    );
    document.body.appendChild(footer);
    document.body.classList.add('has-depot-footer');
  }

  function mountRenderer() {
    if (!PM.gl || !PM.gl.ensure || !PM.gl.ensure() || !canvasHost) return false;
    var ok = false;
    try { ok = !!PM.gl.mount('depot', canvasHost); } catch (e) { ok = false; }
    if (ok) {
      var canvas = glCanvas();
      if (canvas) {
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', 'Low poly postal village');
      }
    }
    return ok;
  }
  function resize(w, ht) {
    if (!canvasHost) return;
    if (!vanObj) {
      if (previewFallback && !previewFallback.hidden) drawFallback(previewFallback, w, ht);
      return;
    }
    if (typeof w !== 'number' || typeof ht !== 'number') {
      w = Math.max(1, canvasHost.clientWidth || 640);
      ht = Math.max(1, canvasHost.clientHeight || 360);
    }
    vanObj.camera.aspect = w / Math.max(1, ht);
    vanObj.camera.updateProjectionMatrix();
    if (previewFallback && !previewFallback.hidden) drawFallback(previewFallback, w, ht);
    if (reduce && !posterMode && PM.gl.active() === 'depot') PM.gl.renderStill('depot');
  }

  function objectiveId() {
    for (var i = 0; i < FLOW.length; i++) if (!visited[FLOW[i]]) return FLOW[i];
    return null;
  }
  function objectiveFor(id) {
    var names = {
      post_office: 'FIND POST OFFICE HQ',
      sorting_hall: 'CALL AT THE SORTING HALL',
      shipyard: 'CROSS THE BRIDGE TO THE SHIPYARD'
    };
    return id ? names[id] : 'TOUR COMPLETE · SHIP CARGO AT THE YARD';
  }
  function objective() { return objectiveFor(objectiveId()); }
  function syncGuide() {
    if (!worldObj || !worldObj.setGuideTarget) return;
    var id = objectiveId(), doors = worldObj.doors || [], target = null;
    for (var i = 0; i < doors.length; i++) {
      var d = doors[i];
      if ((id && d.id === id) || (!id && d.zone)) { target = d; break; }
    }
    if (target) worldObj.setGuideTarget(target.x, target.z);
    else worldObj.setGuideTarget(null, null);
  }
  function markVisited(id) {
    if (!id || visited[id]) return;
    visited[id] = true;
    writeJson(VISIT_KEY, visited);
    syncGuide();
    if (PM.game) PM.game.award('depotVisit', { id: id });
  }
  var disposingScene = false;
  function disposeScene() {
    if (disposingScene) return;
    disposingScene = true;
    if (PM.gl && PM.gl.unregister) PM.gl.unregister('depot', false);
    glEntry = null;
    detachDomListeners();
    unobserveResize();
    if (controlsObj) { controlsObj.destroy(); controlsObj = null; }
    if (hudObj) { hudObj.destroy(); hudObj = null; }
    if (vanObj) { vanObj.dispose(); vanObj = null; }
    if (worldObj) { D.world.dispose(); worldObj = null; }
    disposingScene = false;
  }
  function ensureScene() {
    if (worldObj) {
      if (PM.gl && PM.gl.active() !== 'depot') mountRenderer();
      sceneError = null;
      return true;
    }
    if (posterMode || !THREE || !PM.gl || !PM.gl.ensure || !PM.gl.ensure()) {
      sceneError = !THREE ? 'Three.js unavailable' : (posterMode ? 'Poster route' : 'WebGL unavailable');
      return false;
    }
    try {
      worldObj = D.world.build({ theme: theme, shadows: quality === 'high', quality: quality, density: density, seed: seed || Date.now() });
      vanObj = D.van.create({ theme: theme, world: worldObj });
      worldObj.scene.add(vanObj.group);
      vanObj.setPosition(worldObj.spawn.x, worldObj.spawn.z, worldObj.spawn.heading);
      syncCargo();
      vanObj.setLighting(armed && worldObj.dusk);
      vanObj.updateCamera(0, armed ? 'full' : 'preview');
      hudObj = D.hud.create({ root: hudHost, world: worldObj, theme: theme,
        onPause: togglePause, onExit: disarm, onHelp: showHelp, onSkip: openSkip });
      controlsObj = D.controls.create({
        touchRoot: touchHost, wheelTarget: canvasHost,
        isActive: function () { return armed && !paused && !panelOpen && !helpOpen; },
        onWheel: function (d) { if (vanObj) vanObj.zoom(d); }
      });
      controlsObj.setEnabled(armed && !reduce);
      attachDomListeners();
      observeResize();
      worldObj.focusShadows(vanObj.getPosition());
      prevSide = D.world.sideOf(vanObj.getPosition().z, vanObj.getPosition().x);
      glEntry = PM.gl.register('depot', {
        scene: worldObj.scene, camera: vanObj.camera, frame: frame, resize: resize,
        dispose: disposeScene, fullDpr: true, pixelRatio: quality === 'high' ? 1.5 : 1,
        onDeactivate: function () { engine(false, 0); }
      });
      syncGuide();
      if (!mountRenderer()) throw new Error('WebGL renderer unavailable');
      resize();
      sceneError = null;
      return true;
    } catch (err) {
      sceneError = (err && err.message) || String(err);
      disposeScene();
      return false;
    }
  }
  function rebuildWorld(newSeed) {
    if (newSeed) seed = Date.now();
    if (D.dialogs && D.dialogs.isOpen && D.dialogs.isOpen()) D.dialogs.close();
    var wasActive = !!(PM.gl && PM.gl.active() === 'depot');
    var hadScene = !!worldObj;
    disposeScene();
    if (!posterMode && (hadScene || armed)) {
      if (ensureScene()) {
        if (worldObj && vanObj) {
          worldObj.setObjectiveDoor(objectiveId());
          syncGuide();
          worldObj.focusShadows(vanObj.getPosition());
        }
        if (wasActive || armed) PM.gl.activate('depot');
        if (reduce) renderStill();
      }
    }
  }
  function syncPreview() {
    if (armed || posterMode) return;
    if (previewOn && !reduce && THREE && visible && ensureScene()) {
      previewFallback.hidden = true;
      if (canvasHost) canvasHost.hidden = false;
      startLoop();
    } else {
      stopLoop();
      if (canvasHost) canvasHost.hidden = true;
      previewFallback.hidden = false;
      drawFallback(previewFallback, 320, 160);
    }
    resize();
  }

  function showHelp() {
    if (!footer || !THREE || helpCard) return;
    pauseForPanel();
    helpOpen = true;
    helpCard = h('div', { class: 'depot-help', role: 'dialog', 'aria-label': 'Depot controls' },
      h('div', { class: 'depot-help-card panel' },
        h('span', { class: 'bracket-label', text: '<CONTROLS>_' }),
        h('h2', { text: 'TAKE THE VAN.' }),
        h('p', { class: 'hand', text: '↳ drive gentle, drift bold, deliver everything' }),
        h('div', { class: 'depot-help-grid mono' },
          h('span', { text: 'WASD / ARROWS' }), h('span', { text: 'DRIVE' }),
          h('span', { text: 'SPACE' }), h('span', { text: 'HANDBRAKE DRIFT' }),
          h('span', { text: 'E / ACT' }), h('span', { text: 'ENTER · SHIP AT THE LOADING BAY' }),
          h('span', { text: 'H / M / ?' }), h('span', { text: 'HORN / MUTE / HELP' }),
          h('span', { text: 'MOUSE / PINCH' }), h('span', { text: 'ZOOM' }),
          h('span', { text: 'ESC / OUTSIDE' }), h('span', { text: 'BACK TO THE PREVIEW' })
        ),
        h('button', { type: 'button', class: 'btn btn-primary', text: 'GOT IT', onclick: function () { hideHelp(); } })
      )
    );
    panelHost.appendChild(helpCard);
    writeJson(HELP_KEY, { seen: true });
  }
  function hideHelp() {
    if (helpCard && helpCard.parentNode) helpCard.parentNode.removeChild(helpCard);
    helpCard = null;
    if (helpOpen) { helpOpen = false; resumeAfterPanel(); }
  }

  function flushDrive(distance) {
    if (!distance) return;
    driveBuffer += distance;
    if (driveBuffer >= 1 || distance > 3) {
      if (PM.game && PM.game.recordDrive) PM.game.recordDrive(driveBuffer);
      driveBuffer = 0;
    }
  }
  function checkBridge() {
    var pos = vanObj.getPosition(), side = D.world.sideOf(pos.z, pos.x);
    var s = PM.game && PM.game.state();
    if (prevSide && side !== prevSide && side !== 'bridge' && prevSide !== 'bridge' && s && s.badges.indexOf('bridge_cross') === -1) {
      PM.game.award('bridgeCross');
      PM.sound.play('bridge');
    }
    if (side !== 'bridge') prevSide = side;
  }
  function pauseForPanel() {
    paused = true;
    if (hudObj) hudObj.setPaused(true);
    if (controlsObj) controlsObj.setEnabled(false);
    engine(false, 0);
  }
  function resumeAfterPanel() {
    if (panelOpen || helpOpen || !armed) return;
    paused = false;
    if (hudObj) hudObj.setPaused(false);
    if (controlsObj) controlsObj.setEnabled(!reduce);
  }
  function enter(door) {
    D.emit('enter', { id: door.id, name: door.name });
    markVisited(door.id);
    PM.sound.play('door');
    pauseForPanel();
    panelOpen = true;
    var promise = D.dialogs && D.dialogs.open
      ? D.dialogs.open(door.id, { host: panelHost, title: door.name })
      : Promise.resolve(true);
    Promise.resolve(promise).then(afterPanel, afterPanel);
  }
  function afterPanel() {
    panelOpen = false;
    resumeAfterPanel();
  }
  function openSkip() {
    if (posterMode) return;
    if (!D.dialogs || !D.dialogs.skip) {
      PM.ui.toast('The loading panels are unavailable.', { type: 'warn' });
      return;
    }
    pauseForPanel();
    panelOpen = true;
    Promise.resolve(D.dialogs.skip({ host: panelHost })).then(afterPanel, afterPanel);
  }
  function shipCargo() {
    var count = PM.cargo ? PM.cargo.used() : cargoWanted;
    markVisited('shipyard');
    D.emit('ship', { count: count });
    if (PM.cargo && PM.cargo.clear) PM.cargo.clear();
    syncCargo();
    syncGuide();
    if (PM.sound) PM.sound.play('pop');
    PM.ui.toast(count ? 'Shipped ' + count + ' crate' + (count === 1 ? '' : 's') + ' from the loading bay.' : 'Empty manifest filed · load parcels next time.', { type: 'good' });
  }
  function fillHud(pos, prompt, time) {
    var id = objectiveId();
    hudState.speed = vanObj ? vanObj.getSpeed() : 0;
    hudState.cargo = PM.cargo ? PM.cargo.used() : (vanObj ? vanObj.getCargoCount() : cargoWanted);
    hudState.capacity = PM.cargo ? PM.cargo.capacity() : 28;
    hudState.visited = visited;
    hudState.time = time || 0;
    hudState.objective = objectiveFor(id);
    hudState.objectiveId = id;
    hudState.van = pos;
    hudState.prompt = prompt || '';
    if (hudObj) hudObj.update(hudState);
  }
  function handleActions() {
    if (!controlsObj) return;
    if (controlsObj.consume('interact') && worldObj && vanObj) {
      var near = worldObj.findNearDoor(vanObj.getPosition());
      if (near) {
        if (near.zone) shipCargo(); else enter(near);
      }
    }
    if (controlsObj.consume('horn')) PM.sound.play('horn');
    if (controlsObj.consume('mute')) {
      var next = !settings().sound;
      if (PM.game) PM.game.setSetting('sound', next);
      PM.ui.toast(next ? 'Sound on.' : 'Sound muted.', { type: 'info', duration: 1800 });
      if (!next) engine(false, 0);
    }
    if (controlsObj.consume('help')) { if (helpCard) hideHelp(); else showHelp(); }
    if (controlsObj.consume('exit')) disarm();
  }
  function frame(dt, time) {
    if (posterMode || !worldObj || !vanObj || document.hidden || !visible) return;
    dt = Math.min(0.05, Math.max(0, Number(dt) || 0));
    var pos, door, speed, id;
    if (armed) {
      handleActions();
      if (!paused && !reduce && controlsObj) {
        var result = vanObj.update(dt, controlsObj.getInput(), worldObj, time);
        flushDrive(result.distance);
        checkBridge();
        if (!fpsTime) resetFps();
        fpsFrames += 1;
        var fpsElapsed = (performance.now() - fpsTime) / 1000;
        if (fpsElapsed >= 0.5) {
          var fps = fpsFrames / fpsElapsed;
          fpsFrames = 0; fpsTime = performance.now();
          if (fps < 30) fpsLowStart += fpsElapsed; else fpsLowStart = 0;
          if (quality === 'high' && fpsLowStart >= 3) {
            resetFps();
            setQuality('low', { auto: true, rebuild: true, silent: false, toast: 'Low quality enabled for smoother driving.' });
            return;
          }
        }
      }
      pos = vanObj.getPosition();
      door = paused ? null : worldObj.findNearDoor(pos);
      id = objectiveId();
      worldObj.setActiveDoor(door && door.id);
      worldObj.setObjectiveDoor(id);
      syncGuide();
      worldObj.focusShadows(pos);
      vanObj.updateCamera(dt, 'full');
      worldObj.update(time, dt, pos);
      speed = vanObj.getSpeed();
      engine(!paused && !reduce && speed > 0.3, speed / vanObj.maxSpeed);
      fillHud(pos, door ? (door.zone ? 'E / ACT: SHIP CARGO' : 'E / ACT: ENTER ' + door.name) : '', time);
    } else {
      vanObj.idle(dt, time);
      vanObj.updateCamera(dt, 'preview');
      pos = vanObj.getPosition();
      worldObj.setObjectiveDoor(objectiveId());
      syncGuide();
      worldObj.focusShadows(pos);
      worldObj.update(time, dt, pos);
      engine(false, 0);
    }
  }
  function renderStill() {
    if (!worldObj || !vanObj || !reduce || posterMode || !PM.gl) return;
    if (PM.gl.getQuality() !== quality) PM.gl.setQuality(quality);
    syncGlPixelRatio();
    var pos = vanObj.getPosition();
    worldObj.setObjectiveDoor(objectiveId());
    syncGuide();
    worldObj.focusShadows(pos);
    worldObj.update(0, 0, pos);
    vanObj.updateCamera(0, armed ? 'full' : 'preview');
    PM.gl.renderStill('depot');
    if (armed) fillHud(pos, '', 0);
  }
  function stopLoop() {
    if (PM.gl && PM.gl.active() === 'depot') PM.gl.deactivate('depot');
    engine(false, 0);
  }
  function startLoop() {
    if (posterMode || !worldObj || !PM.gl) return;
    if (PM.gl.getQuality() !== quality) PM.gl.setQuality(quality);
    syncGlPixelRatio();
    if (glEntry) PM.gl.resize('depot');
    if (reduce) { renderStill(); return; }
    accumulator = 0;
    if (PM.gl.active() !== 'depot') PM.gl.activate('depot');
  }

  function arm() {
    if (armed || posterMode) return;
    if (isMobileLike() && quality === 'high') {
      quality = 'low'; syncGlPixelRatio(); updateQualityUi();
      if (PM.gl && PM.gl.setQuality) PM.gl.setQuality(quality);
      if (PM.game && PM.game.setSetting) PM.game.setSetting('depotQuality', 'low');
    }
    resetFps();
    armed = true; paused = false;
    footer.classList.add('is-armed');
    if (takeVan) takeVan.textContent = 'DRIVING · ESC TO LEAVE';
    if (PM.sound) PM.sound.unlock();
    if (!THREE || !ensureScene()) {
      previewFallback.hidden = false;
      if (canvasHost) canvasHost.hidden = true;
      startLoop();
      return;
    }
    if (canvasHost) canvasHost.hidden = false;
    previewFallback.hidden = true;
    if (controlsObj) controlsObj.setEnabled(!reduce);
    if (hudObj) hudObj.setPaused(false);
    vanObj.setLighting(worldObj.dusk);
    resize();
    startLoop();
    var help = readJson(HELP_KEY, {});
    if (!help.seen && !reduce) showHelp();
  }
  function disarm() {
    if (!armed) return;
    armed = false; paused = false; panelOpen = false;
    resetFps();
    hideHelp();
    if (D.dialogs && D.dialogs.close && D.dialogs.isOpen && D.dialogs.isOpen()) D.dialogs.close();
    engine(false, 0);
    if (controlsObj) controlsObj.setEnabled(false);
    if (hudObj) hudObj.setPaused(false);
    footer.classList.remove('is-armed');
    if (takeVan) takeVan.textContent = 'TAKE THE VAN';
    if (driveBuffer) {
      if (PM.game && PM.game.recordDrive) PM.game.recordDrive(driveBuffer);
      driveBuffer = 0;
    }
    if (canvasHost) canvasHost.hidden = !previewOn;
    previewFallback.hidden = previewOn;
    syncPreview();
    resize();
  }
  function togglePause() {
    if (!armed || !THREE) return;
    paused = !paused;
    if (hudObj) hudObj.setPaused(paused);
    if (controlsObj) controlsObj.setEnabled(!paused && !reduce && !panelOpen && !helpOpen);
    if (paused) engine(false, 0);
  }
  function applySettings(e) {
    var s = settings();
    if (!booted) {
      prevSettings = { theme: s.theme, depotQuality: s.depotQuality, depotDensity: s.depotDensity, depotPreview: s.depotPreview, sound: s.sound };
      return;
    }
    var key = e && e.detail && e.detail.key;
    var all = !key || key === 'all';
    var changedTheme = all || key === 'theme';
    var changedQuality = all || key === 'depotQuality';
    var changedDensity = all || key === 'depotDensity';
    var changedPreview = all || key === 'depotPreview';
    var changedMotion = all || key === 'motion';
    if (changedMotion) {
      reduce = !!(PM.ui && PM.ui.reducedMotion && PM.ui.reducedMotion());
      if (controlsObj) controlsObj.setEnabled(armed && !paused && !reduce && !panelOpen && !helpOpen);
    }
    if (changedQuality && prevSettings.depotQuality !== s.depotQuality) {
      quality = s.depotQuality === 'high' && !isMobileLike() ? 'high' : 'low';
      if (PM.gl && PM.gl.setQuality) PM.gl.setQuality(quality);
      syncGlPixelRatio();
      if (glEntry) PM.gl.resize('depot');
    }
    if (changedDensity && prevSettings.depotDensity !== s.depotDensity) density = s.depotDensity === 'open' ? 'open' : 'balanced';
    if (changedTheme && prevSettings.theme !== s.theme) theme = s.theme || 'midnight';
    if ((changedTheme && prevSettings.theme !== theme) || (changedQuality && prevSettings.depotQuality !== s.depotQuality) || (changedDensity && prevSettings.depotDensity !== s.depotDensity)) rebuildWorld();
    if (changedPreview && prevSettings.depotPreview !== s.depotPreview) { previewOn = s.depotPreview !== false; syncPreview(); }
    if (changedMotion && !posterMode && !armed) syncPreview();
    if (!s.sound) engine(false, 0);
    prevSettings = { theme: s.theme, depotQuality: s.depotQuality, depotDensity: s.depotDensity, depotPreview: s.depotPreview, sound: s.sound };
    resize();
    drawFallback(previewFallback, armed ? 640 : 320, armed ? 360 : 160);
  }

  function enterPoster() {
    posterMode = true;
    if (armed) disarm();
    stopLoop();
    disposeScene();
    if (PM.gl && PM.gl.disposeIfIdle) PM.gl.disposeIfIdle();
    if (canvasHost) canvasHost.hidden = true;
    if (previewFallback) {
      previewFallback.hidden = false;
      drawFallback(previewFallback, 640, 360);
    }
    if (footer) footer.classList.add('is-poster');
    if (previewTag) previewTag.textContent = 'STUDY ROOM / PREVIEW';
  }
  function leavePoster() {
    if (!posterMode) return;
    posterMode = false;
    if (footer) footer.classList.remove('is-poster');
    if (previewTag) previewTag.textContent = 'LIVE / TOY TOWN';
    syncPreview();
    if (!previewOn || reduce || !THREE) {
      if (previewFallback) {
        previewFallback.hidden = false;
        drawFallback(previewFallback, 320, 160);
      }
      return;
    }
    if (ensureScene()) {
      resize();
      PM.gl.activate('depot');
    }
  }
  function routeChanged(e) {
    var name = (e && e.detail && e.detail.name) || '';
    if (name === 'home') {
      if (posterMode) leavePoster();
      else syncPreview();
      return;
    }
    if (name === 'journal') { enterPoster(); return; }
    // Any other route removes the depot footer from view. Release its shared
    // renderer so the GL context is not kept alive off-screen.
    if (armed) disarm();
    stopLoop();
    disposeScene();
    if (PM.gl && PM.gl.disposeIfIdle) PM.gl.disposeIfIdle();
  }

  function teardown() {
    stopLoop();
    engine(false, 0);
    disposeScene();
    docOffs.forEach(function (off) { off(); });
    docOffs = [];
    if (cargoOff) { cargoOff(); cargoOff = null; }
    if (intersectionObserver) {
      try { intersectionObserver.disconnect(); } catch (e) {}
      intersectionObserver = null;
    }
    unobserveResize();
    if (PM.gl && PM.gl.disposeIfIdle) PM.gl.disposeIfIdle();
  }
  function boot() {
    if (booted) return;
    booted = true;
    buildDom();
    var s = settings();
    theme = s.theme || 'midnight';
    quality = s.depotQuality === 'high' && !isMobileLike() ? 'high' : 'low';
    density = s.depotDensity === 'open' ? 'open' : 'balanced';
    previewOn = s.depotPreview !== false;
    reduce = !!(PM.ui && PM.ui.reducedMotion && PM.ui.reducedMotion());
    if (isMobileLike() && quality === 'high') quality = 'low';
    visited = readJson(VISIT_KEY, {});
    prevSettings = { theme: s.theme, depotQuality: s.depotQuality, depotDensity: s.depotDensity, depotPreview: s.depotPreview, sound: s.sound };
    resetFps();
    docOffs.push(listen(document, 'pm:settings', applySettings));
    docOffs.push(listen(document, 'pm:rankup', syncCargo));
    docOffs.push(listen(document, 'pm:route', routeChanged));
    if (PM.cargo && PM.cargo.onChange) cargoOff = PM.cargo.onChange(syncCargo);
    syncCargo();
    updateQualityUi();
    docOffs.push(listen(document, 'visibilitychange', function () {
      if (document.hidden) { stopLoop(); engine(false, 0); }
      else if (!posterMode && (armed || (previewOn && visible))) startLoop();
    }));
    docOffs.push(listen(window, 'pagehide', teardown));
    if (window.IntersectionObserver) {
      intersectionObserver = new IntersectionObserver(function (entries) {
        visible = !!entries[0].isIntersecting;
        if (posterMode) return;
        if (!visible) { stopLoop(); engine(false, 0); }
        else if (armed || (previewOn && !reduce)) startLoop();
        else if (previewOn && reduce && ensureScene()) { resize(); renderStill(); }
        else stopLoop();
      }, { threshold: 0.05 });
      try { intersectionObserver.observe(footer); } catch (e) {}
    }
    syncPreview();
    if (reduce && THREE && previewOn && visible && ensureScene()) {
      resize(); renderStill();
    }
  }

  D.emit = emit;
  D.on = on;
  D.open = arm;
  D.close = disarm;
  D.exit = disarm;
  D.isOpen = function () { return armed; };
  D.isFullscreen = function () { return false; };
  D.pause = function () { if (!paused) togglePause(); };
  D.resume = function () { if (paused) togglePause(); };
  D.rebuild = function () { rebuildWorld(true); };
  D.preview = function () { return previewOn; };
  D.state = function () {
    return {
      armed: armed, preview: previewOn, quality: quality, reduced: reduce,
      poster: posterMode, scene: !!worldObj, canvas: !!glCanvas(), error: sceneError
    };
  };
  D.diagnostic = function () {
    return {
      three: !!THREE, webgl: !!(PM.gl && PM.gl.renderer && PM.gl.renderer()),
      canvas: !!glCanvas(), scene: !!worldObj, armed: armed, preview: previewOn,
      poster: posterMode, reduced: reduce, error: sceneError
    };
  };
  D.setCargoCount = function (n) {
    cargoWanted = Math.max(0, Math.min(28, Math.floor(Number(n) || 0)));
    if (vanObj) vanObj.setCargoCount(cargoWanted);
    return cargoWanted;
  };
  D.sail = function () {
    if (!worldObj && THREE && ensureScene()) resize();
    return !!(worldObj && worldObj.sailShip && worldObj.sailShip());
  };
  D.getCargoCount = function () { return vanObj ? vanObj.getCargoCount() : cargoWanted; };
  D.getVanPosition = function () { return vanObj ? vanObj.getPosition() : null; };
  D.showHelp = showHelp;
  D.world = D.world || null;
  D.van = D.van || null;
  D.controls = D.controls || null;
  D.hud = D.hud || null;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
