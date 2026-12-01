(function () {
  var PM = window.PM = window.PM || {};

  var SPECS = [
    { tag: 'field', rarity: 'common', title: 'Rain on the roof', place: 'Chennai', preset: 'mono-dither', border: 'classic', note: 'Waiting out the shower.' },
    { tag: 'field', rarity: 'common', title: 'Corner shop', place: 'Mylapore', preset: 'sepia', border: 'perforate', note: 'The bell above the door.' },
    { tag: 'field', rarity: 'uncommon', title: 'Night platform', place: 'Park Town', preset: 'halftone', border: 'zigzag', note: 'Last train, empty seats.' },
    { tag: 'field', rarity: 'common', title: 'Salt wind', place: 'Marina', preset: 'duotone-orange', border: 'double', note: 'A postcard never sent.' },
    { tag: 'field', rarity: 'rare', title: 'Paper moon', place: 'Besant Nagar', preset: 'engraving', border: 'neon', note: 'Folded from an old map.' },
    { tag: 'city', rarity: 'epic', title: 'Signal tower', place: 'Guindy', preset: 'pixel-mosaic', border: 'classic', note: 'Blinking all evening.' },
    { tag: 'city', rarity: 'rare', title: 'Fern on the sill', place: 'Nungambakkam', preset: 'halftone', border: 'perforate', note: 'A small green weather.' },
    { tag: 'city', rarity: 'mythic', title: 'Last receipt', place: 'Royapettah', preset: 'engraving', border: 'double', note: 'Kept for no good reason.' }
  ];

  function hash(str) {
    var h = 2166136261;
    str = String(str || 'stamp');
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    return function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  }
  function dataToBlob(data) {
    try {
      var parts = String(data).split(',');
      var bin = atob(parts[1] || '');
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: 'image/png' });
    } catch (e) { return null; }
  }
  function toBlob(canvas) {
    return new Promise(function (resolve) {
      try {
        if (canvas.toBlob) { canvas.toBlob(function (b) { resolve(b || null); }, 'image/png'); return; }
        resolve(dataToBlob(canvas.toDataURL('image/png')));
      } catch (e) { resolve(null); }
    });
  }

  function makeSource(spec, index) {
    var canvas = document.createElement('canvas');
    canvas.width = 520; canvas.height = 520;
    var ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    var p = PM.stamp.presetById(spec.preset);
    var dark = p.colors[0] || '#16181D', light = p.colors[1] || '#EDE7D6';
    var rand = rng(hash(spec.tag + ':' + index));
    var i, x, y;

    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 520, 520);
    ctx.globalAlpha = .16;
    ctx.strokeStyle = dark; ctx.lineWidth = 2;
    for (i = 0; i <= 520; i += 26) {
      ctx.beginPath(); ctx.moveTo(i + .5, 0); ctx.lineTo(i + .5, 520); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i + .5); ctx.lineTo(520, i + .5); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    var motif = index % 4;
    if (motif === 0) {
      ctx.fillStyle = dark;
      for (i = 0; i < 9; i++) {
        x = 70 + Math.floor(rand() * 11) * 34;
        y = 70 + Math.floor(rand() * 8) * 38;
        ctx.fillRect(x, y, 22, 22);
      }
      ctx.globalAlpha = .7;
      ctx.strokeStyle = dark; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(260, 240, 118, .2, Math.PI * 1.5); ctx.stroke();
    } else if (motif === 1) {
      ctx.strokeStyle = dark; ctx.lineWidth = 14;
      ctx.strokeRect(86, 80, 348, 330);
      ctx.globalAlpha = .65;
      for (i = 0; i < 24; i++) {
        x = 96 + Math.floor(rand() * 14) * 30;
        y = 92 + Math.floor(rand() * 11) * 28;
        ctx.fillStyle = i % 3 ? dark : light;
        ctx.fillRect(x, y, 18, 12);
      }
    } else if (motif === 2) {
      ctx.globalAlpha = .85;
      for (i = 0; i < 12; i++) {
        ctx.strokeStyle = dark; ctx.lineWidth = 6 + (i % 3) * 4;
        ctx.beginPath();
        ctx.moveTo(50, 100 + i * 28);
        ctx.bezierCurveTo(180, 40 + i * 30, 330, 180 + i * 22, 470, 90 + i * 26);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = dark;
      for (i = 0; i < 46; i++) {
        x = 70 + Math.floor(rand() * 13) * 30;
        y = 70 + Math.floor(rand() * 13) * 30;
        var size = 12 + Math.floor(rand() * 4) * 8;
        ctx.globalAlpha = .3 + rand() * .7;
        ctx.fillRect(x, y, size, size);
      }
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = dark;
    ctx.font = '600 24px "IBM Plex Mono", monospace';
    ctx.fillText(spec.tag.toUpperCase(), 34, 468);
    ctx.font = '600 15px "IBM Plex Mono", monospace';
    ctx.fillText('PM / ' + ('00' + (index + 1)).slice(-2), 34, 496);
    return canvas;
  }

  function buildStamp(spec, index) {
    var source = makeSource(spec, index);
    var full = document.createElement('canvas');
    var thumb = document.createElement('canvas');
    PM.stamp.render(full, source, { preset: spec.preset, width: 1080, height: 1080, pad: 58 });
    PM.stamp.render(thumb, source, { preset: spec.preset, width: 320, height: 320, pad: 18 });
    return Promise.all([toBlob(full), toBlob(thumb)]).then(function (blobs) {
      if (!blobs[0] || !blobs[1]) throw new Error('Canvas export failed');
      return {
        id: 'demo-' + spec.tag + '-' + (index + 1),
        createdAt: Date.now() - (SPECS.length - index) * 86400000,
        png: blobs[0], thumb: blobs[1], src: blobs[0],
        settings: { preset: spec.preset, border: spec.border, demo: true },
        meta: {
          title: spec.title, place: spec.place, tag: spec.tag, rarity: spec.rarity,
          note: spec.note, code: 'DM-' + ('00' + (index + 1)).slice(-2)
        },
        demo: true
      };
    });
  }

  function emit(kind, count) {
    try {
      document.dispatchEvent(new CustomEvent('pm:demo', { detail: { kind: kind, count: count } }));
    } catch (e) {
      try { document.dispatchEvent(new Event('pm:demo')); } catch (ignored) { /* no events */ }
    }
  }

  PM.demo = {
    specs: SPECS,
    load: function () {
      return PM.db.allStamps().then(function (all) {
        var existing = all.filter(function (s) { return s && s.demo; }).length;
        if (existing) {
          PM.ui.toast('Demo album is already loaded.', { type: 'warn' });
          return existing;
        }
        return Promise.all(SPECS.map(buildStamp)).then(function (stamps) {
          return Promise.all(stamps.map(function (s) { return PM.db.putStamp(s); })).then(function () {
            PM.ui.toast('Demo album loaded — 8 stamps filed.', { type: 'good' });
            emit('load', stamps.length);
            return stamps.length;
          });
        });
      }).catch(function () {
        PM.ui.toast('Demo album could not be saved.', { type: 'warn' });
        return 0;
      });
    },
    clear: function () {
      return PM.db.clearDemo().then(function (count) {
        PM.ui.toast(count ? 'Removed ' + count + ' demo stamps.' : 'No demo stamps to clear.', { type: 'good' });
        emit('clear', count);
        return count;
      }).catch(function () {
        PM.ui.toast('Could not clear demo stamps.', { type: 'warn' });
        return 0;
      });
    }
  };
})();
