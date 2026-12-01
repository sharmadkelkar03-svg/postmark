(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  D.world = D.world || {};
  var THREE = window.THREE;

  // One 600 x 600 town, origin at the centre. The sketch is 1060 x 1060 px;
  // every sketch point uses toWorld(px, py) = [(px-530)*0.566, (py-530)*0.566].
  var SIZE = 600, HALF = SIZE / 2, SKETCH = 1060, SKETCH_SCALE = 0.566;
  var ROAD_HALF = 6, ROAD_SOFT = 3;
  var WATER_Y = -0.85, DECK_Y = 3, PIER_Y = 1.15;
  var BRIDGE_HALF = ROAD_HALF + 1.5, BRIDGE_RAMP = 9;
  var HARBOUR = { x: -190, z: 95, rx: 75, rz: 62 };
  var PIER = { x: -178, z0: 152, z1: 78, half: 7 };
  var ZONE = { x: -150, z: 150, r: 14 };
  var CELL = 16, CLEAR_EPS = 0.06;
  var current = null, activeCtx = null, seedValue = 1, pads = [];

  function toWorld(px, py) { return { x: (px - SKETCH / 2) * SKETCH_SCALE, z: (py - SKETCH / 2) * SKETCH_SCALE }; }
  function pxPoints(list) { return list.map(function (p) { return toWorld(p[0], p[1]); }); }

  // Sheet 07 road centre lines, exactly as drawn, in sketch order.
  var ROAD_LINES = [
    { name: 'R1', tarmac: true, points: pxPoints([[80, 45], [80, 425], [330, 485], [550, 485], [830, 345], [990, 345]]) },
    { name: 'R2', tarmac: false, points: pxPoints([[550, 485], [550, 145], [830, 55]]) },
    { name: 'R3', tarmac: false, points: pxPoints([[330, 485], [350, 855], [630, 925]]) },
    { name: 'R4', tarmac: false, points: pxPoints([[830, 345], [860, 905]]) }
  ];

  var BUILDINGS = [
    { id: 'post_office', name: 'POST OFFICE HQ', short: 'POST HQ', glyph: 'H', icon: 'envelope', type: 'posthq', px: [140, 105, 170, 100] },
    { id: 'sorting_hall', name: 'SORTING HALL', short: 'SORTING', glyph: 'S', icon: 'stamp', type: 'sorting', px: [630, 145, 150, 100] },
    { id: 'warehouse', name: 'WAREHOUSE', short: 'WAREHOUSE', glyph: 'W', icon: 'paper', type: 'warehouse', px: [160, 265, 120, 80] },
    { id: 'clock_tower', name: 'CLOCK TOWER', short: 'CLOCK', glyph: 'C', icon: 'book', type: 'clock', px: [890, 145, 70, 70] },
    { id: 'cafe', name: 'CAFE', short: 'CAFE', glyph: 'E', icon: 'book', type: 'cafe', px: [360, 895, 110, 70] },
    { id: 'fuel_station', name: 'FUEL STATION', short: 'FUEL', glyph: 'F', icon: 'paper', type: 'fuel', px: [890, 915, 100, 70] },
    { id: 'market', name: 'MARKET STALL ROW', short: 'MARKET', glyph: 'M', icon: 'sticker', type: 'market', px: [670, 955, 170, 60] },
    { id: 'cottage', name: 'COTTAGE', short: 'COTTAGE', glyph: 'G', icon: 'sticker', type: 'cottage', px: [80, 895, 110, 70] },
    { id: 'shipyard', name: 'SHIPYARD', short: 'SHIPYARD', glyph: 'Y', icon: 'anchor', type: 'shipyard', px: [80, 755, 270, 80] },
    { id: 'lighthouse', name: 'LIGHTHOUSE', short: 'LIGHT', glyph: 'L', icon: 'anchor', type: 'lighthouse', px: [935, 570, 70, 70] }
  ];
  var SIGN_TEXT = {
    post_office: 'POST OFFICE HQ', sorting_hall: 'SORTING HALL', warehouse: 'WAREHOUSE',
    clock_tower: 'CLOCK TOWER', cafe: 'CAFE', fuel_station: 'FUEL STATION',
    market: 'MARKET STALL ROW', cottage: 'COTTAGE', shipyard: 'SHIPYARD', lighthouse: 'LIGHTHOUSE'
  };

  function css(name, fallback) { try { var v = getComputedStyle(document.documentElement).getPropertyValue(name); return (v && v.trim()) || fallback; } catch (e) { return fallback; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function grey(value) { try { var c = new THREE.Color(value), g = c.r * 0.299 + c.g * 0.587 + c.b * 0.114; return new THREE.Color(g, g, g); } catch (e) { return new THREE.Color('#888'); } }
  function palette(theme) {
    var p = {
      accent: css('--accent', '#FF5B1F'), accent2: css('--accent2', '#C6FF3D'), accent3: css('--accent3', '#5CE1E6'),
      ink: css('--text', '#F2EFE6'), bg: css('--bg', '#0E0F12'), surface: css('--surface2', '#1E2128'), paper: css('--stamp-paper', '#EDE7D6')
    };
    if (theme === 'vintage') Object.keys(p).forEach(function (k) { p[k] = '#' + grey(p[k]).getHexString(); });
    return p;
  }
  function rng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function noise(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    function hash(a, b) { var n = Math.sin(a * 127.1 + b * 311.7 + seedValue * 0.00017) * 43758.5453; return n - Math.floor(n); }
    var u = smooth(fx), v = smooth(fz);
    var a = hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u;
    var b = hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u;
    return a * (1 - v) + b * v;
  }
  function fbm(x, z, oct) {
    var v = 0, a = 0.55, f = 1, s = 0;
    for (var i = 0; i < (oct || 4); i++) { v += a * noise(x * f, z * f); s += a; a *= 0.5; f *= 2.05; }
    return v / (s || 1);
  }

  // River band: y ~ 595..665 px -> z ~ 37..76. It widens into the west basin.
  function riverCentre(x) { return 61 + Math.sin(x * 0.0075) * 2; }
  function riverHalf(x) { return lerp(22, 14, smooth((x + 230) / 480)); }
  function inRiver(x, z, pad) { return Math.abs(z - riverCentre(x)) < riverHalf(x) + (pad || 0); }
  function inHarbour(x, z, pad) {
    var dx = (x - HARBOUR.x) / (HARBOUR.rx + (pad || 0)), dz = (z - HARBOUR.z) / (HARBOUR.rz + (pad || 0));
    return dx * dx + dz * dz < 1;
  }
  function inWater(x, z, r) { return inRiver(x, z, r) || inHarbour(x, z, r); }
  function onPier(x, z) { return Math.abs(x - PIER.x) <= PIER.half && z <= PIER.z0 + 8 && z >= PIER.z1 - 8; }
  function inApron(x, z) { return Math.abs(x - PIER.x) <= PIER.half + 12 && z >= PIER.z0 && z <= PIER.z0 + 34; }

  function closestOnSegment(x, z, s) {
    var px = x - s.ax, pz = z - s.az;
    var t = clamp((px * s.dx + pz * s.dz) * s.inv * s.inv, 0, 1);
    var qx = s.ax + s.dx * t, qz = s.az + s.dz * t;
    var ex = x - qx, ez = z - qz, d = Math.sqrt(ex * ex + ez * ez);
    return { x: qx, z: qz, d: d, t: t, nx: d > 0.0001 ? ex / d : s.nx, nz: d > 0.0001 ? ez / d : s.nz };
  }

  // Bridges are derived from the sketch roads: wherever R3 or R4 crosses the
  // river band, a deck corridor is created. No bridge is drawn as a road mesh.
  var BRIDGES = [];
  (function findBridges() {
    ROAD_LINES.forEach(function (road) {
      var run = [], flush = function () {
        if (run.length < 3) { run = []; return; }
        var a = run[0], b = run[run.length - 1];
        BRIDGES.push({ ax: a.x, az: a.z, bx: b.x, bz: b.z, name: road.name });
        run = [];
      };
      // Sample the segments: the sketch only stores the two ends of each leg,
      // so checking vertices alone would miss both river crossings.
      for (var i = 1; i < road.points.length; i++) {
        var a = road.points[i - 1], b = road.points[i];
        var dx = b.x - a.x, dz = b.z - a.z;
        var n = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / 2));
        for (var k = 0; k <= n; k++) {
          var p = { x: a.x + dx * k / n, z: a.z + dz * k / n };
          if (inRiver(p.x, p.z, 0) && !inHarbour(p.x, p.z, 0)) run.push(p);
          else flush();
        }
      }
      flush();
    });
  })();
  function bridgeAt(x, z) {
    for (var i = 0; i < BRIDGES.length; i++) {
      var b = BRIDGES[i], dx = b.bx - b.ax, dz = b.bz - b.az;
      var len2 = dx * dx + dz * dz, len = Math.sqrt(len2) || 1;
      var t = ((x - b.ax) * dx + (z - b.az) * dz) / len2;
      var cl = clamp(t, 0, 1), qx = b.ax + dx * cl, qz = b.az + dz * cl;
      var ex = x - qx, ez = z - qz, d = Math.sqrt(ex * ex + ez * ez);
      if (d > BRIDGE_HALF) continue;
      var beyond = t < 0 ? -t * len : t > 1 ? (t - 1) * len : 0;
      if (beyond > BRIDGE_RAMP) continue;
      return { fade: beyond ? 1 - smooth(beyond / BRIDGE_RAMP) : 1, bridge: b };
    }
    return null;
  }
  function onBridge(x, z) { return !!bridgeAt(x, z); }

  // ---------- one height source for terrain, props, van and decks ----------
  function baseHeight(x, z) {
    var h = (fbm(x * 0.0065 + 40, z * 0.0065 + 40, 4) * 2 - 1) * 5.4;
    h += (noise(x * 0.032 + 11, z * 0.032 + 7) * 2 - 1) * 0.65;
    var hill = Math.exp(-(((x - 225) * (x - 225)) / 16000 + ((z + 200) * (z + 200)) / 14000));
    return h + hill * 10;
  }
  function heightAt(x, z) {
    var h = baseHeight(x, z);
    var br = bridgeAt(x, z);
    var wet = inWater(x, z, 0) && !br && !onPier(x, z);
    if (wet) {
      if (inRiver(x, z, 0)) h = WATER_Y - 1.9 + Math.sin(x * 0.04) * 0.08;
      else h = WATER_Y - 2.1;
    }
    // Flatten the painted roadway inside its own width; this is the fix for
    // the shimmering that came from colouring a noisy, unflattened surface.
    if (activeCtx && !wet) {
      var hit = nearestRoad(activeCtx, x, z);
      if (hit.found && hit.d < ROAD_HALF + ROAD_SOFT) {
        var t = smooth((ROAD_HALF + ROAD_SOFT - hit.d) / ROAD_SOFT);
        h = lerp(h, Math.max(baseHeight(x, z), WATER_Y + 1.2), t);
      }
    }
    for (var i = 0; i < pads.length; i++) {
      var p = pads[i], dx = Math.abs(x - p.x) - p.hx, dz = Math.abs(z - p.z) - p.hz;
      var out = Math.max(dx, dz);
      if (out < p.f) h = lerp(h, p.y, smooth(1 - Math.max(0, out) / p.f));
    }
    if (br) h = lerp(h, DECK_Y, br.fade);
    if (onPier(x, z)) {
      if (z <= PIER.z0 && z >= PIER.z1) h = PIER_Y;
      else {
        var pt = z > PIER.z0 ? (PIER.z0 + 8 - z) / 8 : (z - (PIER.z1 - 8)) / 8;
        h = lerp(h, PIER_Y, smooth(pt));
      }
    }
    return h;
  }
  function surfaceAt(x, z) { return heightAt(x, z); }
  function sideOf(z, x) {
    x = Number(x) || 0; z = Number(z) || 0;
    if (inHarbour(x, z) || onPier(x, z)) return 'far';
    if (onBridge(x, z)) return 'bridge';
    var rz = riverCentre(x);
    return z > rz + riverHalf(x) + 4 ? 'near' : (z < rz - riverHalf(x) - 4 ? 'far' : 'bridge');
  }
  function isWalkable(x, z) { return Math.abs(x) <= HALF - 4 && Math.abs(z) <= HALF - 4 && !inWater(x, z, 0); }

  // ---------- road graph ----------
  function makePolyline(points, step) {
    var out = [], gap = step || 2.5;
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1], b = points[i], dx = b.x - a.x, dz = b.z - a.z;
      var len = Math.sqrt(dx * dx + dz * dz), n = Math.max(1, Math.ceil(len / gap));
      for (var k = 0; k < n; k++) out.push({ x: a.x + dx * k / n, z: a.z + dz * k / n });
    }
    out.push(points[points.length - 1]);
    return out;
  }
  function buildRoads(ctx) {
    ctx.roads = ROAD_LINES.map(function (r) {
      return { pts: makePolyline(r.points, 2.5), width: ROAD_HALF, tarmac: !!r.tarmac, name: r.name };
    });
    ctx.segments = []; ctx.roadGrid = {};
    ctx.roads.forEach(function (road, ri) {
      for (var i = 1; i < road.pts.length; i++) {
        var a = road.pts[i - 1], b = road.pts[i];
        var dx = b.x - a.x, dz = b.z - a.z, len = Math.sqrt(dx * dx + dz * dz);
        if (len < 0.01) continue;
        var seg = { ax: a.x, az: a.z, dx: dx, dz: dz, len: len, inv: 1 / len, nx: -dz / len, nz: dx / len, road: ri };
        var idx = ctx.segments.push(seg) - 1;
        var pad = ROAD_HALF + ROAD_SOFT + 12;
        var x0 = Math.floor((Math.min(a.x, b.x) - pad) / CELL), x1 = Math.floor((Math.max(a.x, b.x) + pad) / CELL);
        var z0 = Math.floor((Math.min(a.z, b.z) - pad) / CELL), z1 = Math.floor((Math.max(a.z, b.z) + pad) / CELL);
        for (var gx = x0; gx <= x1; gx++) for (var gz = z0; gz <= z1; gz++) {
          var key = gx + ',' + gz;
          (ctx.roadGrid[key] || (ctx.roadGrid[key] = [])).push(idx);
        }
      }
    });
  }
  var roadHit = { d: Infinity, off: 0, tarmac: false, found: false };
  function nearestRoad(ctx, x, z) {
    roadHit.d = Infinity; roadHit.off = 0; roadHit.tarmac = false; roadHit.found = false;
    var list = (ctx && ctx.roadGrid[Math.floor(x / CELL) + ',' + Math.floor(z / CELL)]) || [];
    for (var i = 0; i < list.length; i++) {
      var s = ctx.segments[list[i]], c = closestOnSegment(x, z, s);
      if (c.d * c.d < roadHit.d * roadHit.d) {
        roadHit.d = c.d;
        roadHit.off = (x - c.x) * s.nx + (z - c.z) * s.nz;
        roadHit.tarmac = !!ctx.roads[s.road].tarmac;
        roadHit.found = true;
      }
    }
    return roadHit;
  }
  function segmentsNear(ctx, x, z, radius) {
    var out = [], minX = Math.floor((x - radius) / CELL), maxX = Math.floor((x + radius) / CELL);
    var minZ = Math.floor((z - radius) / CELL), maxZ = Math.floor((z + radius) / CELL);
    for (var gx = minX; gx <= maxX; gx++) for (var gz = minZ; gz <= maxZ; gz++) {
      var list = ctx.roadGrid[gx + ',' + gz] || [];
      for (var i = 0; i < list.length; i++) if (out.indexOf(list[i]) === -1) out.push(list[i]);
    }
    return out;
  }

  // ---------- placement clearance: footprints vs roads, water ----------
  function axesFor(theta) {
    var c = Math.cos(theta), s = Math.sin(theta);
    return { ux: c, uz: -s, vx: s, vz: c };
  }
  function support(a, n, hw, hd) {
    return Math.abs(a.ux * n.x + a.uz * n.z) * hw + Math.abs(a.vx * n.x + a.vz * n.z) * hd;
  }
  function extentsOf(hw, hd, theta) {
    var a = axesFor(theta);
    return {
      hx: Math.abs(a.ux) * hw + Math.abs(a.vx) * hd,
      hz: Math.abs(a.uz) * hw + Math.abs(a.vz) * hd
    };
  }
  function footprintPush(ctx, x, z, hw, hd, theta, margin) {
    var a = axesFor(theta), best = null;
    var reach = hw + hd + ROAD_HALF + margin + 4;
    var list = segmentsNear(ctx, x, z, reach);
    for (var i = 0; i < list.length; i++) {
      var s = ctx.segments[list[i]], c = closestOnSegment(x, z, s);
      // Use the segment's signed side, not the endpoint radial vector: adjacent
      // samples share endpoints and radial normals oscillate at those seams.
      var side = (x - c.x) * s.nx + (z - c.z) * s.nz;
      var sign = side >= 0 ? 1 : -1;
      var n = { x: s.nx * sign, z: s.nz * sign };
      var r = support(a, n, hw, hd), need = ROAD_HALF + margin + r + 0.35;
      if (c.d < need) {
        var depth = need - c.d;
        if (depth > CLEAR_EPS && (!best || depth > best.depth)) best = { nx: n.x, nz: n.z, depth: depth, kind: 'road', seg: list[i] };
      }
    }
    var ex = Math.abs(a.ux) * hw + Math.abs(a.vx) * hd;
    var ez = Math.abs(a.uz) * hw + Math.abs(a.vz) * hd;
    var rc = riverCentre(x), rh = riverHalf(x);
    if (Math.abs(z - rc) < rh + ez + margin + 0.25) {
      var up = z >= rc, needZ = rc + (up ? rh + ez + margin : -rh - ez - margin) + (up ? 0.35 : -0.35);
      var depthZ = up ? needZ - z : z - needZ;
      if (depthZ > CLEAR_EPS && (!best || depthZ > best.depth)) best = { nx: 0, nz: up ? 1 : -1, depth: depthZ, kind: 'river' };
    }
    var hdx = x - HARBOUR.x, hdz = z - HARBOUR.z, hd0 = Math.sqrt(hdx * hdx + hdz * hdz) || 0.001;
    var qx = hdx / (HARBOUR.rx + ex + margin), qz = hdz / (HARBOUR.rz + ez + margin), ql = Math.sqrt(qx * qx + qz * qz);
    if (ql < 1) {
      var depthH = (1 - ql) * Math.min(HARBOUR.rx + ex + margin, HARBOUR.rz + ez + margin) + 0.35;
      if (depthH > CLEAR_EPS && (!best || depthH > best.depth)) best = { nx: hdx / hd0, nz: hdz / hd0, depth: depthH, kind: 'harbour' };
    }
    return best;
  }
  function pointPush(ctx, x, z, r, margin) {
    return footprintPush(ctx, x, z, r, r, 0, margin);
  }
  function nearestRoadAngle(ctx, x, z) {
    var hit = nearestRoad(ctx, x, z);
    if (!hit.found) return 0;
    var list = segmentsNear(ctx, x, z, 6), best = null, bd = Infinity;
    for (var i = 0; i < list.length; i++) {
      var c = closestOnSegment(x, z, ctx.segments[list[i]]);
      if (c.d < bd) { bd = c.d; best = c; }
    }
    return best ? Math.atan2(best.x - x, best.z - z) : 0;
  }
  function sizePlot(plot, rot) {
    var quarter = Math.round(rot / (Math.PI / 2));
    var wide = Math.abs(quarter % 2) === 1;
    plot.w = wide ? plot.sketchD : plot.sketchW;
    plot.d = wide ? plot.sketchW : plot.sketchD;
  }
  function resolvePlot(ctx, def, moved) {
    var c = toWorld(def.px[0] + def.px[2] / 2, def.px[1] + def.px[3] / 2);
    var sx = def.px[2] * SKETCH_SCALE, sz = def.px[3] * SKETCH_SCALE;
    var plot = { x: c.x, z: c.z, sketchW: sx, sketchD: sz, rot: 0, w: sx, d: sz };
    var ox = plot.x, oz = plot.z;
    plot.rot = nearestRoadAngle(ctx, plot.x, plot.z); sizePlot(plot, plot.rot);
    for (var iter = 0; iter < 40; iter++) {
      var push = footprintPush(ctx, plot.x, plot.z, plot.w / 2, plot.d / 2, plot.rot, 3);
      if (!push) break;
      var ex = extentsOf(plot.w / 2, plot.d / 2, plot.rot);
      plot.x = clamp(plot.x + push.nx * push.depth, -HALF + ex.hx + 2, HALF - ex.hx - 2);
      plot.z = clamp(plot.z + push.nz * push.depth, -HALF + ex.hz + 2, HALF - ex.hz - 2);
      plot.rot = nearestRoadAngle(ctx, plot.x, plot.z); sizePlot(plot, plot.rot);
    }
    if (Math.abs(plot.x - ox) + Math.abs(plot.z - oz) > 0.05) moved.n++;
    plot.moved = Math.abs(plot.x - ox) + Math.abs(plot.z - oz) > 0.05;
    return plot;
  }
  function clearPoint(ctx, x, z, r, counter) {
    var ox = x, oz = z;
    for (var iter = 0; iter < 60; iter++) {
      var push = pointPush(ctx, x, z, r, 3);
      if (!push) break;
      x = clamp(x + push.nx * push.depth, -HALF + r + 2, HALF - r - 2);
      z = clamp(z + push.nz * push.depth, -HALF + r + 2, HALF - r - 2);
    }
    if (Math.abs(x - ox) + Math.abs(z - oz) > 0.05) counter.count++;
    return { x: x, z: z };
  }
  function auditPlacements(ctx) {
    var count = 0, i, kinds = {}, tags = {};
    function note(tag, hit) {
      if (!hit) return;
      count++;
      tags[tag] = (tags[tag] || 0) + 1;
      kinds[hit.kind || 'road'] = (kinds[hit.kind || 'road'] || 0) + 1;
    }
    for (i = 0; i < ctx.plots.length; i++) {
      var p = ctx.plots[i];
      note('building', footprintPush(ctx, p.x, p.z, p.w / 2, p.d / 2, p.rot, 3));
    }
    for (i = 0; i < ctx.placedPoints.length; i++) {
      var q = ctx.placedPoints[i];
      note(q.tag || 'prop', pointPush(ctx, q.x, q.z, q.r, 3));
    }
    console.log('[depot] overlap count', count, tags, kinds);
    console.assert(count === 0, 'Depot placements must not overlap roads or water');
    return count;
  }
  // ---------- collision (boxes for buildings, oriented box for the van) ----------
  function addCollider(ctx, x, z, hw, hd, rot) { ctx.colliders.push({ type: 'box', x: x, z: z, hw: hw, hd: hd, rot: rot || 0 }); }
  function addCircle(ctx, x, z, r) { ctx.colliders.push({ type: 'circle', x: x, z: z, r: r }); }
  function contactRadius(x, z, r, shape) {
    if (!shape) return r || 0;
    var hd = shape.hd == null ? shape.hl : shape.hd;
    var e = extentsOf(shape.hw || 0, hd || 0, -(shape.heading || 0));
    return Math.max(r || 0, e.hx, e.hz);
  }
  function waterContact(x, z, r) {
    if (onBridge(x, z) || onPier(x, z)) return null;
    var best = null;
    if (inRiver(x, z, r)) {
      var c = riverCentre(x), half = riverHalf(x) + r;
      var d = half - Math.abs(z - c);
      if (d > 0) best = { nx: 0, nz: z >= c ? 1 : -1, depth: d };
    }
    if (inHarbour(x, z, r)) {
      var hdx = x - HARBOUR.x, hdz = z - HARBOUR.z;
      var qx = hdx / (HARBOUR.rx + r), qz = hdz / (HARBOUR.rz + r);
      var ql = Math.sqrt(qx * qx + qz * qz) || 0.001;
      var depth = (1 - ql) * Math.min(HARBOUR.rx + r, HARBOUR.rz + r);
      if (depth > 0 && (!best || depth > best.depth)) {
        var il = 1 / (Math.sqrt(hdx * hdx + hdz * hdz) || 1);
        best = { nx: hdx * il, nz: hdz * il, depth: depth };
      }
    }
    return best;
  }
  function obbBoxContact(vx, vz, vhw, vhd, vrot, c) {
    var a = axesFor(vrot), b = axesFor(c.rot || 0);
    var axes = [{ x: 1, z: 0 }, { x: 0, z: 1 }, { x: a.ux, z: a.uz }, { x: a.vx, z: a.vz }, { x: b.ux, z: b.uz }, { x: b.vx, z: b.vz }];
    var dx = c.x - vx, dz = c.z - vz, best = null;
    for (var i = 0; i < axes.length; i++) {
      var n = axes[i];
      var rv = Math.abs(a.ux * n.x + a.uz * n.z) * vhw + Math.abs(a.vx * n.x + a.vz * n.z) * vhd;
      var rc = Math.abs(b.ux * n.x + b.uz * n.z) * c.hw + Math.abs(b.vx * n.x + b.vz * n.z) * c.hd;
      var dot = dx * n.x + dz * n.z, depth = rv + rc - Math.abs(dot);
      if (depth <= 0) return null;
      if (!best || depth < best.depth) {
        var sign = dot > 0 ? -1 : 1;
        best = { nx: n.x * sign, nz: n.z * sign, depth: depth };
      }
    }
    return best;
  }
  function circleBoxContact(x, z, r, c) {
    var a = axesFor(c.rot || 0), dx = x - c.x, dz = z - c.z;
    var lx = dx * a.ux + dz * a.uz, lz = dx * a.vx + dz * a.vz;
    var qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd);
    var ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez, nlx, nlz, depth;
    if (d2 > 0) {
      var d = Math.sqrt(d2);
      if (d >= r) return null;
      nlx = -ex / d; nlz = -ez / d; depth = r - d;
    } else {
      var gx = c.hw - Math.abs(lx), gz = c.hd - Math.abs(lz);
      if (gx < gz) { nlx = lx > 0 ? -1 : 1; nlz = 0; depth = gx + r; }
      else { nlx = 0; nlz = lz > 0 ? -1 : 1; depth = gz + r; }
    }
    return { nx: nlx * a.ux + nlz * a.vx, nz: nlx * a.uz + nlz * a.vz, depth: depth };
  }
  function objectContact(x, z, r, shape) {
    var list = current && current.colliders || [], best = null;
    for (var i = 0; i < list.length; i++) {
      var c = list[i], contact = null;
      if (shape && c.type === 'box') contact = obbBoxContact(x, z, shape.hw, shape.hd == null ? shape.hl : shape.hd, -(shape.heading || 0), c);
      else if (c.type === 'box') contact = circleBoxContact(x, z, r, c);
      else {
        var dx = x - c.x, dz = z - c.z, dist = Math.sqrt(dx * dx + dz * dz), min = c.r + r;
        if (dist < min) contact = { nx: dist ? dx / dist : 1, nz: dist ? dz / dist : 0, depth: min - dist };
      }
      if (contact && (!best || contact.depth > best.depth)) best = contact;
    }
    return best;
  }
  var resolveOut = { x: 0, z: 0, hit: false, nx: 0, nz: 0 };
  function deepestContact(x, z, r, shape) {
    var safeR = contactRadius(x, z, r, shape) + 0.2;
    var lo = -HALF + 4 + safeR, hi = HALF - 4 - safeR;
    var best = null;
    if (x < lo) best = { nx: 1, nz: 0, depth: lo - x };
    else if (x > hi) best = { nx: -1, nz: 0, depth: x - hi };
    if (z < lo) { var c1 = { nx: 0, nz: 1, depth: lo - z }; if (!best || c1.depth > best.depth) best = c1; }
    else if (z > hi) { var c2 = { nx: 0, nz: -1, depth: z - hi }; if (!best || c2.depth > best.depth) best = c2; }
    var water = waterContact(x, z, safeR);
    if (water && (!best || water.depth > best.depth)) best = water;
    var solid = objectContact(x, z, r, shape);
    if (solid && (!best || solid.depth > best.depth)) best = solid;
    return best;
  }
  function blocked(x, z, r) { return !!deepestContact(x, z, r || 0); }
  function resolve(px, pz, nx, nz, r, shape) {
    var x = nx, z = nz, hit = false, sx = 0, sz = 0;
    for (var iter = 0; iter < 6; iter++) {
      var c = deepestContact(x, z, r, shape);
      if (!c) break;
      hit = true;
      x += c.nx * (c.depth + 0.001);
      z += c.nz * (c.depth + 0.001);
      sx += c.nx * c.depth; sz += c.nz * c.depth;
    }
    if (deepestContact(x, z, r, shape)) { x = px; z = pz; hit = true; sx = 0; sz = 0; }
    var len = Math.sqrt(sx * sx + sz * sz);
    if (len > 0.0001) { sx /= len; sz /= len; }
    else if (hit) {
      var vx = nx - px, vz = nz - pz, vl = Math.sqrt(vx * vx + vz * vz) || 1;
      sx = -vx / vl; sz = -vz / vl;
    }
    resolveOut.x = x; resolveOut.z = z; resolveOut.hit = hit; resolveOut.nx = sx; resolveOut.nz = sz;
    return resolveOut;
  }

  // ---------- geometry/material helpers ----------
  function getMat(ctx, color, opts) {
    opts = opts || {};
    var key = String(color) + '|' + (opts.roughness == null ? 0.9 : opts.roughness) + '|' + (opts.metalness || 0) + '|' +
      (opts.emissive || '') + '|' + (opts.emissiveIntensity || 0) + '|' + (opts.transparent ? 1 : 0) +
      '|' + (opts.side || 0) + '|' + (opts.flat ? 1 : 0) + '|' + (opts.vertexColors ? 1 : 0);
    if (ctx.matCache[key]) return ctx.matCache[key];
    var m = new THREE.MeshStandardMaterial({
      color: color, roughness: opts.roughness == null ? 0.9 : opts.roughness,
      metalness: opts.metalness || 0, flatShading: !!opts.flat, vertexColors: !!opts.vertexColors
    });
    if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emissiveIntensity || 0; }
    if (opts.transparent) { m.transparent = true; m.opacity = opts.opacity == null ? 0.6 : opts.opacity; m.depthWrite = opts.depthWrite !== false; }
    if (opts.side) m.side = opts.side;
    ctx.matCache[key] = m; ctx.disposables.push(m);
    return m;
  }
  function track(ctx, o) { if (o) ctx.disposables.push(o); return o; }
  function box(ctx, parent, w, h, d, x, y, z, color, opts, rot) {
    var m = new THREE.Mesh(ctx.unit.box, getMat(ctx, color, opts));
    m.scale.set(w, h, d); m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.castShadow = !(opts && opts.cast === false);
    m.receiveShadow = !(opts && opts.receive === false);
    (parent || ctx.scene).add(m);
    return m;
  }
  function cyl(ctx, parent, rt, rb, h, seg, x, y, z, color, opts, rot) {
    var m = new THREE.Mesh(ctx.unit.cyl, getMat(ctx, color, opts));
    m.scale.set(rb * 2, h, rb * 2); m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.castShadow = !(opts && opts.cast === false);
    m.receiveShadow = !(opts && opts.receive === false);
    (parent || ctx.scene).add(m);
    return m;
  }
  function instance(ctx, kind, color, opts, items) {
    if (!items.length) return null;
    var geo = kind === 'box' ? ctx.unit.box : kind === 'cone' ? ctx.unit.cone : ctx.unit.cyl;
    var mesh = new THREE.InstancedMesh(geo, getMat(ctx, color, opts), items.length);
    var dummy = ctx.dummy, tinted = false;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      dummy.position.set(it.p[0], it.p[1], it.p[2]);
      dummy.rotation.set(it.r ? it.r[0] : 0, it.r ? it.r[1] : 0, it.r ? it.r[2] : 0);
      dummy.scale.set(it.s[0], it.s[1], it.s[2]);
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      if (it.c) { dummy.color.set(it.c); mesh.setColorAt(i, dummy.color); tinted = true; }
    }
    if (tinted) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = !(opts && opts.cast === false);
    mesh.receiveShadow = !(opts && opts.receive === false);
    ctx.scene.add(mesh); ctx.disposables.push(mesh);
    return mesh;
  }
  function instanceChunks(ctx, kind, color, opts, items, range, tag) {
    var buckets = {}, out = [];
    for (var i = 0; i < items.length; i++) {
      var p = items[i].p, key = Math.floor((p[0] + HALF) / 75) + ',' + Math.floor((p[2] + HALF) / 75);
      (buckets[key] || (buckets[key] = [])).push(items[i]);
    }
    Object.keys(buckets).forEach(function (key) {
      var bits = key.split(','), mesh = instance(ctx, kind, color, opts, buckets[key]);
      if (mesh) {
        ctx.lod.push({ mesh: mesh, x: (Number(bits[0]) + 0.5) * 75 - HALF, z: (Number(bits[1]) + 0.5) * 75 - HALF, range: range, tag: tag });
        out.push(mesh);
      }
    });
    return out;
  }
  function mergeStatic(ctx, group) {
    var pos = [], nor = [], col = [], kids = group.children.slice();
    for (var i = 0; i < kids.length; i++) {
      var child = kids[i];
      if (!child.isMesh || child.userData.noMerge || !child.geometry || !child.geometry.attributes.position) continue;
      child.updateMatrix();
      var src = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
      src.applyMatrix4(child.matrix);
      var pa = src.attributes.position, na = src.attributes.normal;
      var c = child.material && child.material.vertexColors ? ctx.white : (child.material && child.material.color || ctx.white);
      for (var v = 0; v < pa.count; v++) {
        pos.push(pa.getX(v), pa.getY(v), pa.getZ(v));
        nor.push(na ? na.getX(v) : 0, na ? na.getY(v) : 1, na ? na.getZ(v) : 0);
        col.push(c.r, c.g, c.b);
      }
      src.dispose(); group.remove(child);
    }
    if (!pos.length) return null;
    var geo = track(ctx, new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    var mesh = new THREE.Mesh(geo, getMat(ctx, '#ffffff', { vertexColors: true, roughness: 0.92 }));
    mesh.castShadow = true; mesh.receiveShadow = true; group.add(mesh);
    return mesh;
  }
  function signTexture(text, accent, bg) {
    var c = document.createElement('canvas'); c.width = 384; c.height = 96;
    var x = c.getContext('2d');
    if (x) {
      x.fillStyle = bg || '#1B1D22'; x.fillRect(0, 0, 384, 96);
      x.strokeStyle = accent || '#FF5B1F'; x.lineWidth = 7; x.strokeRect(6, 6, 372, 84);
      x.fillStyle = '#F6F1E4'; x.font = '700 34px "IBM Plex Mono", monospace';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(String(text || '').slice(0, 18), 192, 50);
    }
    var t = new THREE.CanvasTexture(c);
    if (THREE.sRGBEncoding) t.encoding = THREE.sRGBEncoding;
    return t;
  }
  function makeSign(ctx, parent, text, w, h, x, y, z, rotY, accent) {
    var tex = track(ctx, signTexture(text, accent, '#242830'));
    var mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    ctx.disposables.push(mat);
    var m = new THREE.Mesh(ctx.unit.plane, mat);
    m.scale.set(w, h, 1); m.position.set(x, y, z); m.rotation.y = rotY || 0;
    m.userData.noMerge = true; (parent || ctx.scene).add(m);
    var back = new THREE.Mesh(ctx.unit.plane, getMat(ctx, '#2A2E36', { roughness: 1 }));
    back.scale.set(w + 0.2, h + 0.2, 1); back.position.set(x, y, z - 0.06); back.rotation.y = rotY || 0;
    back.userData.noMerge = true; (parent || ctx.scene).add(back);
    return m;
  }
  function localToWorld(plot, lx, lz) {
    var cos = Math.cos(plot.rot || 0), sin = Math.sin(plot.rot || 0);
    return { x: plot.x + lx * cos + lz * sin, z: plot.z - lx * sin + lz * cos };
  }

  // ---------- one terrain mesh, one water plane ----------
  function paintColor(x, z, ctx, colors) {
    var n = fbm(x * 0.055, z * 0.055, 3);
    var c = colors.grass1.clone().lerp(colors.grass2, clamp(n, 0, 1));
    if (n < 0.3) c.lerp(colors.grass3, (0.3 - n) / 0.3 * 0.65);
    var dry = fbm(x * 0.026 + 50, z * 0.026 - 20, 2);
    if (dry > 0.6) c.lerp(colors.dry, clamp((dry - 0.6) / 0.25, 0, 0.6));
    var hit = nearestRoad(ctx, x, z);
    if (hit.found && hit.d < ROAD_HALF + ROAD_SOFT) {
      var base = hit.tarmac ? colors.tarmac : colors.dirt, edge = colors.sand;
      var t = smooth((ROAD_HALF + ROAD_SOFT - hit.d) / ROAD_SOFT);
      var rc = base.clone();
      if (hit.d > ROAD_HALF - 1.2) rc.lerp(edge, smooth((hit.d - (ROAD_HALF - 1.2)) / 2.2) * 0.7);
      else if (Math.abs(Math.abs(hit.off) - 2.2) < 1.1) rc.lerp(hit.tarmac ? colors.tarmacDark : colors.track, 0.5);
      c.lerp(rc, t);
    }
    if (inApron(x, z)) c.lerp(colors.concrete, 0.88);
    if (Math.abs(z - riverCentre(x)) < riverHalf(x) + 6) c.lerp(colors.sand, 0.3);
    if (inHarbour(x, z, 8)) c.lerp(colors.sand, 0.35);
    if (onBridge(x, z)) c.lerp(colors.wood, 0.65);
    if (onPier(x, z)) c.lerp(colors.wood, 0.8);
    return c;
  }
  function buildTerrain(ctx) {
    var segs = 192;
    var geo = track(ctx, new THREE.PlaneGeometry(SIZE, SIZE, segs, segs));
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position;
    var colors = {
      grass1: new THREE.Color(ctx.dusk ? '#4A6A3D' : '#6FA85A'), grass2: new THREE.Color(ctx.dusk ? '#5E7A48' : '#84B866'),
      grass3: new THREE.Color(ctx.dusk ? '#3F5C35' : '#5E944C'), dry: new THREE.Color(ctx.dusk ? '#7A7652' : '#B8AE72'),
      dirt: new THREE.Color(ctx.dusk ? '#9A7A50' : '#CEAC71'), sand: new THREE.Color(ctx.dusk ? '#8A7858' : '#C2AE82'),
      track: new THREE.Color(ctx.dusk ? '#6E5B3E' : '#A98A56'), tarmac: new THREE.Color(ctx.dusk ? '#545B62' : '#78838A'),
      tarmacDark: new THREE.Color(ctx.dusk ? '#454B52' : '#646E75'), concrete: new THREE.Color(ctx.dusk ? '#92979A' : '#B7BCBD'),
      wood: new THREE.Color(ctx.dusk ? '#8B623E' : '#A47A4E'), woodDark: new THREE.Color(ctx.dusk ? '#6E4C30' : '#8A623E')
    };
    var arr = new Float32Array(pos.count * 3), tmp = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, heightAt(x, z));
      tmp.copy(paintColor(x, z, ctx, colors));
      arr[i * 3] = tmp.r; arr[i * 3 + 1] = tmp.g; arr[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    geo.computeVertexNormals();
    var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: THREE.VertexColors, roughness: 0.97, metalness: 0.01 }));
    mesh.receiveShadow = true; mesh.renderOrder = 0;
    ctx.scene.add(mesh); ctx.disposables.push(mesh.material);
  }
  function buildWater(ctx) {
    var depthAt = function (x, z) {
      var best = 0;
      if (!onBridge(x, z) && inRiver(x, z, 10)) best = Math.max(best, 1 - Math.abs(z - riverCentre(x)) / (riverHalf(x) + 10));
      var qx = (x - HARBOUR.x) / (HARBOUR.rx + 10), qz = (z - HARBOUR.z) / (HARBOUR.rz + 10);
      best = Math.max(best, 1 - Math.sqrt(qx * qx + qz * qz));
      return best;
    };
    var geo = track(ctx, new THREE.PlaneGeometry(SIZE + 40, SIZE + 40, 150, 150));
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, count = pos.count;
    var shore = new Float32Array(count), foam = new Float32Array(count);
    for (var i = 0; i < count; i++) {
      var x = pos.getX(i), z = pos.getZ(i), d = depthAt(x, z);
      shore[i] = smooth(d * 1.4); foam[i] = ctx.rand();
    }
    geo.setAttribute('aShore', new THREE.BufferAttribute(shore, 1));
    geo.setAttribute('aFoam', new THREE.BufferAttribute(foam, 1));
    var mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(-0.45, 0.8, 0.35).normalize() },
        uSunColor: { value: new THREE.Color(ctx.dusk ? '#FFD8A0' : '#FFF4D0') },
        uDeep: { value: new THREE.Color(ctx.dusk ? '#16445E' : '#1C7394') },
        uShallow: { value: new THREE.Color(ctx.dusk ? '#3D8A8B' : '#5FC9BE') },
        uFoam: { value: new THREE.Color('#EAF8FF') }
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: [
        'attribute float aShore; attribute float aFoam;', 'uniform float uTime;',
        'varying vec3 vWorld; varying float vShore; varying float vFoam; varying float vWave;',
        'void main(){', '  float t = mod(uTime, 900.0);', '  vec3 p = position;',
        '  float w1 = sin(p.x*0.085 + t*0.85)*0.055;', '  float w2 = sin(p.z*0.125 - t*1.05)*0.04;',
        '  float w3 = sin((p.x+p.z)*0.05 + t*0.72)*0.03;',
        '  float wave = (w1+w2+w3)*(0.35+aShore*0.65);', '  p.y += wave;',
        '  vec4 wp = modelMatrix*vec4(p,1.0);',
        '  vWorld = wp.xyz; vShore = aShore; vFoam = aFoam; vWave = wave;',
        '  gl_Position = projectionMatrix*viewMatrix*wp;', '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uFoam; uniform float uTime;',
        'varying vec3 vWorld; varying float vShore; varying float vFoam; varying float vWave;',
        'void main(){',
        '  vec3 col = mix(uShallow, uDeep, smoothstep(0.08, 0.95, vShore));',
        '  vec3 N = normalize(vec3(-cos(vWorld.x*0.085+uTime*0.85)*0.055, 1.0, -cos(vWorld.z*0.125-uTime*1.05)*0.04));',
        '  vec3 V = normalize(cameraPosition - vWorld);', '  vec3 H = normalize(uSunDir + V);',
        '  col += uSunColor * pow(max(dot(N,H),0.0), 110.0) * 1.7;',
        '  col += vec3(0.75,0.88,1.0) * pow(1.0-max(dot(N,V),0.0),3.0) * 0.14;',
        '  float edge = 1.0 - smoothstep(0.02, 0.34, vShore);',
        '  float ripple = smoothstep(0.018, 0.055, abs(sin((vWorld.x+vWorld.z)*0.28 - uTime*1.6 + vFoam*6.28)));',
        '  float foam = clamp(edge*0.55 + (1.0-vShore)*ripple*0.22 + max(vWave,0.0)*1.6, 0.0, 0.72);',
        '  col = mix(col, uFoam, foam);', '  gl_FragColor = vec4(col, 0.9);', '}'
      ].join('\n')
    });
    ctx.waterMat = mat; ctx.disposables.push(mat);
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = WATER_Y - 0.02; mesh.renderOrder = 1;
    ctx.scene.add(mesh); ctx.waterMesh = mesh;
  }
  // ---------- doors and buildings ----------
  function markerRing(ctx, x, z, color, radius) {
    var geo = track(ctx, new THREE.RingGeometry(radius, radius + 0.8, 28));
    var mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    ctx.disposables.push(mat);
    var ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, heightAt(x, z) + 0.22, z); ring.renderOrder = 4;
    ctx.scene.add(ring); return ring;
  }
  function markerBeam(ctx, x, z, color, radius) {
    var geo = track(ctx, new THREE.CylinderGeometry(radius * 0.45, radius, 42, 10, 1, true));
    var mat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false });
    ctx.disposables.push(mat);
    var beam = new THREE.Mesh(geo, mat);
    beam.position.set(x, heightAt(x, z) + 21, z); beam.visible = false; beam.renderOrder = 3;
    ctx.scene.add(beam); return beam;
  }
  function addDoor(ctx, def, plot, lx, lz, h) {
    var d = localToWorld(plot, lx, lz);
    var ring = markerRing(ctx, d.x, d.z, ctx.p.accent2, 6.5);
    var beam = markerBeam(ctx, d.x, d.z, ctx.p.accent2, 1.4);
    ctx.doors.push({
      id: def.id, name: def.name, short: def.short, glyph: def.glyph, icon: def.icon,
      x: d.x, z: d.z, height: h, radius: 9, ring: ring, beam: beam,
      objective: false, label: null, zone: false
    });
  }
  function groupAt(ctx, plot) {
    var g = new THREE.Group();
    g.position.set(plot.x, heightAt(plot.x, plot.z), plot.z);
    g.rotation.y = plot.rot || 0;
    ctx.scene.add(g); return g;
  }
  function finish(ctx, g) { return mergeStatic(ctx, g); }
  function signW(w) { return Math.min(Math.max(7, w * 0.62), 28); }
  function buildPostHQ(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d, H = 13;
    box(ctx, g, W, H, Dp, 0, H / 2, 0, '#E7DCC6');
    box(ctx, g, W + 1, 0.7, Dp + 1, 0, H + 0.35, 0, '#C9B998');
    box(ctx, g, W * 0.9, 3.4, Dp * 0.86, 0, H + 2, 0, '#D8CCB5');
    box(ctx, g, W * 0.86, 1.3, Dp * 0.82, 0, H + 4.2, 0, '#B5522C');
    box(ctx, g, W * 0.09, H * 0.6, 0.5, 0, H * 0.3, Dp / 2 + 0.25, '#5A3E2C');
    for (var i = -2; i <= 2; i++) if (i) box(ctx, g, W * 0.055, 2.6, 0.3, i * W / 7, H * 0.62, Dp / 2 + 0.2, '#8EC7E6', { emissive: '#8EC7E6', emissiveIntensity: ctx.dusk ? 0.7 : 0.12 });
    box(ctx, g, W * 0.14, 0.5, 2.8, 0, 3.8, Dp / 2 + 1.5, '#8A6240');
    makeSign(ctx, g, SIGN_TEXT.post_office, signW(W), 2.4, 0, H + 6, Dp / 2 + 0.55, 0, ctx.p.accent);
    addCollider(ctx, plot.x, plot.z, W / 2 + 1, Dp / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, 0, Dp / 2 + 3, H);
    finish(ctx, g);
  }
  function buildSortingHall(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d, H = 11;
    box(ctx, g, W, H, Dp, 0, H / 2, 0, '#D6CFBE');
    box(ctx, g, W + 1, 3.4, Dp + 1, 0, H + 1.7, 0, '#70839A', { flat: true });
    box(ctx, g, W + 1.4, 0.4, Dp + 1.4, 0, H + 3.5, 0, '#596A7D');
    for (var i = -4; i <= 4; i++) box(ctx, g, W * 0.04, 1.9, 0.3, i * W / 11, H * 0.52, Dp / 2 + 0.18, '#A8D7EC', { emissive: '#A8D7EC', emissiveIntensity: ctx.dusk ? 0.65 : 0.1 });
    for (var s = -1; s <= 1; s += 2) box(ctx, g, W * 0.11, 4.2, 0.5, s * W * 0.28, 2.1, Dp / 2 + 0.25, '#6B4C35');
    box(ctx, g, W * 0.28, 0.5, 3, 0, 3.8, Dp / 2 + 1.6, '#8A6240');
    makeSign(ctx, g, SIGN_TEXT.sorting_hall, signW(W), 2.3, 0, H + 4.7, Dp / 2 + 0.5, 0, ctx.p.accent3);
    addCollider(ctx, plot.x, plot.z, W / 2 + 1, Dp / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, -W * 0.28, Dp / 2 + 3, H);
    finish(ctx, g);
  }
  function buildWarehouse(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d, H = 10;
    box(ctx, g, W, H, Dp, 0, H / 2, 0, '#BFC5BF');
    box(ctx, g, W + 1.2, 2.6, Dp + 1.2, 0, H + 1.3, 0, '#616A73', { flat: true });
    for (var i = -3; i <= 3; i++) box(ctx, g, W * 0.05, 4.1, 0.35, i * W / 8, 2.4, Dp / 2 + 0.2, '#7A8894');
    box(ctx, g, W * 0.18, 5, 0.5, 0, 2.5, Dp / 2 + 0.25, '#55616B');
    box(ctx, g, 0.3, 5, 0.55, 0, 2.5, Dp / 2 + 0.32, '#8B949C');
    makeSign(ctx, g, SIGN_TEXT.warehouse, signW(W), 2.2, 0, H + 3.3, Dp / 2 + 0.6, 0, '#F2EFE6');
    addCollider(ctx, plot.x, plot.z, W / 2 + 1, Dp / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, 0, Dp / 2 + 3, H);
    finish(ctx, g);
  }
  function buildClockTower(ctx, def, plot) {
    var g = groupAt(ctx, plot), B = Math.min(plot.w, plot.d), H = 30;
    box(ctx, g, B, H, B, 0, H / 2, 0, '#E3D8C2');
    box(ctx, g, B + 1, 1.6, B + 1, 0, H + 0.8, 0, '#CDBB9D');
    box(ctx, g, B * 0.72, 6, B * 0.72, 0, H + 4, 0, '#E8DEC8');
    cyl(ctx, g, 0.3, B * 0.42, 6, 4, 0, H + 7.6, 0, '#7A5B3A');
    box(ctx, g, B * 0.22, 3.8, 0.4, 0, 1.9, B / 2 + 0.2, '#5A3E2C');
    for (var i = 0; i < 4; i++) {
      var a = i * Math.PI / 2, cx = Math.sin(a) * (B / 2 + 0.22), cz = Math.cos(a) * (B / 2 + 0.22);
      var face = new THREE.Mesh(track(ctx, new THREE.CircleGeometry(B * 0.16, 20)), getMat(ctx, '#F4EFE2', { emissive: '#FFF4D0', emissiveIntensity: ctx.dusk ? 0.8 : 0.2 }));
      face.position.set(cx, H - 4, cz); face.rotation.y = a; face.userData.noMerge = true; g.add(face);
      var hand = box(ctx, g, 0.2, B * 0.12, 0.1, cx, H - 3.6, cz, '#2B2B2B');
      hand.userData.noMerge = true;
      ctx.anims.push(function (t) { hand.rotation.z = -t * 0.25 + a * 0.3; });
    }
    makeSign(ctx, g, SIGN_TEXT.clock_tower, signW(B), 2.1, 0, H + 11, B / 2 + 0.3, 0, '#F2EFE6');
    addCollider(ctx, plot.x, plot.z, B / 2 + 1, B / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, 0, B / 2 + 3, H);
    finish(ctx, g);
  }
  function buildCottage(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d, H = 8;
    box(ctx, g, W, H, Dp, 0, H / 2, 0, '#F0E2CA');
    box(ctx, g, W + 1.2, 3.6, Dp + 1.2, 0, H + 1.8, 0, '#A97A50', { flat: true });
    box(ctx, g, W * 0.11, 3.8, 0.4, 0, 1.9, Dp / 2 + 0.2, '#6A4A33');
    for (var s = -1; s <= 1; s += 2) box(ctx, g, W * 0.08, 1.8, 0.3, s * W * 0.28, H * 0.58, Dp / 2 + 0.18, '#97CFE7', { emissive: '#97CFE7', emissiveIntensity: ctx.dusk ? 0.65 : 0.1 });
    box(ctx, g, W * 0.07, 5, W * 0.07, W * 0.3, H + 2.6, -Dp * 0.2, '#DCCEB7');
    box(ctx, g, W * 0.09, 0.6, W * 0.09, W * 0.3, H + 5.4, -Dp * 0.2, '#8E6340');
    makeSign(ctx, g, SIGN_TEXT.cottage, signW(W), 1.9, 0, H + 5, Dp / 2 + 0.45, 0, '#D8C38A');
    addCollider(ctx, plot.x, plot.z, W / 2 + 1, Dp / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, 0, Dp / 2 + 3, H);
    finish(ctx, g);
  }
  function buildMarket(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d, H = 6;
    box(ctx, g, W, 0.5, Dp, 0, 0.25, 0, '#C8B28C');
    var colours = ['#D9694A', '#4D8FB0', '#7AA55C', '#D1B04A', '#B07BC2'];
    for (var i = -2; i <= 2; i++) {
      var sx = i * W / 5.4;
      box(ctx, g, W * 0.17, 3.2, Dp * 0.7, sx, 1.85, 0, '#E8DCC7');
      box(ctx, g, W * 0.18, 0.45, Dp * 0.78, sx, 3.7, 0.5, colours[i + 2]);
      box(ctx, g, 0.25, 3.8, 0.25, sx - W * 0.08, 1.9, Dp * 0.35, '#6D4A2E');
      box(ctx, g, 0.25, 3.8, 0.25, sx + W * 0.08, 1.9, Dp * 0.35, '#6D4A2E');
      box(ctx, g, 1.2, 1, 1.2, sx - W * 0.035, 0.8, Dp * 0.28, '#C9884D');
      box(ctx, g, 1.1, 0.9, 1.1, sx + W * 0.035, 0.75, Dp * 0.24, '#8FB0C4');
    }
    makeSign(ctx, g, SIGN_TEXT.market, signW(W), 2.2, 0, H + 1.2, Dp * 0.42, 0, '#F2EFE6');
    addCollider(ctx, plot.x, plot.z, W / 2 + 1, Dp / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, 0, Dp / 2 + 3, H);
    finish(ctx, g);
  }
  function buildFuelStation(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d;
    box(ctx, g, W * 0.9, 0.5, Dp * 0.9, 0, 0.25, 0, '#9CA3A8');
    box(ctx, g, W * 0.78, 0.6, Dp * 0.62, 0, 6, 0, '#D8DEE2');
    for (var sx = -1; sx <= 1; sx += 2) for (var sz = -1; sz <= 1; sz += 2) box(ctx, g, 0.6, 6, 0.6, sx * W * 0.34, 3, sz * Dp * 0.26, '#7C868F');
    box(ctx, g, W * 0.26, 5, Dp * 0.34, W * 0.27, 2.5, -Dp * 0.3, '#E5DDD0');
    box(ctx, g, W * 0.1, 3.6, 0.4, W * 0.27, 1.8, -Dp * 0.1, '#6A4A33');
    for (var px = -1; px <= 1; px += 2) {
      box(ctx, g, 1.5, 3, 1.1, px * W * 0.15, 1.5, Dp * 0.22, '#D24B2A');
      box(ctx, g, 1, 0.6, 0.3, px * W * 0.15, 3.3, Dp * 0.29, '#F2EFE6');
    }
    makeSign(ctx, g, SIGN_TEXT.fuel_station, signW(W), 2.2, 0, 7.4, Dp * 0.4, 0, '#F2EFE6');
    addCollider(ctx, plot.x, plot.z, W * 0.43, Dp * 0.43, plot.rot);
    addDoor(ctx, def, plot, W * 0.27, -Dp * 0.1 + 3, 5);
    finish(ctx, g);
  }
  function buildCafe(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d, H = 8;
    box(ctx, g, W, H, Dp, 0, H / 2, 0, '#EFE0C8');
    box(ctx, g, W + 1, 3, Dp + 1, 0, H + 1.5, 0, '#6C8A63');
    box(ctx, g, W * 0.12, 4, 0.4, -W * 0.12, 2, Dp / 2 + 0.2, '#654734');
    box(ctx, g, W * 0.19, 2.5, 0.3, W * 0.2, H * 0.6, Dp / 2 + 0.18, '#97CFE7', { emissive: '#97CFE7', emissiveIntensity: ctx.dusk ? 0.65 : 0.1 });
    box(ctx, g, W * 0.32, 0.5, 3, 0, 3.8, Dp / 2 + 1.6, '#C85A3A');
    for (var i = -2; i <= 2; i++) box(ctx, g, 0.2, 2.6, 0.2, i * W * 0.12, 1.3, Dp / 2 + 3, '#6D4A2E');
    makeSign(ctx, g, SIGN_TEXT.cafe, signW(W), 2, 0, H + 4, Dp / 2 + 0.5, 0, '#F2EFE6');
    addCollider(ctx, plot.x, plot.z, W / 2 + 1, Dp / 2 + 1, plot.rot);
    addDoor(ctx, def, plot, -W * 0.12, Dp / 2 + 3, H);
    finish(ctx, g);
  }
  function buildLighthouse(ctx, def, plot) {
    var g = groupAt(ctx, plot), R = Math.min(plot.w, plot.d) * 0.1, H = 32;
    cyl(ctx, g, R * 0.75, R, H * 0.62, 12, 0, H * 0.31, 0, '#EFE7DA');
    for (var y = H * 0.1; y < H * 0.56; y += H * 0.13) box(ctx, g, R * 2.05, 1.5, R * 2.05, 0, y, 0, '#D24B2A');
    box(ctx, g, R, 3.6, 0.4, 0, 1.8, R + 0.2, '#654734');
    box(ctx, g, R * 2.6, 0.7, R * 2.6, 0, H * 0.64, 0, '#4C5660');
    var lamp = box(ctx, g, R * 1.1, R * 1.1, R * 1.1, 0, H * 0.69, 0, '#FFF3C0', { emissive: '#FFF3C0', emissiveIntensity: 1.1 });
    lamp.userData.noMerge = true;
    box(ctx, g, R * 1.5, 0.8, R * 1.5, 0, H * 0.75, 0, '#D24B2A');
    var beamGeo = track(ctx, new THREE.ConeGeometry(R * 0.8, 34, 14, 1, true));
    var beamMat = new THREE.MeshBasicMaterial({ color: '#FFF4C8', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    ctx.disposables.push(beamMat);
    var beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(0, H * 0.69, 17); beam.rotation.x = Math.PI / 2; beam.userData.noMerge = true; g.add(beam);
    makeSign(ctx, g, SIGN_TEXT.lighthouse, signW(plot.w), 2, 0, H * 0.2, R + 0.5, 0, '#F2EFE6');
    addCollider(ctx, plot.x, plot.z, R + 1, R + 1, plot.rot);
    addDoor(ctx, def, plot, 0, R + 3, H * 0.62);
    finish(ctx, g);
    var baseRot = plot.rot;
    ctx.anims.push(function (t) { g.rotation.y = baseRot + t * 0.28; beamMat.opacity = 0.12 + Math.sin(t * 1.3) * 0.04; lamp.material.emissiveIntensity = 1 + Math.sin(t * 2) * 0.25; });
  }
  function buildShipyard(ctx, def, plot) {
    var g = groupAt(ctx, plot), W = plot.w, Dp = plot.d;
    // Front (+local Z) is the east gate joining R3.
    var officeZ = Dp / 2 - 12;
    box(ctx, g, W * 0.5, 8, 22, 0, 4, officeZ, '#DCCEB8');
    box(ctx, g, W * 0.52, 2, 23, 0, 9, officeZ, '#6A7D90');
    box(ctx, g, W * 0.12, 3.6, 0.4, 0, 1.8, officeZ + 11.2, '#654734');
    box(ctx, g, 2.2, 1.8, 0.3, W * 0.16, 4.2, officeZ + 11.3, '#97CFE7', { emissive: '#97CFE7', emissiveIntensity: ctx.dusk ? 0.65 : 0.1 });
    makeSign(ctx, g, SIGN_TEXT.shipyard, Math.min(22, Dp * 0.3), 2.2, 0, 11.5, officeZ + 11.5, 0, '#F2EFE6');
    makeSign(ctx, g, 'LOADING BAY', 14, 2, 0, 5.4, officeZ - 12.5, 0, ctx.p.accent);
    // Crane and hook.
    var craneZ = -Dp * 0.22;
    box(ctx, g, 1.8, 36, 1.8, -W * 0.28, 18, craneZ, '#D2A038');
    box(ctx, g, 1.4, 36, 1.4, W * 0.28, 18, craneZ, '#D2A038');
    box(ctx, g, W * 0.9, 1.2, 1.4, 0, 36.5, craneZ, '#D2A038');
    var hook = new THREE.Group(); hook.position.set(0, 27, craneZ); hook.userData.noMerge = true; g.add(hook);
    box(ctx, hook, 3.2, 2.2, 2.4, 0, 0, 0, '#8CA86A');
    box(ctx, hook, 0.35, 9, 0.35, 0, 4.5, 0, '#4B5158', { cast: false });
    ctx.anims.push(function (t) {
      hook.position.x = Math.sin(t * 0.42) * W * 0.28;
      hook.position.y = 26 + Math.sin(t * 0.84) * 5;
      hook.rotation.z = Math.sin(t * 0.5) * 0.04;
    });
    // Instanced containers on the quay.
    var crates = [], cols = ['#C9884D', '#6FA8C7', '#8CA86A', '#D06A4A'];
    for (var c = 0; c < 12; c++) {
      var lx = (c % 2 ? 1 : -1) * W * 0.28, lz = -Dp * 0.05 - Math.floor(c / 2) * 4.5;
      var wp = localToWorld(plot, lx, lz);
      crates.push({ p: [wp.x, heightAt(wp.x, wp.z) + 1.2 + Math.floor(c / 8) * 2.4, wp.z], s: [3, 2, 3.2], r: [0, 0, 0], c: cols[c % 4] });
      addCircle(ctx, wp.x, wp.z, 1.9);
    }
    ctx.inst.crate = crates;
    var office = localToWorld(plot, 0, officeZ);
    addCollider(ctx, office.x, office.z, W * 0.25, 11, plot.rot);
    var crane = localToWorld(plot, 0, craneZ); addCircle(ctx, crane.x, crane.z, 2.4);
    var workers = [[-W * 0.25, Dp * 0.12, '#D9694A'], [0, Dp * 0.02, '#4D8FB0'], [W * 0.25, -Dp * 0.1, '#7AA55C']];
    workers.forEach(function (w, i) {
      var wp = localToWorld(plot, w[0], w[1]);
      var wg = new THREE.Group(); wg.userData.noMerge = true;
      wg.position.set(w[0], heightAt(wp.x, wp.z) - g.position.y, w[1]);
      g.add(wg);
      box(ctx, wg, 1, 1.6, 0.8, 0, 1.4, 0, w[2]);
      box(ctx, wg, 0.8, 0.6, 0.8, 0, 2.5, 0, '#F0CBA6');
      box(ctx, wg, 0.8, 0.25, 0.8, 0, 2.9, 0, '#4A3A2E');
      box(ctx, wg, 0.65, 0.55, 0.55, 0, 1.7, 0.55, '#B98A57');
      ctx.anims.push(function (t) {
        var p = Math.sin(t * 0.5 + i * 1.4);
        wg.position.x = w[0] + p * W * 0.2;
        var np = localToWorld(plot, wg.position.x, w[1]);
        wg.rotation.y = p > 0 ? Math.PI / 2 : -Math.PI / 2;
        wg.position.y = heightAt(np.x, np.z) - g.position.y + Math.abs(Math.sin(t * 3 + i)) * 0.07;
      });
    });
    addDoor(ctx, def, plot, 0, Dp / 2 + 3, 8);
    finish(ctx, g);
  }
  function buildBuildings(ctx, moved) {
    var buildingMoves = { n: 0 };
    var plots = BUILDINGS.map(function (def) { return resolvePlot(ctx, def, buildingMoves); });
    moved.buildings = buildingMoves.n;
    // All pad heights are sampled before any pad is registered, so every plot
    // uses the same road-flattened terrain as its neighbours.
    plots.forEach(function (p) { p.y = heightAt(p.x, p.z); });
    plots.forEach(function (p) {
      var a = axesFor(p.rot);
      pads.push({
        x: p.x, z: p.z,
        hx: Math.abs(a.ux) * p.w / 2 + Math.abs(a.vx) * p.d / 2,
        hz: Math.abs(a.uz) * p.w / 2 + Math.abs(a.vz) * p.d / 2,
        y: p.y, f: 6
      });
    });
    pads.push({ x: PIER.x, z: PIER.z0 + 17, hx: PIER.half + 12, hz: 17, y: PIER_Y, f: 8 });
    plots.forEach(function (plot, i) {
      var def = BUILDINGS[i];
      ctx.plots.push(plot);
      if (def.type === 'posthq') buildPostHQ(ctx, def, plot);
      else if (def.type === 'sorting') buildSortingHall(ctx, def, plot);
      else if (def.type === 'warehouse') buildWarehouse(ctx, def, plot);
      else if (def.type === 'clock') buildClockTower(ctx, def, plot);
      else if (def.type === 'cafe') buildCafe(ctx, def, plot);
      else if (def.type === 'fuel') buildFuelStation(ctx, def, plot);
      else if (def.type === 'market') buildMarket(ctx, def, plot);
      else if (def.type === 'cottage') buildCottage(ctx, def, plot);
      else if (def.type === 'lighthouse') buildLighthouse(ctx, def, plot);
      else if (def.type === 'shipyard') buildShipyard(ctx, def, plot);
    });
  }
  // ---------- nature, fences, bridges, harbour ----------
  function makeTree(ctx, x, z, s) {
    var y = heightAt(x, z), lean = (ctx.rand() - 0.5) * 0.07;
    ctx.inst.trunk.push({ p: [x, y + 1.9 * s, z], s: [0.65 * s, 3.8 * s, 0.65 * s], r: [lean, ctx.rand() * 3, 0], c: '#7A5638' });
    ctx.inst.leaf.push({ p: [x, y + 5.1 * s, z], s: [3.1 * s, 3.5 * s, 3.1 * s], r: [0, ctx.rand() * 2, 0], c: ctx.rand() > 0.5 ? '#5F944F' : '#74AA5E' });
    ctx.inst.leaf2.push({ p: [x + 0.25 * s, y + 6.8 * s, z], s: [2.3 * s, 2.7 * s, 2.3 * s], r: [0, ctx.rand() * 2, 0], c: ctx.rand() > 0.5 ? '#6FA859' : '#88BC6A' });
    addCircle(ctx, x, z, 1.0 * s);
  }
  function makeRock(ctx, x, z, s) {
    var y = heightAt(x, z);
    ctx.inst.rock.push({ p: [x, y + 0.4 * s, z], s: [1.5 * s, 0.95 * s, 1.3 * s], r: [ctx.rand() * 0.4, ctx.rand() * 3, ctx.rand() * 0.4], c: ctx.rand() > 0.5 ? '#8A8478' : '#746F66' });
    addCircle(ctx, x, z, 1.1 * s);
  }
  function scatterNature(ctx, moved) {
    var grass = [], flowers = [], bushes = [], pebbles = [], i, p;
    var open = !!ctx.open;
    for (i = 0; i < (open ? 420 : 900); i++) {
      var x = (ctx.rand() - 0.5) * (SIZE - 30), z = (ctx.rand() - 0.5) * (SIZE - 30);
      if (inWater(x, z, 2) || onBridge(x, z) || onPier(x, z) || inApron(x, z)) continue;
      p = clearPoint(ctx, x, z, 0.25, moved.props); x = p.x; z = p.z;
      if (pointPush(ctx, x, z, 0.25, 3)) continue;
      var y = heightAt(x, z), s = 0.45 + ctx.rand() * 0.8;
      ctx.placedPoints.push({ x: x, z: z, r: 0.25, tag: 'prop' });
      if (ctx.rand() < 0.6) grass.push({ p: [x, y + 0.25 * s, z], s: [0.09, 0.55 * s, 0.09], r: [ctx.rand() * 0.4, ctx.rand() * 3, ctx.rand() * 0.4], c: ctx.rand() > 0.5 ? '#6FA85A' : '#86BC66' });
      else if (ctx.rand() < 0.5) flowers.push({ p: [x, y + 0.18, z], s: [0.2, 0.2, 0.2], r: [0, ctx.rand() * 3, 0], c: ['#F2C94C', '#E86A5A', '#F5F1E6', '#D47ACB'][Math.floor(ctx.rand() * 4)] });
      else bushes.push({ p: [x, y + 0.35 * s, z], s: [0.9 * s, 0.75 * s, 0.9 * s], r: [0, ctx.rand() * 3, 0], c: ctx.rand() > 0.5 ? '#5F944F' : '#729F55' });
      if (ctx.rand() < 0.07) {
        var pp = clearPoint(ctx, x + 0.3, z + 0.2, 0.25, moved.props);
        if (!pointPush(ctx, pp.x, pp.z, 0.25, 3)) {
          var py = heightAt(pp.x, pp.z);
          pebbles.push({ p: [pp.x, py + 0.07, pp.z], s: [0.22, 0.13, 0.2], r: [ctx.rand(), ctx.rand(), ctx.rand()], c: '#8E887A' });
          ctx.placedPoints.push({ x: pp.x, z: pp.z, r: 0.25, tag: 'prop' });
        }
      }
    }
    instanceChunks(ctx, 'box', '#ffffff', { roughness: 1, cast: false, receive: false }, grass, 105, 'grass');
    instanceChunks(ctx, 'box', '#ffffff', { roughness: 0.9, cast: false }, flowers, 100, 'grass');
    instanceChunks(ctx, 'cone', '#ffffff', { roughness: 1, flat: true }, bushes, 150, 'bush');
    instanceChunks(ctx, 'box', '#ffffff', { roughness: 1, flat: true, cast: false }, pebbles, 100, 'grass');

    // Trees in loose clusters: north-west and south-east of the sketch map.
    var treeCount = open ? 110 : 230;
    for (var t = 0; t < treeCount; t++) {
      var tx, tz;
      if (t < treeCount * 0.57) { tx = -265 + ctx.rand() * 95; tz = -250 + ctx.rand() * 185; }
      else { tx = 135 + ctx.rand() * 140; tz = 115 + ctx.rand() * 145; }
      if (inWater(tx, tz, 5) || onBridge(tx, tz) || onPier(tx, tz) || inApron(tx, tz)) continue;
      var close = false;
      for (var k = 0; k < ctx.plots.length; k++) {
        var dx = tx - ctx.plots[k].x, dz = tz - ctx.plots[k].z;
        if (dx * dx + dz * dz < 26 * 26) { close = true; break; }
      }
      if (close) continue;
      var scale = 0.8 + ctx.rand() * 0.85;
      p = clearPoint(ctx, tx, tz, scale, moved.trees);
      tx = p.x; tz = p.z;
      if (inWater(tx, tz, 2) || inApron(tx, tz) || pointPush(ctx, tx, tz, scale, 3)) continue;
      makeTree(ctx, tx, tz, scale);
      ctx.placedPoints.push({ x: tx, z: tz, r: scale, tag: 'tree' });
    }
    for (var r = 0; r < (open ? 30 : 60); r++) {
      var rx = (ctx.rand() - 0.5) * (SIZE - 40), rz = (ctx.rand() - 0.5) * (SIZE - 40);
      if (inWater(rx, rz, 4) || onBridge(rx, rz) || onPier(rx, rz) || inApron(rx, rz)) continue;
      var rs = 0.7 + ctx.rand() * 1.5;
      p = clearPoint(ctx, rx, rz, rs, moved.rocks);
      rx = p.x; rz = p.z;
      if (pointPush(ctx, rx, rz, rs, 3)) continue;
      makeRock(ctx, rx, rz, rs);
      ctx.placedPoints.push({ x: rx, z: rz, r: rs, tag: 'rock' });
    }
    instanceChunks(ctx, 'box', '#ffffff', { roughness: 1 }, ctx.inst.trunk, 300, 'tree');
    instanceChunks(ctx, 'cone', '#ffffff', { roughness: 1, flat: true }, ctx.inst.leaf, 300, 'tree');
    instanceChunks(ctx, 'cone', '#ffffff', { roughness: 1, flat: true }, ctx.inst.leaf2, 300, 'tree');
    instanceChunks(ctx, 'box', '#ffffff', { roughness: 1, flat: true }, ctx.inst.rock, 230, 'rock');

    // Fence follows the west leg of R1, set outside the clearance margin.
    var fenceItems = [], lane = ctx.roads[0].pts;
    for (var f = 8; f < lane.length - 8; f += 10) {
      var a = lane[f], b = lane[Math.min(lane.length - 1, f + 1)];
      var dx = b.x - a.x, dz = b.z - a.z, len = Math.sqrt(dx * dx + dz * dz) || 1;
      var nx = -dz / len, nz = dx / len;
      if (nx > 0) { nx = -nx; nz = -nz; }
      var fx = a.x + nx * (ROAD_HALF + 7), fz = a.z + nz * (ROAD_HALF + 7);
      if (inWater(fx, fz, 2) || onPier(fx, fz) || inApron(fx, fz)) continue;
      p = clearPoint(ctx, fx, fz, 1.5, moved.fences);
      fx = p.x; fz = p.z;
      if (pointPush(ctx, fx, fz, 1.5, 3)) continue;
      var y = heightAt(fx, fz), rot = Math.atan2(dx, dz);
      fenceItems.push({ p: [fx, y + 0.6, fz], s: [0.16, 1.2, 0.16], r: [0, rot, 0], c: '#8A6542' });
      fenceItems.push({ p: [fx, y + 1.02, fz], s: [0.12, 0.12, 2.6], r: [0, rot, 0], c: '#7A5838' });
      addCollider(ctx, fx, fz, 1.5, 1.5, 0);
      ctx.placedPoints.push({ x: fx, z: fz, r: 1.5, tag: 'fence' });
    }
    instanceChunks(ctx, 'box', '#ffffff', { roughness: 1 }, fenceItems, 220, 'fence');
  }
  function buildBridge(ctx) {
    // Deck is flattened terrain. Only rails are real meshes.
    BRIDGES.forEach(function (b) {
      var dx = b.bx - b.ax, dz = b.bz - b.az, len = Math.sqrt(dx * dx + dz * dz) || 1;
      var px = -dz / len, pz = dx / len, angle = Math.atan2(dx, dz);
      for (var side = -1; side <= 1; side += 2) {
        var ox = px * side * (ROAD_HALF + 0.5), oz = pz * side * (ROAD_HALF + 0.5);
        var mx = (b.ax + b.bx) / 2 + ox, mz = (b.az + b.bz) / 2 + oz;
        box(ctx, ctx.scene, 0.3, 0.3, len + BRIDGE_RAMP * 2, mx, DECK_Y + 1.1, mz, '#6E4C30', {}, [0, angle, 0]);
        for (var q = -BRIDGE_RAMP; q <= len + BRIDGE_RAMP; q += 5) {
          var t = q / len, qx = b.ax + dx * t + ox, qz = b.az + dz * t + oz;
          box(ctx, ctx.scene, 0.28, 1.5, 0.28, qx, DECK_Y + 0.45, qz, '#6E4C30', {}, [0, angle, 0]);
          addCircle(ctx, qx, qz, 0.5);
        }
      }
    });
    var pLen = PIER.z0 - PIER.z1;
    for (var side = -1; side <= 1; side += 2) {
      var px2 = PIER.x + side * PIER.half;
      box(ctx, ctx.scene, 0.3, 0.3, pLen, px2, PIER_Y + 1.05, (PIER.z0 + PIER.z1) / 2, '#6E4C30');
      for (var k = 0; k <= 16; k++) {
        var pz2 = PIER.z1 + k * pLen / 16;
        box(ctx, ctx.scene, 0.28, 1.4, 0.28, px2, PIER_Y + 0.4, pz2, '#6E4C30');
        addCircle(ctx, px2, pz2, 0.5);
      }
    }
    box(ctx, ctx.scene, PIER.half * 2, 0.3, 0.3, PIER.x, PIER_Y + 1.05, PIER.z1, '#6E4C30');
    for (var e = -1; e <= 1; e += 2) addCircle(ctx, PIER.x + e * (PIER.half - 0.4), PIER.z1, 0.7);
  }
  function makeBoat(ctx, opts) {
    var g = new THREE.Group(), s = opts.scale || 1;
    box(ctx, g, 9 * s, 1.8 * s, 3.4 * s, 0, 0.9 * s, 0, opts.color || '#D8CDB8', { roughness: 0.85 });
    box(ctx, g, 9.4 * s, 0.6 * s, 3.7 * s, 0, 0.3 * s, 0, '#8A623E');
    box(ctx, g, 3.4 * s, 1.7 * s, 2.8 * s, -1.3 * s, 2.2 * s, 0, '#E8DCC7');
    box(ctx, g, 1 * s, 0.8 * s, 0.8 * s, 2 * s, 2 * s, 0, '#9CCAE0', { emissive: '#9CCAE0', emissiveIntensity: ctx.dusk ? 0.55 : 0.1 });
    mergeStatic(ctx, g); ctx.scene.add(g);
    var wakeGeo = track(ctx, new THREE.PlaneGeometry(1.6, 5.5, 1, 6));
    wakeGeo.rotateX(-Math.PI / 2);
    var wakeMat = new THREE.MeshBasicMaterial({ color: '#DFF6FF', transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    ctx.disposables.push(wakeMat);
    var wake = new THREE.Mesh(wakeGeo, wakeMat); wake.renderOrder = 5; ctx.scene.add(wake);
    return { group: g, wake: wake, path: opts.path, speed: opts.speed, phase: opts.phase, scale: s, sail: 0 };
  }
  function buildHarbour(ctx) {
    ctx.boats.push(makeBoat(ctx, {
      scale: 1.1, color: '#D9CFBB', speed: 0.055, phase: 0,
      path: [{ x: -240, z: 55 }, { x: -195, z: 42 }, { x: -145, z: 58 }, { x: -150, z: 105 }, { x: -205, z: 115 }, { x: -245, z: 82 }]
    }));
    ctx.boats.push(makeBoat(ctx, {
      scale: 0.8, color: '#E8DCC7', speed: 0.085, phase: 2.4,
      path: [{ x: 110, z: 58 }, { x: 155, z: 45 }, { x: 205, z: 62 }, { x: 235, z: 50 }, { x: 185, z: 88 }]
    }));
    for (var i = 0; i < 5; i++) {
      var gull = new THREE.Group();
      box(ctx, gull, 0.9, 0.08, 0.14, 0, 0, 0, '#F2EFE6', { cast: false });
      box(ctx, gull, 0.14, 0.08, 0.45, 0, 0, 0, '#F2EFE6', { cast: false });
      ctx.scene.add(gull);
      ctx.gulls.push({ g: gull, r: 7 + i * 2, s: 0.4 + i * 0.07, p: i * 1.3, cx: -195 + i * 8, cz: 70 });
    }
  }
  function buildZoneMarker(ctx) {
    var ring = markerRing(ctx, ZONE.x, ZONE.z, ctx.p.accent, ZONE.r - 1);
    var beam = markerBeam(ctx, ZONE.x, ZONE.z, ctx.p.accent, 2.2);
    ctx.zoneDoor = {
      id: 'ship_load', name: 'SHIP CARGO', short: 'LOADING BAY', glyph: 'Y', icon: 'anchor',
      x: ZONE.x, z: ZONE.z, radius: ZONE.r, ring: ring, beam: beam, objective: false,
      label: null, zone: true
    };
    ctx.doors.push(ctx.zoneDoor);
  }
  function buildGuide(ctx, spawn) {
    var group = new THREE.Group();
    var geo = track(ctx, new THREE.ConeGeometry(1.8, 3.6, 4));
    var mat = new THREE.MeshBasicMaterial({ color: ctx.p.accent2, transparent: true, opacity: 0.9, depthWrite: false });
    ctx.disposables.push(mat);
    var cone = new THREE.Mesh(geo, mat);
    cone.rotation.x = Math.PI / 2; cone.renderOrder = 5; group.add(cone);
    group.position.set(spawn.x, heightAt(spawn.x, spawn.z) + 10, spawn.z);
    group.visible = false;
    ctx.scene.add(group);
    ctx.guide = { group: group, x: spawn.x, z: spawn.z, active: false };
  }
  // ---------- scene assembly ----------
  function addLighting(ctx) {
    var hemi = new THREE.HemisphereLight(ctx.dusk ? '#92A9C4' : '#DDF1FF', ctx.dusk ? '#333027' : '#5D7048', ctx.dusk ? 0.72 : 0.92);
    var ambient = new THREE.AmbientLight(ctx.dusk ? '#5A6472' : '#EFEBDD', ctx.dusk ? 0.3 : 0.36);
    var sun = new THREE.DirectionalLight(ctx.dusk ? '#FFD8A0' : '#FFF2D0', ctx.dusk ? 1.05 : 1.2);
    sun.position.set(22, 40, 16);
    if (ctx.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.width = 1024; sun.shadow.mapSize.height = 1024;
      // A tight frustum around the van is what keeps contact shadows crisp.
      sun.shadow.camera.left = -24; sun.shadow.camera.right = 24;
      sun.shadow.camera.top = 24; sun.shadow.camera.bottom = -24;
      sun.shadow.camera.near = 1; sun.shadow.camera.far = 120;
      sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05;
      sun.shadow.camera.updateProjectionMatrix();
    }
    ctx.scene.add(hemi); ctx.scene.add(ambient); ctx.scene.add(sun); ctx.scene.add(sun.target);
    ctx.hemi = hemi; ctx.ambient = ambient; ctx.sun = sun;
  }
  function focusShadows(ctx, pos) {
    if (!ctx.sun) return;
    var x = pos && Number(pos.x) || 0, z = pos && Number(pos.z) || 0;
    var y = pos && Number(pos.y) || heightAt(x, z);
    ctx.sun.position.set(x + 22, y + 40, z + 16);
    ctx.sun.target.position.set(x, y, z);
    ctx.sun.target.updateMatrixWorld();
  }
  function sailCurrent(ctx) {
    if (!ctx || ctx.sailed) return false;
    ctx.sailed = true;
    return true;
  }
  function dispose() {
    var ctx = current;
    if (!ctx) return;
    if (ctx.sun && ctx.sun.shadow && ctx.sun.shadow.map) ctx.sun.shadow.map.dispose();
    for (var i = 0; i < ctx.disposables.length; i++) {
      var d = ctx.disposables[i];
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    while (ctx.scene.children.length) ctx.scene.remove(ctx.scene.children[0]);
    current = null; activeCtx = null; pads = [];
  }

  function makeWorld(ctx, spawn) {
    var activeId = null, objectiveId = null;
    var doors = ctx.doors;
    function setObjectiveDoor(id) {
      objectiveId = id || null;
      for (var i = 0; i < doors.length; i++) doors[i].objective = doors[i].id === objectiveId;
    }
    function setActiveDoor(id) { activeId = id || null; }
    function findNearDoor(pos) {
      if (!pos) return null;
      var best = null, bestD = Infinity, x = Number(pos.x) || 0, z = Number(pos.z) || 0;
      for (var i = 0; i < doors.length; i++) {
        var d = doors[i], dx = x - d.x, dz = z - d.z, dist = Math.sqrt(dx * dx + dz * dz);
        if (dist < (d.radius || 9) && dist < bestD) { best = d; bestD = dist; }
      }
      return best;
    }
    function setGuideTarget(x, z) {
      if (!ctx.guide) return;
      ctx.guide.active = x != null && z != null;
      if (ctx.guide.active) { ctx.guide.x = x; ctx.guide.z = z; }
      ctx.guide.group.visible = ctx.guide.active;
    }
    function update(time, dt, pos) {
      time = Number(time) || 0; dt = Math.min(0.05, Math.max(0, Number(dt) || 0));
      if (ctx.waterMat) ctx.waterMat.uniforms.uTime.value = time;
      for (var i = 0; i < ctx.anims.length; i++) ctx.anims[i](time, dt);
      var speedScale = ctx.sailed ? 4 : 1, j;
      for (i = 0; i < ctx.boats.length; i++) {
        var b = ctx.boats[i], n = b.path.length;
        var u = ((b.phase + time * b.speed * speedScale) % n + n) % n;
        var k = Math.floor(u) % n, f = u - Math.floor(u);
        var a = b.path[k], c = b.path[(k + 1) % n], dx = c.x - a.x, dz = c.z - a.z;
        var bx = a.x + dx * f, bz = a.z + dz * f, rot = -Math.atan2(dz, dx);
        b.group.position.set(bx, WATER_Y + 0.18 + Math.sin(time * 1.2 + b.phase) * 0.09, bz);
        b.group.rotation.y = rot;
        b.wake.position.set(bx, WATER_Y + 0.07, bz);
        b.wake.rotation.y = rot;
        b.wake.material.opacity = 0.24 + Math.sin(time * 2.4 + b.phase) * 0.05;
      }
      for (i = 0; i < ctx.gulls.length; i++) {
        var g = ctx.gulls[i], ang = time * g.s + g.p;
        g.g.position.set(g.cx + Math.cos(ang) * g.r, heightAt(g.cx, g.cz) + 12 + Math.sin(ang * 2) * 2, g.cz + Math.sin(ang) * g.r * 0.6);
        g.g.rotation.y = -ang;
      }
      for (i = 0; i < doors.length; i++) {
        var d = doors[i], lit = d.objective || d.id === activeId;
        if (d.ring) { d.ring.material.opacity = lit ? 0.7 : 0.32; d.ring.scale.setScalar(1 + Math.sin(time * 3 + i) * (lit ? 0.035 : 0.012)); }
        if (d.beam) { d.beam.visible = lit; d.beam.material.opacity = lit ? 0.13 : 0.07; }
      }
      if (ctx.guide && ctx.guide.active) {
        ctx.guide.group.position.set(ctx.guide.x, heightAt(ctx.guide.x, ctx.guide.z) + 10 + Math.sin(time * 3) * 0.6, ctx.guide.z);
        ctx.guide.group.rotation.y = time * 1.1;
      }
      var px = pos && Number(pos.x) || 0, pz = pos && Number(pos.z) || 0;
      for (j = 0; j < ctx.lod.length; j++) {
        var l = ctx.lod[j], lx = px - l.x, lz = pz - l.z;
        l.mesh.visible = pos ? lx * lx + lz * lz < l.range * l.range : true;
      }
    }
    function mapData() {
      var river = [];
      for (var x = -HALF; x <= HALF; x += 12) river.push({ x: x, z: riverCentre(x) });
      return {
        roads: ctx.roads.map(function (r) {
          return { name: r.name, width: ROAD_HALF * 2, points: r.pts.map(function (p) { return { x: p.x, z: p.z }; }) };
        }),
        river: { points: river, half: riverHalf(0) },
        harbour: { x: HARBOUR.x, z: HARBOUR.z, rx: HARBOUR.rx, rz: HARBOUR.rz },
        bridges: BRIDGES.map(function (b) { return { ax: b.ax, az: b.az, bx: b.bx, bz: b.bz, name: b.name }; }),
        doors: doors.map(function (d) { return { id: d.id, name: d.name, glyph: d.glyph, x: d.x, z: d.z, zone: !!d.zone, radius: d.radius }; }),
        zone: { x: ZONE.x, z: ZONE.z, radius: ZONE.r }
      };
    }
    return {
      scene: ctx.scene, spawn: spawn, dusk: ctx.dusk, doors: doors,
      surfaceAt: function (x, z) { return heightAt(x, z); },
      heightAt: function (x, z) { return heightAt(x, z); },
      sideOf: function (z, x) { return sideOf(z, x); },
      resolve: function (px, pz, nx, nz, r, shape) { return resolve(px, pz, nx, nz, r, shape); },
      blocked: function (x, z, r) { return blocked(x, z, r); },
      findNearDoor: findNearDoor, setActiveDoor: setActiveDoor, setObjectiveDoor: setObjectiveDoor,
      setGuideTarget: setGuideTarget, focusShadows: function (pos) { focusShadows(ctx, pos); },
      update: update, mapData: mapData,
      sailShip: function () { return sailCurrent(ctx); },
      dispose: function () { if (current === ctx) dispose(); }
    };
  }
  function build(opts) {
    opts = opts || {};
    var theme = opts.theme || 'midnight';
    var dusk = theme === 'midnight' || theme === 'phosphor' || theme === 'vintage';
    seedValue = (Number(opts.seed) >>> 0) || 1;
    current = null; activeCtx = null; pads = [];
    var ctx = {
      scene: new THREE.Scene(), rand: rng(seedValue), p: palette(theme), dusk: dusk,
      shadows: !!opts.shadows, open: opts.density === 'open',
      roads: [], segments: [], roadGrid: {}, plots: [], placedPoints: [], colliders: [],
      doors: [], boats: [], gulls: [], anims: [], lod: [],
      inst: { trunk: [], leaf: [], leaf2: [], rock: [], crate: [] },
      matCache: {}, disposables: [], unit: {}, sailed: false
    };
    ctx.unit.box = track(ctx, new THREE.BoxBufferGeometry(1, 1, 1));
    ctx.unit.cone = track(ctx, new THREE.ConeBufferGeometry(1, 1, 8));
    ctx.unit.cyl = track(ctx, new THREE.CylinderBufferGeometry(0.5, 0.5, 1, 12));
    ctx.unit.plane = track(ctx, new THREE.PlaneBufferGeometry(1, 1));
    ctx.dummy = new THREE.Object3D(); ctx.dummy.color = new THREE.Color(1, 1, 1);
    ctx.white = new THREE.Color('#ffffff');
    ctx.scene.background = new THREE.Color(dusk ? (theme === 'vintage' ? '#22231F' : '#0D151D') : '#A9D49A');
    ctx.scene.fog = new THREE.Fog(ctx.scene.background, 110, 430);
    current = ctx; activeCtx = ctx;
    addLighting(ctx);
    buildRoads(ctx);
    var moved = { buildings: 0, trees: { count: 0 }, rocks: { count: 0 }, props: { count: 0 }, fences: { count: 0 } };
    buildBuildings(ctx, moved);
    buildTerrain(ctx);
    buildWater(ctx);
    scatterNature(ctx, moved);
    instance(ctx, 'box', '#ffffff', { roughness: 1 }, ctx.inst.crate);
    buildBridge(ctx);
    buildHarbour(ctx);
    buildZoneMarker(ctx);
    var spawn = toWorld(520, 470); spawn.heading = 0;
    buildGuide(ctx, spawn);
    var overlaps = auditPlacements(ctx);
    console.log('[depot] placements moved', {
      buildings: moved.buildings, trees: moved.trees.count, rocks: moved.rocks.count,
      props: moved.props.count, fences: moved.fences.count
    });
    console.log('[depot] bridges', BRIDGES.length, 'overlaps', overlaps);
    return makeWorld(ctx, spawn);
  }

  D.world.palette = palette;
  D.world.sideOf = function (z, x) { return sideOf(z, x); };
  D.world.sailShip = function () { return sailCurrent(current); };
  D.world.build = build;
  D.world.dispose = dispose;
})();
