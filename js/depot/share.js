(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var BUDGET = 6000;
  var MAX_PARCEL_WARNING = 20 * 1024 * 1024;
  var MAX_PARCEL_READ = 25 * 1024 * 1024;
  var SAFE_IMAGE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=\s]+$/i;
  var BUILTIN_ID = /^[a-z0-9-]{1,32}$/;

  function text(v, max) { return String(v == null ? '' : v).slice(0, max || 120); }
  function list(v) { return Array.isArray(v) ? v : []; }
  function num(v, fallback) { var n = Number(v); return isFinite(n) ? n : (fallback || 0); }
  function safeImage(v) {
    var s = String(v || '');
    if (s.length > 4 * 1024 * 1024 || !SAFE_IMAGE.test(s.replace(/\s/g, ''))) return '';
    return s;
  }
  function safeSettings(v) {
    var out = {}, src = v && typeof v === 'object' ? v : {};
    Object.keys(src).slice(0, 40).forEach(function (k) {
      var value = src[k];
      if (typeof value === 'string') out[k] = text(value, 80);
      else if (typeof value === 'number' && isFinite(value)) out[k] = value;
      else if (typeof value === 'boolean') out[k] = value;
    });
    return out;
  }
  function publicUrl() {
    var s = (PM.game && PM.game.state().settings) || {};
    return String(s.publicUrl || (location.href.split('#')[0])).replace(/#.*$/, '');
  }
  function isLocalFile() { return /^file:/i.test(publicUrl()); }

  // --- base64url -----------------------------------------------------------
  function b64urlEncode(bytes) {
    var out = '', CHUNK = 0x8000;
    for (var i = 0; i < bytes.length; i += CHUNK) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return btoa(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64urlDecode(token) {
    var s = String(token || '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function deflate(bytes) {
    if (typeof CompressionStream !== 'function') return Promise.resolve({ bytes: bytes, compressed: false });
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      return new Response(stream).arrayBuffer().then(function (buf) {
        return { bytes: new Uint8Array(buf), compressed: true };
      }).catch(function () { return { bytes: bytes, compressed: false }; });
    } catch (e) { return Promise.resolve({ bytes: bytes, compressed: false }); }
  }
  function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') return Promise.resolve(bytes);
    try {
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).arrayBuffer().then(function (buf) {
        var out = new Uint8Array(buf);
        if (out.length > 4 * 1024 * 1024) throw new Error('Parcel too large');
        return out;
      });
    } catch (e) { return Promise.reject(e); }
  }
  function encode(payload) {
    var bytes = new TextEncoder().encode(JSON.stringify(payload));
    return deflate(bytes).then(function (result) {
      return (result.compressed ? '1.' : '0.') + b64urlEncode(result.bytes);
    });
  }
  function decode(token) {
    token = String(token || '');
    if (token.length > 20000 || !/^[01]\.[A-Za-z0-9_-]+$/.test(token)) return Promise.reject(new Error('Bad parcel code.'));
    var bytes;
    try { bytes = b64urlDecode(token.slice(2)); }
    catch (e) { return Promise.reject(new Error('Bad parcel code.')); }
    return (token.charAt(0) === '1' ? inflate(bytes) : Promise.resolve(bytes)).then(function (raw) {
      var obj = JSON.parse(new TextDecoder().decode(raw));
      return sanitize(obj);
    }).catch(function (e) {
      if (e && e.message === 'Bad parcel code.') throw e;
      throw new Error('This link could not be read.');
    });
  }
  function sanitize(obj) {
    if (!obj || typeof obj !== 'object' || obj.v !== 1) throw new Error('This parcel uses an unknown format.');
    return {
      v: 1,
      from: text(obj.from, 80), to: text(obj.to, 80), note: text(obj.note, 280),
      createdAt: num(obj.createdAt, Date.now()),
      stamps: list(obj.stamps).slice(0, 60).map(function (s) {
        s = s && typeof s === 'object' ? s : {};
        return {
          title: text(s.title, 80), place: text(s.place, 80), tag: text(s.tag, 40),
          rarity: text(s.rarity, 20), note: text(s.note, 280),
          settings: safeSettings(s.settings),
          thumb: safeImage(s.thumb), png: safeImage(s.png), source: safeImage(s.source)
        };
      }),
      stickers: list(obj.stickers).slice(0, 80).map(function (ref) {
        ref = typeof ref === 'string' ? ref : '';
        if (BUILTIN_ID.test(ref)) return 'builtin:' + ref;
        return safeImage(ref);
      }).filter(Boolean),
      pages: list(obj.pages).slice(0, 120).map(function (p) {
        p = p && typeof p === 'object' ? p : {};
        return {
          title: text(p.title, 80), date: text(p.date, 40), text: text(p.text, 4000),
          mood: text(p.mood, 30), weather: text(p.weather, 30), paper: text(p.paper, 30)
        };
      }),
      papers: list(obj.papers).slice(0, 24).map(function (id) { return text(id, 30) || 'original'; }).filter(Boolean)
    };
  }

  // --- images --------------------------------------------------------------
  function blobToDataUri(blob) {
    if (!blob || typeof blob.size !== 'number') return Promise.resolve('');
    return new Promise(function (resolve) {
      try {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { resolve(''); };
        reader.readAsDataURL(blob);
      } catch (e) { resolve(''); }
    });
  }
  function blobToImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob), img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Image could not be decoded.')); };
      img.src = url;
    });
  }
  function canvasToDataUri(canvas, type, quality) {
    try {
      if (canvas.toBlob) {
        return new Promise(function (resolve) {
          canvas.toBlob(function (blob) { blob ? blobToDataUri(blob) : resolve(''); }, type, quality);
        });
      }
      return Promise.resolve(canvas.toDataURL(type, quality));
    } catch (e) { return Promise.resolve(''); }
  }
  function makeThumb(blob, size, quality) {
    var source = blob && (blob.size ? blob : null);
    if (!source) return Promise.resolve('');
    return blobToImage(source).then(function (img) {
      var c = document.createElement('canvas');
      c.width = size; c.height = size;
      var ctx = c.getContext('2d');
      if (!ctx) return '';
      ctx.clearRect(0, 0, size, size); // keep transparency for sticker-style stamps
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      var w = img.naturalWidth || img.width || size, ht = img.naturalHeight || img.height || size;
      ctx.drawImage(img, 0, 0, w, ht, 0, 0, size, size);
      return canvasToDataUri(c, 'image/webp', quality).then(function (uri) {
        return uri || canvasToDataUri(c, 'image/png');
      });
    }).catch(function () { return ''; });
  }
  function dataUriToBlob(uri) {
    var safe = safeImage(uri);
    if (!safe) return Promise.resolve(null);
    var comma = safe.indexOf(','), meta = safe.slice(0, comma);
    var mime = /data:image\/([a-z]+)/i.exec(meta);
    try {
      if (typeof fetch === 'function') return fetch(safe).then(function (r) { return r.blob(); }).catch(function () { return rawBlob(); });
    } catch (e) { /* fall through */ }
    return Promise.resolve(rawBlob());
    function rawBlob() {
      try {
        var bin = atob(safe.slice(comma + 1).replace(/\s/g, '')), bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new Blob([bytes], { type: mime ? 'image/' + mime[1] : 'image/png' });
      } catch (e) { return null; }
    }
  }
  function dataUrlToWebp(uri, size) {
    return dataUriToBlob(uri).then(function (blob) { return makeThumb(blob, size || 128, 0.6); });
  }
  // Uploaded SVG stickers are rasterised so every received image stays webp/png/jpeg.
  function blobToSafeDataUri(blob, max) {
    if (!blob) return Promise.resolve('');
    if (!/svg/i.test(String(blob.type || ''))) return blobToDataUri(blob).then(function (uri) { return safeImage(uri) ? uri : ''; });
    return blobToImage(blob).then(function (img) {
      var w = img.naturalWidth || img.width || 0, ht = img.naturalHeight || img.height || 0;
      if (!w || !ht) return '';
      var ratio = Math.min(1, (max || 1200) / Math.max(w, ht));
      var c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * ratio));
      c.height = Math.max(1, Math.round(ht * ratio));
      var ctx = c.getContext('2d');
      if (!ctx) return '';
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, w, ht, 0, 0, c.width, c.height);
      return canvasToDataUri(c, 'image/png');
    }).catch(function () { return ''; });
  }

  // --- sticker refs --------------------------------------------------------
  function builtinIds() {
    return (PM.stickers && PM.stickers.builtins || []).map(function (b) { return b.id; });
  }
  function stickerBlob(ref) {
    ref = String(ref || '');
    if (ref.indexOf('upload:') === 0) {
      return PM.db.getSticker(ref.slice(7)).then(function (rec) { return rec && rec.blob || null; }).catch(function () { return null; });
    }
    if (ref.indexOf('asset:') === 0 || /^data:/i.test(ref)) return Promise.resolve(null);
    return Promise.resolve(null);
  }
  function stickerPayload(ref, full) {
    ref = String(ref || '');
    if (ref.indexOf('builtin:') === 0) {
      var id = ref.slice(8);
      return Promise.resolve(builtinIds().indexOf(id) !== -1 ? id : '');
    }
    if (/^data:/i.test(ref)) {
      return Promise.resolve(full ? safeImage(ref) : dataUrlToWebp(safeImage(ref), 48));
    }
    if (ref.indexOf('asset:') === 0) {
      var path = ref.slice(6);
      if (typeof fetch !== 'function' || /^https?:/i.test(path)) return Promise.resolve('');
      return fetch(path).then(function (r) { return r.blob(); }).then(function (blob) {
        return full ? blobToSafeDataUri(blob, 1200) : makeThumb(blob, 48, 0.55);
      }).catch(function () { return ''; });
    }
    return stickerBlob(ref).then(function (blob) {
      if (!blob) return '';
      return full ? blobToSafeDataUri(blob, 1200) : makeThumb(blob, 48, 0.55);
    });
  }

  // --- payload building ----------------------------------------------------
  function basePayload(manifest, opts) {
    opts = opts || {};
    var s = (PM.game && PM.game.state().settings) || {};
    return {
      v: 1,
      from: text(opts.from != null ? opts.from : (manifest && manifest.from) || s.senderName || '', 80),
      to: text(opts.to, 80), note: text(opts.note, 280),
      createdAt: Date.now(),
      stamps: [], stickers: [], pages: [], papers: []
    };
  }
  function stampMeta(stamp) {
    var m = (stamp && stamp.meta && typeof stamp.meta === 'object') ? stamp.meta : {};
    return {
      title: text(m.title || 'Untitled stamp', 80), place: text(m.place, 80),
      tag: text(m.tag || 'field', 40), rarity: text(m.rarity || 'common', 20),
      note: text(m.note, 280), settings: safeSettings(stamp.settings)
    };
  }
  function buildFull(manifest, opts) {
    var payload = basePayload(manifest, opts);
    var stamps = (manifest && manifest.stamps) || [], books = (manifest && manifest.books) || [];
    var stickers = (manifest && manifest.stickers) || [], papers = (manifest && manifest.papers) || [];
    var stampJobs = stamps.map(function (stamp) {
      var entry = stampMeta(stamp);
      return Promise.all([
        blobToDataUri(stamp.png || stamp.src || stamp.thumb),
        blobToDataUri(stamp.src || stamp.png)
      ]).then(function (uris) {
        entry.png = uris[0]; entry.source = uris[1];
        return entry;
      });
    });
    var stickerJobs = stickers.map(function (ref) { return stickerPayload(ref, true); });
    books.forEach(function (item) {
      var book = item.book || {}, pages = book.pages || [];
      (item.pageIds || []).forEach(function (id) {
        for (var i = 0; i < pages.length; i++) {
          if (pages[i].id !== id) continue;
          var p = pages[i];
          payload.pages.push({
            title: text(p.title, 80), date: text(p.date, 40), text: text(p.text, 4000),
            mood: text(p.mood, 30), weather: text(p.weather, 30), paper: text(p.bg || 'original', 30)
          });
          break;
        }
      });
    });
    payload.papers = papers.map(function (id) { return text(id, 30) || 'original'; }).filter(Boolean);
    return Promise.all([Promise.all(stampJobs), Promise.all(stickerJobs)]).then(function (all) {
      payload.stamps = all[0];
      payload.stickers = all[1].filter(Boolean);
      return payload;
    });
  }
  // Kept separate so the token is not double-escaped: base64url is hash-safe.
  function linkForToken(token) { return publicUrl() + '#/receive?p=' + token; }
  function fits(url) { return url.length <= BUDGET; }

  function buildLight(manifest, opts) {
    var full = null;
    return buildFull(manifest, opts).then(function (built) {
      full = built;
      var light = sanitize(built);
      // Full-quality fields never travel in a link.
      light.stamps.forEach(function (s) { delete s.png; delete s.source; s.thumb = ''; });
      var stickers = (manifest && manifest.stickers) || [];
      var stickerRefs = full.stickers.slice();
      var levels = [[128, 0.6], [112, 0.5], [96, 0.42], [80, 0.32], [64, 0.25], [48, 0.2], [0, 0]];
      var index = 0;
      function attempt() {
        if (index >= levels.length) return dropItems();
        var level = levels[index++], size = level[0], quality = level[1];
        var jobs = (manifest && manifest.stamps || []).map(function (stamp, i) {
          if (!size) { light.stamps[i].thumb = ''; return Promise.resolve(); }
          return makeThumb(stamp.png || stamp.src || stamp.thumb, size, quality).then(function (uri) {
            light.stamps[i].thumb = uri;
          });
        });
        Promise.all(jobs).then(function () {
          return encode(light);
        }).then(function (token) {
          if (fits(linkForToken(token))) return finish(light, token);
          return attempt();
        }).catch(function () { return attempt(); });
      }
      function dropItems() {
        var tooBig = [];
        while (light.stamps.length && !fitsSync(light)) {
          var removed = light.stamps.pop(); tooBig.push(removed.title || 'Stamp');
        }
        while (light.pages.length && !fitsSync(light)) {
          var pg = light.pages.pop(); tooBig.push(pg.title || 'Journal page');
        }
        while (light.stickers.length && !fitsSync(light)) {
          light.stickers.pop(); tooBig.push('Sticker');
        }
        while (light.papers.length && !fitsSync(light)) {
          var paper = light.papers.pop(); tooBig.push('Paper: ' + paper);
        }
        light.note = text(light.note, 120);
        // A promise chain: the last encoding is the one used for the link.
        return encode(light).then(function (token) {
          return finish(light, token, tooBig);
        });
      }
      // Synchronous fitting is only needed while trimming; it is approximate
      // because compression happens asynchronously, so a second pass follows.
      function fitsSync(payload) {
        return JSON.stringify(payload).length * 0.42 + publicUrl().length + 14 <= BUDGET;
      }
      function finish(payload, token, tooBig, tinyTried) {
        var link = linkForToken(token);
        if (!fits(link) && !tinyTried) {
          var tiny = sanitize(payload);
          tiny.stamps = []; tiny.pages = []; tiny.stickers = []; tiny.papers = [];
          tiny.note = text(tiny.note, 60);
          return encode(tiny).then(function (small) {
            return finish(tiny, small, (tooBig || []).concat(['Everything else']), true);
          });
        }
        return {
          payload: payload, token: token, link: link, characters: link.length,
          budget: BUDGET, tooBig: tooBig || [], full: full, stickers: stickerRefs
        };
      }
      return attempt();
    });
  }

  function downloadParcel(payload, from) {
    var json = JSON.stringify(payload, null, 2);
    var bytes = new Blob([json], { type: 'application/json' });
    var name = 'postmark-' + String(from || 'parcel').toLowerCase().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 30) + '.postmark.json';
    try {
      var url = URL.createObjectURL(bytes), a = h('a', { href: url, download: name });
      document.body.appendChild(a); a.click(); a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (e) { throw e; }
    return { name: name, bytes: bytes.size, warning: bytes.size > MAX_PARCEL_WARNING };
  }
  function pickFile() {
    return new Promise(function (resolve) {
      var input = h('input', { type: 'file', accept: '.postmark.json,.json,application/json', style: { display: 'none' } });
      function done(file) { if (input.parentNode) input.parentNode.removeChild(input); resolve(file || null); }
      input.addEventListener('change', function () { done(input.files && input.files[0]); });
      input.addEventListener('cancel', function () { done(null); });
      document.body.appendChild(input);
      input.click();
    });
  }
  function readFile(file) {
    if (!file) return Promise.reject(new Error('No parcel selected.'));
    if (typeof file.size === 'number' && file.size > MAX_PARCEL_READ) {
      return Promise.reject(new Error('That parcel is too large to read on this device.'));
    }
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var obj = JSON.parse(String(reader.result || ''));
          var parsed = sanitize(obj);
          if (!parsed.stamps.length && !parsed.pages.length && !parsed.stickers.length && !parsed.papers.length) {
            reject(new Error('That parcel has nothing to unload.'));
          } else resolve(parsed);
        } catch (e) { reject(new Error('That file is not a POSTMARK parcel.')); }
      };
      reader.onerror = function () { reject(new Error('That file could not be read.')); };
      reader.readAsText(file);
    });
  }
  function tokenFromLink(value) {
    var raw = String(value || '').trim();
    if (/^[01]\.[A-Za-z0-9_-]+$/.test(raw)) return raw;
    var match = /(?:[?#&]|\?)p=([^&]+)/.exec(raw) || /#\/receive\?p=([^&]+)/.exec(raw);
    return match ? match[1] : '';
  }
  function payloadFromLink(value) {
    var token = tokenFromLink(value);
    if (!token) return Promise.reject(new Error('No parcel in this link.'));
    return decode(token);
  }
  function payloadFromHash() {
    return payloadFromLink(window.location.hash || '');
  }

  // Only validated, text-only nodes are used for received content.
  function safeImageNode(src, cls, alt) {
    var safe = safeImage(src);
    if (!safe) return h('span', { class: (cls || '') + ' pm-image-missing', text: 'No preview' });
    return h('img', { class: cls || '', src: safe, alt: alt || '', loading: 'lazy' });
  }
  function stickerNode(value, cls) {
    var safe = String(value || '');
    if (BUILTIN_ID.test(safe)) {
      return PM.stickers && PM.stickers.node ? PM.stickers.node('builtin:' + safe, cls) : h('span', { text: safe });
    }
    return safeImageNode(safe, cls, 'Received sticker');
  }

  PM.share = {
    BUDGET: BUDGET,
    publicUrl: publicUrl, isLocalFile: isLocalFile,
    encode: encode, decode: decode, sanitize: sanitize,
    buildFull: buildFull, buildLight: buildLight,
    linkForToken: linkForToken, fits: fits,
    makeThumb: makeThumb, blobToDataUri: blobToDataUri, dataUriToBlob: dataUriToBlob,
    downloadParcel: downloadParcel, pickFile: pickFile, readFile: readFile,
    tokenFromLink: tokenFromLink, payloadFromLink: payloadFromLink,
    payloadFromHash: payloadFromHash, safeImage: safeImage,
    safeImageNode: safeImageNode, stickerNode: stickerNode
  };
})();
