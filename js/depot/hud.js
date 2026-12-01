(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var SIZE = 160;

  function create(opts) {
    opts = opts || {};
    var root = opts.root, world = opts.world;
    var theme = opts.theme || 'midnight';
    var colors = D.world.palette(theme);
    colors.dusk = theme === 'midnight' || theme === 'phosphor' || theme === 'vintage';
    colors.text = colors.ink;
    var segments = [], slots = [], promptText = '';
    var view = { mode: 'follow', zoom: 1, lastDraw: 0, force: true };
    var pointOut = { x: 0, y: 0 }, objectiveOut = { x: 0, y: 0 };
    var canvas = h('canvas', { class: 'depot-minimap-canvas', width: String(SIZE), height: String(SIZE), 'aria-hidden': 'true' });
    var ctx = canvas.getContext && canvas.getContext('2d');
    var prompt = h('div', { class: 'depot-prompt', hidden: true });
    var objective = h('div', { class: 'depot-objective chip', text: 'FIND POST OFFICE HQ' });
    var meterFill = h('div', { class: 'depot-meter-fill' });
    for (var i = 0; i < 18; i++) {
      var seg = h('i', { class: 'depot-meter-seg' }); segments.push(seg); meterFill.appendChild(seg);
    }
    var cargoWrap = h('div', { class: 'depot-cargo', 'aria-hidden': 'true' });
    for (var c = 0; c < 28; c++) {
      var slot = h('span', { class: 'depot-cargo-slot is-empty' }, h('i'));
      slots.push(slot); cargoWrap.appendChild(slot);
    }
    var cargoText = h('strong', { class: 'depot-cargo-text mono', text: '0 / 8 CRATES' });
    var pauseBtn = h('button', { type: 'button', class: 'depot-hud-btn', 'aria-pressed': 'false', text: 'PAUSE', onclick: function () { if (opts.onPause) opts.onPause(); } });
    var exitBtn = h('button', { type: 'button', class: 'depot-hud-btn', text: 'EXIT', onclick: function () { if (opts.onExit) opts.onExit(); } });
    var helpBtn = h('button', { type: 'button', class: 'depot-hud-btn', text: '?', 'aria-label': 'Controls help', onclick: function () { if (opts.onHelp) opts.onHelp(); } });
    var skipBtn = h('button', {
      type: 'button', class: 'depot-hud-btn depot-skip-btn', text: 'SKIP THE DRIVE',
      'aria-label': 'Skip the drive and load the van from a panel',
      onclick: function () { if (opts.onSkip) opts.onSkip(); }
    });
    var modeBtn = h('button', {
      type: 'button', class: 'depot-map-btn', 'aria-pressed': 'false', text: 'FOLLOW',
      'aria-label': 'Toggle north-up or follow heading', onclick: toggleMode
    });
    var key = h('span', { class: 'depot-minimap-key mono', text: '▲ YOU  ● DOOR  ◆ CARGO' });
    var zoomOut = h('button', { type: 'button', class: 'depot-map-btn', text: '−', 'aria-label': 'Zoom minimap out', onclick: function () { setZoom(view.zoom / 1.25); } });
    var zoomIn = h('button', { type: 'button', class: 'depot-map-btn', text: '+', 'aria-label': 'Zoom minimap in', onclick: function () { setZoom(view.zoom * 1.25); } });
    var el = h('div', { class: 'depot-hud' },
      h('div', { class: 'depot-hud-top' }, objective,
        h('div', { class: 'depot-hud-buttons' }, skipBtn, helpBtn, pauseBtn, exitBtn)),
      h('div', { class: 'depot-hud-bottom' },
        h('div', { class: 'depot-minimap' },
          h('div', { class: 'depot-minimap-head' }, h('span', { class: 'eyebrow', text: '<MINIMAP>_' }), modeBtn),
          canvas,
          h('div', { class: 'depot-minimap-foot' }, key,
            h('span', { class: 'depot-map-zoom' }, zoomOut, zoomIn))),
        h('div', { class: 'depot-instruments' },
          h('span', { class: 'eyebrow', text: 'SPEED' }),
          h('div', { class: 'depot-meter' }, meterFill),
          h('span', { class: 'depot-speed mono', text: '0 KM/H' }),
          h('div', { class: 'depot-cargo-head' }, h('span', { class: 'eyebrow', text: 'CARGO' }), cargoText), cargoWrap
        )
      ),
      prompt
    );
    if (root) root.appendChild(el);

    function mapData() { return world && world.mapData ? world.mapData() : null; }
    function toggleMode() {
      view.mode = view.mode === 'follow' ? 'north' : 'follow';
      modeBtn.textContent = view.mode === 'follow' ? 'FOLLOW' : 'NORTH-UP';
      modeBtn.setAttribute('aria-pressed', String(view.mode === 'north'));
      key.textContent = view.mode === 'follow' ? '▲ YOU  ● DOOR  ◆ CARGO' : '▲ HEADING  ● DOOR  ◆ CARGO';
      view.force = true;
      if (PM.sound) PM.sound.play('click');
    }
    function setZoom(value) {
      view.zoom = Math.max(0.6, Math.min(2.6, value));
      view.force = true;
      if (PM.sound) PM.sound.play('click');
    }

    function project(x, z, van, following, scale, out) {
      var dx = x - van.x, dz = z - van.z;
      out = out || pointOut;
      if (!following) {
        out.x = SIZE / 2 + dx * scale; out.y = SIZE / 2 + dz * scale;
        return out;
      }
      var h = van.heading || 0;
      out.x = SIZE / 2 + (dx * Math.cos(h) + dz * Math.sin(h)) * scale;
      out.y = SIZE / 2 + (-dx * Math.sin(h) + dz * Math.cos(h)) * scale;
      return out;
    }
    function strokeLine(points, data, van, following, scale) {
      if (!ctx || !points || points.length < 2) return;
      ctx.beginPath();
      for (var i = 0; i < points.length; i++) {
        var q = project(points[i].x, points[i].z, van, following, scale, pointOut);
        if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y);
      }
      ctx.stroke();
    }
    function drawMap(data, state) {
      if (!ctx || !data || !state) return;
      var now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      // Ten frames a second is plenty for a 160px inset map.
      if (!view.force && now - view.lastDraw < 100) return;
      view.lastDraw = now; view.force = false;
      var van = state.van || { x: 0, z: 0, heading: 0 };
      var following = view.mode === 'follow';
      var scale = (SIZE / 120) * view.zoom;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.fillStyle = colors.dusk ? '#3E5C4B' : '#73956E'; ctx.fillRect(0, 0, SIZE, SIZE);

      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (data.harbour) {
        var hq = project(data.harbour.x, data.harbour.z, van, following, scale, objectiveOut);
        ctx.save(); ctx.translate(hq.x, hq.y);
        ctx.fillStyle = '#4E93A8'; ctx.strokeStyle = '#9ED9EA'; ctx.lineWidth = Math.max(1, view.zoom);
        ctx.beginPath();
        if (ctx.ellipse) ctx.ellipse(0, 0, data.harbour.rx * scale, data.harbour.rz * scale, 0, 0, Math.PI * 2);
        else { ctx.scale(data.harbour.rx * scale, data.harbour.rz * scale); ctx.arc(0, 0, 1, 0, Math.PI * 2); }
        ctx.fill(); ctx.stroke(); ctx.restore();
      }
      ctx.strokeStyle = '#9ED9EA'; ctx.lineWidth = Math.max(2, (data.river && data.river.half || 9) * scale * 1.3);
      strokeLine(data.river && data.river.points, data, van, following, scale);
      (data.roads || []).forEach(function (r) {
        ctx.strokeStyle = colors.dusk ? '#B9B2A6' : '#E9E2CF';
        ctx.lineWidth = Math.max(2, r.width * scale);
        strokeLine(r.points, data, van, following, scale);
      });
      var objectiveDoor = null, doors = data.doors || [];
      doors.forEach(function (d) {
        if (d.id === state.objectiveId) objectiveDoor = d;
        if (d.zone) return; // the loading bay gets its own diamond below
        var q = project(d.x, d.z, van, following, scale, pointOut);
        if (q.x < -12 || q.x > SIZE + 12 || q.y < -12 || q.y > SIZE + 12) return;
        var seen = !!(state.visited && state.visited[d.id]);
        var pulse = seen ? 1 : 0.62 + Math.abs(Math.sin((state.time || 0) * 3)) * 0.38;
        ctx.globalAlpha = pulse;
        ctx.fillStyle = d.id === state.objectiveId ? colors.accent : (colors.dusk ? colors.paper : colors.accent2);
        ctx.fillRect(q.x - 7, q.y - 7, 14, 14);
        ctx.fillStyle = colors.bg;
        ctx.font = '700 10px "IBM Plex Mono", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(d.glyph || '?'), q.x, q.y + 0.5);
        ctx.globalAlpha = 1;
      });

      // The shipyard loading bay is a zone, not a door: mark it with a diamond.
      if (data.zone) {
        var zq = project(data.zone.x, data.zone.z, van, following, scale, objectiveOut);
        if (zq.x >= -12 && zq.x <= SIZE + 12 && zq.y >= -12 && zq.y <= SIZE + 12) {
          ctx.save(); ctx.translate(zq.x, zq.y);
          ctx.globalAlpha = 0.7 + Math.abs(Math.sin((state.time || 0) * 3)) * 0.3;
          ctx.fillStyle = colors.accent2 || '#C6FF3D';
          ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(9, 0); ctx.lineTo(0, 9); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = colors.bg; ctx.font = '700 10px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Y', 0, 0.5);
          ctx.restore(); ctx.globalAlpha = 1;
        }
      }

      // Off-map objective arrow, pinned to the map edge.
      if (objectiveDoor) {
        var oq = project(objectiveDoor.x, objectiveDoor.z, van, following, scale, objectiveOut);
        if (oq.x < 8 || oq.x > SIZE - 8 || oq.y < 8 || oq.y > SIZE - 8) {
          var cx = SIZE / 2, cy = SIZE / 2, vx = oq.x - cx, vy = oq.y - cy;
          var ang = Math.atan2(vy, vx), rx = SIZE / 2 - 12, ry = SIZE / 2 - 12;
          var t = Math.min(rx / Math.max(0.001, Math.abs(Math.cos(ang))), ry / Math.max(0.001, Math.abs(Math.sin(ang))));
          var ax = cx + Math.cos(ang) * t, ay = cy + Math.sin(ang) * t;
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang + Math.PI / 2);
          ctx.fillStyle = colors.accent; ctx.beginPath();
          ctx.moveTo(0, -9); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
          ctx.restore();
          ctx.fillStyle = colors.text || colors.ink; ctx.font = '700 9px "IBM Plex Mono", monospace';
          ctx.textAlign = 'center'; ctx.fillText(String(objectiveDoor.short || 'GOAL'), Math.max(24, Math.min(SIZE - 24, ax)), Math.max(10, Math.min(SIZE - 4, ay + 12)));
        }
      }

      ctx.save(); ctx.translate(SIZE / 2, SIZE / 2);
      if (!following) ctx.rotate(van.heading || 0);
      ctx.fillStyle = colors.ink || '#F2EFE6'; ctx.strokeStyle = colors.bg; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath();
      ctx.fill(); ctx.stroke(); ctx.restore();
    }

    function update(state) {
      state = state || {};
      var ratio = Math.max(0, Math.min(1, (state.speed || 0) / D.van.constants.maxSpeed));
      var on = Math.round(ratio * segments.length);
      for (var i = 0; i < segments.length; i++) segments[i].classList.toggle('is-on', i < on);
      var speedNode = el.querySelector('.depot-speed');
      if (speedNode) speedNode.textContent = Math.round(ratio * 62) + ' KM/H';
      var cap = Math.max(1, Math.min(slots.length, Number(state.capacity) || (PM.cargo ? PM.cargo.capacity() : 8)));
      var load = Math.max(0, Math.min(cap, Number(state.cargo) || 0));
      cargoText.textContent = load + ' / ' + cap + ' CRATES';
      for (var c = 0; c < slots.length; c++) {
        slots[c].hidden = c >= cap;
        slots[c].classList.toggle('is-filled', c < load);
        slots[c].classList.toggle('is-empty', c >= load);
      }
      if (state.objective && objective.textContent !== state.objective.toUpperCase()) objective.textContent = state.objective.toUpperCase();
      if (state.prompt !== promptText) { promptText = state.prompt || ''; prompt.textContent = promptText; prompt.hidden = !promptText; }
      drawMap(mapData(), state);
    }
    function setPaused(v) {
      pauseBtn.textContent = v ? 'RESUME' : 'PAUSE';
      pauseBtn.setAttribute('aria-pressed', String(!!v));
    }
    function destroy() { if (el && el.parentNode) el.parentNode.removeChild(el); }
    return {
      element: el, update: update, setPaused: setPaused, destroy: destroy,
      refreshMap: function () { view.force = true; }, toggleMode: toggleMode, setZoom: setZoom
    };
  }
  D.hud = { create: create };
})();
