(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var SET_SIZE = 5;
  var SET_KEY = 'pm_set_awards_v1';
  var RARITIES = ['common', 'uncommon', 'rare', 'epic', 'mythic'];
  var RARITY_RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, mythic: 4 };
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var rootEl = null, mounted = false, mountSeq = 0, stamps = [], urls = {};
  var filters = { view: 'all', tag: 'all', rarity: 'all', sort: 'newest' };
  var detail = null;

  function hash(str) {
    var n = 2166136261;
    str = String(str || 'stamp');
    for (var i = 0; i < str.length; i++) { n ^= str.charCodeAt(i); n = Math.imul(n, 16777619); }
    return n >>> 0;
  }
  function tilt(id) { return (((hash(id) % 121) / 10) - 6).toFixed(1) + 'deg'; }
  function drift(id) { return (((hash('drift:' + id) % 13) - 6)).toFixed(0) + 'px'; }
  function meta(s) { return (s && s.meta && typeof s.meta === 'object') ? s.meta : {}; }
  function tagOf(s) { return String(meta(s).tag || 'field').toLowerCase(); }
  function rarityOf(s) { return String(meta(s).rarity || 'common').toLowerCase(); }
  function rarityRank(s) { return RARITY_RANK[rarityOf(s)] || 0; }
  function titleOf(s) { return String(meta(s).title || 'Untitled stamp'); }
  function codeOf(s) { return String(meta(s).code || 'PM-0000'); }
  function dateOf(s) { return Number(s.createdAt) || Date.now(); }
  function fmtDate(ts) {
    var d = new Date(ts || Date.now());
    return ('0' + d.getDate()).slice(-2) + ' ' + MONTHS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(-2);
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function urlFor(s) {
    if (!s) return '';
    if (urls[s.id]) return urls[s.id];
    var blob = s.thumb || s.png || s.src;
    if (blob && typeof Blob !== 'undefined' && blob instanceof Blob) {
      try { urls[s.id] = URL.createObjectURL(blob); return urls[s.id]; } catch (e) { /* no blob URL */ }
    }
    return '';
  }
  function revokeUrls() {
    Object.keys(urls).forEach(function (id) {
      try { URL.revokeObjectURL(urls[id]); } catch (e) { /* already gone */ }
    });
    urls = {};
  }
  function generatedArt(s) {
    var fake = { dataset: { art: tagOf(s) }, getAttribute: function () { return ''; } };
    try {
      var canvas = window.fallback(fake);
      if (canvas) return canvas;
    } catch (e) { /* art is optional */ }
    return h('span', { class: 'album-art-fallback mono', text: 'PM' });
  }
  function imageNode(s, alt, cls) {
    var src = urlFor(s);
    if (src) {
      var img = h('img', { class: cls, src: src, alt: alt, loading: 'lazy' });
      img.onerror = function () {
        var art = generatedArt(s);
        if (art && this.parentNode) this.parentNode.replaceChild(art, this);
      };
      return img;
    }
    return generatedArt(s);
  }
  function artSlot(art, alt) {
    var img = h('img', { src: 'assets/illustrations/' + art + '.svg', 'data-art': art, alt: alt });
    img.onerror = function () {
      var made = window.fallback(this);
      if (made && this.parentNode) this.parentNode.replaceChild(made, this);
    };
    return img;
  }

  function awardedSets() {
    try {
      var list = JSON.parse(localStorage.getItem(SET_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) { return []; }
  }
  function markSetAwarded(tag) {
    var list = awardedSets();
    if (list.indexOf(tag) === -1) list.push(tag);
    try { localStorage.setItem(SET_KEY, JSON.stringify(list)); } catch (e) { /* session only */ }
  }
  function badgeDef(id) {
    var all = PM.config.badges || [];
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return { id: id, name: 'Badge', hint: 'A new mark for your passport.', icon: PM.config.icons.badge };
  }
  function awardSet(tag) {
    var def = badgeDef('set_complete');
    var had = PM.game.state().badges.indexOf(def.id) !== -1;
    PM._quietBadges = PM._quietBadges || {};
    if (!had) PM._quietBadges[def.id] = true;
    var result = null;
    try { result = PM.game.award('setComplete'); }
    finally {
      if (had || !result || !result.newBadges || !result.newBadges.length) delete PM._quietBadges[def.id];
      else window.setTimeout(function () { delete PM._quietBadges[def.id]; }, 0);
    }
    PM.ui.celebrate('badge', { badge: def, tag: tag });
  }

  function blobToImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('image decode failed')); };
      img.src = url;
    });
  }
  function prepareEdit(stamp) {
    if (!stamp) return Promise.resolve(null);
    var id = stamp.id;
    PM._editPreparing = id;
    var blob = stamp.png || stamp.src || stamp.thumb;
    if (!blob || typeof blob.size !== 'number') { PM._editPreparing = null; return Promise.resolve(null); }
    return blobToImage(blob).then(function (img) {
      var c = document.createElement('canvas');
      var w = img.naturalWidth || img.width || 1080;
      var ht = img.naturalHeight || img.height || 1080;
      c.width = w; c.height = ht;
      var ctx = c.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, w, ht);
      var saved = stamp.settings || {};
      var settings = PM.stamp.settingsFor(saved.preset || 'mono-dither');
      Object.keys(saved).forEach(function (k) { settings[k] = saved[k]; });
      PM.handoff = { canvas: c, settings: settings, ts: Date.now() };
      PM._editPreparing = null;
      return c;
    }).catch(function () {
      PM._editPreparing = null;
      PM.ui.toast('Could not open that stamp in Studio.', { type: 'warn' });
      return null;
    });
  }
  function onHash() {
    var parsed = PM.router.parseHash();
    if (parsed.name !== 'studio' || !parsed.params.edit) return;
    if (PM._editPreparing === parsed.params.edit) return;
    if (PM.handoff && PM.handoff.canvas) return;
    PM.db.getStamp(parsed.params.edit).then(function (s) { return prepareEdit(s); });
  }

  function showSkeleton() {
    var host = rootEl && rootEl.querySelector('#album-content');
    if (!host) return;
    host.innerHTML = '';
    for (var i = 0; i < 6; i++) {
      host.appendChild(h('div', { class: 'skeleton-card' },
        h('span', { class: 'skeleton' }), h('span', { class: 'skeleton', style: { width: '62%' } })));
    }
  }
  function loadStamps() {
    var token = ++mountSeq;
    showSkeleton();
    return PM.db.allStamps().then(function (list) {
      if (!mounted || token !== mountSeq) return;
      stamps = (list || []).filter(Boolean);
      renderControls();
      renderContent();
    }).catch(function () {
      if (!mounted || token !== mountSeq) return;
      stamps = [];
      renderControls();
      renderContent();
      PM.ui.toast('Could not read the album.', { type: 'warn' });
    });
  }

  function chip(label, active, onclick) {
    return h('button', {
      type: 'button',
      class: 'chip filter-chip' + (active ? ' chip-solid' : ''),
      'aria-pressed': String(active),
      onclick: onclick
    }, label);
  }
  function segment(label, view) {
    var active = filters.view === view;
    return h('button', {
      type: 'button', class: 'seg-btn' + (active ? ' is-active' : ''),
      'aria-pressed': String(active),
      onclick: function () { filters.view = view; renderControls(); renderContent(); }
    }, label);
  }
  function chipRow(label, values, key) {
    var row = h('div', { class: 'control-row' }, h('span', { class: 'eyebrow', text: label }));
    var wrap = h('div', { class: 'chip-row', role: 'group', 'aria-label': label + ' filter' });
    wrap.appendChild(chip('ALL', filters[key] === 'all', function () { filters[key] = 'all'; renderControls(); renderContent(); }));
    values.forEach(function (value) {
      wrap.appendChild(chip(value, filters[key] === value, function () { filters[key] = value; renderControls(); renderContent(); }));
    });
    row.appendChild(wrap);
    return row;
  }

  function renderControls() {
    if (!rootEl) return;
    var host = rootEl.querySelector('#album-controls');
    if (!host) return;
    host.innerHTML = '';
    var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Album view' },
      segment('ALL STAMPS', 'all'), segment('SETS', 'sets'));
    host.appendChild(h('div', { class: 'seg-row' }, seg,
      h('span', { class: 'hand album-control-note', text: '↳ loose on the desk, grouped into sets' })));

    if (filters.view === 'all') {
      var tags = [];
      var rarities = [];
      stamps.forEach(function (s) {
        var t = tagOf(s);
        if (tags.indexOf(t) === -1) tags.push(t);
        var r = rarityOf(s);
        if (rarities.indexOf(r) === -1) rarities.push(r);
      });
      host.appendChild(chipRow('TAG', tags.sort(), 'tag'));
      host.appendChild(chipRow('RARITY', rarities.sort(function (a, b) {
        return (RARITY_RANK[b] || 0) - (RARITY_RANK[a] || 0);
      }), 'rarity'));

      var sortRow = h('div', { class: 'control-row' }, h('span', { class: 'eyebrow', text: 'SORT' }));
      var sortWrap = h('div', { class: 'chip-row', role: 'group', 'aria-label': 'Sort stamps' });
      [['newest', 'NEWEST'], ['rarity', 'RARITY']].forEach(function (pair) {
        var active = filters.sort === pair[0];
        sortWrap.appendChild(chip(pair[1], active, function () { filters.sort = pair[0]; renderControls(); renderContent(); }));
      });
      sortRow.appendChild(sortWrap);
      host.appendChild(sortRow);
    }
  }

  function stampCard(s) {
    var btn = h('button', {
      type: 'button', class: 'album-stamp', 'data-sound': 'page',
      style: { '--tilt': tilt(s.id), '--drift': drift(s.id) },
      'aria-label': 'Open ' + titleOf(s)
    });
    btn.appendChild(h('span', { class: 'stamp-frame album-stamp-frame' }, imageNode(s, titleOf(s), 'album-stamp-img')));
    btn.appendChild(h('span', { class: 'album-stamp-meta' },
      h('strong', { text: titleOf(s) }),
      h('span', { class: 'mono', text: rarityOf(s) + ' / ' + tagOf(s) })
    ));
    btn.appendChild(h('span', { class: 'album-stamp-code mono', text: codeOf(s) }));
    btn.addEventListener('click', function () { openDetail(s, btn); });
    return btn;
  }

  function renderCollection(host) {
    var list = stamps.filter(function (s) {
      return (filters.tag === 'all' || tagOf(s) === filters.tag) &&
        (filters.rarity === 'all' || rarityOf(s) === filters.rarity);
    });
    list.sort(function (a, b) {
      if (filters.sort === 'rarity') {
        var d = rarityRank(b) - rarityRank(a);
        if (d) return d;
      }
      return dateOf(b) - dateOf(a);
    });
    if (!list.length) {
      host.appendChild(h('div', { class: 'album-filter-empty panel' },
        h('p', { class: 'hand', text: '↳ nothing filed under those chips' }),
        h('p', { text: 'Try another tag or rarity.' })
      ));
      return;
    }
    var desk = h('div', { class: 'desk', 'aria-label': 'Stamp collection' });
    list.forEach(function (s) { desk.appendChild(stampCard(s)); });
    host.appendChild(desk);
  }

  function setGroup(tag) {
    return stamps.filter(function (s) { return tagOf(s) === tag; })
      .sort(function (a, b) { return dateOf(b) - dateOf(a); });
  }

  function setCard(tag, members) {
    var count = Math.min(members.length, SET_SIZE);
    var complete = members.length >= SET_SIZE;
    var card = h('article', { class: 'set-card panel' + (complete ? ' is-complete' : '') });
    card.appendChild(h('div', { class: 'set-head' },
      h('div', {},
        h('span', { class: 'bracket-label', text: '<SET_' + tag.toUpperCase() + '>_' }),
        h('h2', { text: tag.toUpperCase() + ' SET' })
      ),
      h('span', { class: 'set-count mono', text: count + '/' + SET_SIZE })
    ));
    var bar = h('span', {
      class: 'progress set-progress', role: 'progressbar',
      'aria-label': tag + ' set progress', 'aria-valuemin': '0',
      'aria-valuemax': String(SET_SIZE), 'aria-valuenow': String(count)
    }, h('span', { class: 'progress-fill', style: { width: (count / SET_SIZE * 100) + '%' } }));
    card.appendChild(bar);

    var slots = h('div', { class: 'set-slots' });
    for (var i = 0; i < SET_SIZE; i++) {
      if (members[i]) {
        (function (stamp) {
          var slot = h('button', {
            type: 'button', class: 'set-slot is-filled', 'data-sound': 'page',
            'aria-label': 'Open ' + titleOf(stamp)
          }, imageNode(stamp, titleOf(stamp), 'set-slot-img'));
          slot.addEventListener('click', function () { openDetail(stamp, slot); });
          slots.appendChild(slot);
        })(members[i]);
      } else {
        slots.appendChild(h('span', { class: 'set-slot is-empty' },
          h('span', { class: 'mono', text: '0' + (i + 1) }),
          h('span', { class: 'set-slot-plus', 'aria-hidden': 'true', text: '+' })
        ));
      }
    }
    card.appendChild(slots);

    if (complete) {
      var sheet = h('div', { class: 'set-sheet-wrap' });
      var tiled = h('div', { class: 'set-sheet-grid' });
      members.slice(0, SET_SIZE).forEach(function (s) {
        tiled.appendChild(h('span', { class: 'set-sheet-tile' }, imageNode(s, titleOf(s), 'set-sheet-img')));
      });
      sheet.appendChild(h('div', { class: 'set-sheet' },
        tiled, h('span', { class: 'cancel-mark', text: 'COMPLETE' })));
      var toggle = h('button', {
        type: 'button', class: 'btn btn-ghost set-sheet-toggle',
        onclick: function () {
          var hidden = sheet.hasAttribute('hidden');
          if (hidden) sheet.removeAttribute('hidden'); else sheet.setAttribute('hidden', '');
          toggle.textContent = hidden ? 'Hide set sheet' : 'View set sheet';
        }
      }, 'Hide set sheet');
      card.appendChild(toggle);
      card.appendChild(sheet);
    }
    return card;
  }

  function renderSets(host) {
    var tags = [];
    stamps.forEach(function (s) { if (tags.indexOf(tagOf(s)) === -1) tags.push(tagOf(s)); });
    tags.sort();
    var awarded = awardedSets();
    tags.forEach(function (tag) {
      var members = setGroup(tag);
      if (members.length >= SET_SIZE && awarded.indexOf(tag) === -1) {
        markSetAwarded(tag);
        awardSet(tag);
      }
    });
    if (!tags.length) {
      host.appendChild(h('div', { class: 'album-filter-empty panel' },
        h('p', { class: 'hand', text: '↳ no sets on the desk yet' })));
      return;
    }
    var grid = h('div', { class: 'set-grid' });
    tags.forEach(function (tag) { grid.appendChild(setCard(tag, setGroup(tag))); });
    host.appendChild(grid);
  }

  function emptyState() {
    var wrap = h('div', { class: 'album-empty panel' });
    wrap.appendChild(h('span', { class: 'bracket-label', text: '<EMPTY_RACK>_' }));
    wrap.appendChild(h('div', { class: 'empty-art stamp-frame' }, artSlot('album-pages', 'Illustration of empty album pages')));
    wrap.appendChild(h('h1', { 'data-main-heading': '', text: 'ALBUM' }));
    wrap.appendChild(h('p', { text: 'No stamps yet. Make one in the Studio, or load a practice album to try the rack.' }));
    wrap.appendChild(h('p', { class: 'hand album-empty-arrow' },
      h('span', { text: '↳ the arrow points to the Studio' }),
      h('span', { class: 'empty-arrow-svg', html:
        '<svg viewBox="0 0 72 24" aria-hidden="true"><path d="M2 12h58m-8-7 8 7-8 7" fill="none" stroke="currentColor" stroke-width="3"/></svg>' })));
    var actions = h('div', { class: 'album-empty-actions' },
      h('button', {
        type: 'button', class: 'btn btn-primary',
        onclick: function () { if (PM.demo && PM.demo.load) PM.demo.load(); }
      }, 'Load demo album'),
      h('a', { class: 'btn btn-ghost', href: '#/studio' }, 'Open Studio')
    );
    wrap.appendChild(actions);
    return wrap;
  }

  function renderContent() {
    if (!rootEl) return;
    var host = rootEl.querySelector('#album-content');
    if (!host) return;
    host.innerHTML = '';
    if (!stamps.length) { host.appendChild(emptyState()); return; }
    if (filters.view === 'sets') renderSets(host);
    else renderCollection(host);
  }

  function detailTitle(s) {
    return titleOf(s) + ' · ' + codeOf(s);
  }

  function openDetail(stamp, origin) {
    if (detail) detail.close();
    var host = document.getElementById('dialog-root') || document.body;
    var backdrop = h('div', { class: 'dlg-backdrop genie-backdrop' });
    var panel = h('div', {
      class: 'dlg genie-dlg', role: 'dialog', 'aria-modal': 'true',
      'aria-label': 'Stamp detail: ' + detailTitle(stamp)
    });
    var closed = false, suspended = false, saveTimer = null;
    var lastFocus = document.activeElement;
    var hadNote = !!String(meta(stamp).note || '').trim();
    var loupe = null;
    var ringId = 'pm-postmark-' + (Date.now().toString(36)) + '-' + Math.floor(Math.random() * 9999);
    var originRect = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : null;

    function flip() {
      var card = panel.querySelector('.postcard-card');
      if (!card) return;
      var flipped = !card.classList.contains('is-flipped');
      card.classList.toggle('is-flipped', flipped);
      card.setAttribute('aria-flipped', String(flipped));
    }

    function saveNote() {
      var value = noteArea.value;
      var first = !hadNote && !!value.trim();
      hadNote = !!value.trim();
      stamp.meta = meta(stamp);
      stamp.meta.note = value;
      if (!Array.isArray(stamp.meta.stickers)) stamp.meta.stickers = [];
      PM.db.putStamp(stamp).then(function () {
        noteStatus.textContent = 'autosaved';
        if (first) PM.game.award('note');
      }).catch(function () { noteStatus.textContent = 'not saved'; });
    }

    function queueSave() {
      noteStatus.textContent = 'saving…';
      if (saveTimer) window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(function () { saveTimer = null; saveNote(); }, 420);
    }

    function onKey(e) {
      if (suspended || closed) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var nodes = panel.querySelectorAll('button, a[href], input, textarea, select, [tabindex]:not([tabindex="-1"])');
      var list = [];
      nodes.forEach(function (n) { if (!n.hasAttribute('disabled') && n.offsetParent !== null) list.push(n); });
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function removePanel() {
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      if (lastFocus && lastFocus.focus && document.contains(lastFocus)) {
        try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
      }
    }
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      if (PM.panels) PM.panels.closeAll();
      if (saveTimer) { window.clearTimeout(saveTimer); saveTimer = null; saveNote(); }
      if (loupe) loupe.destroy();
      var target = origin && origin.getBoundingClientRect ? origin.getBoundingClientRect() : originRect;
      if (!PM.ui.reducedMotion() && target && target.width && panel) {
        var now = panel.getBoundingClientRect();
        var dx = target.left + target.width / 2 - (now.left + now.width / 2);
        var dy = target.top + target.height / 2 - (now.top + now.height / 2);
        var sx = clamp(target.width / Math.max(1, now.width), .05, 1);
        var sy = clamp(target.height / Math.max(1, now.height), .05, 1);
        panel.style.transition = 'transform 240ms var(--step), opacity 200ms steps(4, end)';
        panel.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
        panel.style.opacity = '0';
        window.setTimeout(removePanel, PM.ui.reducedMotion() ? 0 : 240);
      } else removePanel();
      detail = null;
    }

    var head = h('div', { class: 'detail-head' },
      h('div', {},
        h('span', { class: 'bracket-label', text: '<STAMP_DETAIL>_' }),
        h('h2', { text: titleOf(stamp) }),
        h('p', { class: 'mono detail-sub', text: codeOf(stamp) + ' · ' + rarityOf(stamp) + ' · ' + tagOf(stamp) })
      ),
      h('button', {
        type: 'button', class: 'btn btn-icon detail-close', 'data-sound': 'pop',
        'aria-label': 'Close stamp detail', text: '×', onclick: close
      })
    );

    var stampWrap = h('div', { class: 'postcard-stamp-wrap' },
      h('span', { class: 'stamp-frame' }, imageNode(stamp, titleOf(stamp), 'postcard-stamp-img')));
    var front = h('div', { class: 'postcard-face postcard-front' },
      stampWrap,
      h('div', { class: 'postcard-front-copy' },
        h('span', { class: 'hand', text: '↳ a note lives on the other side' }),
        h('button', { type: 'button', class: 'btn btn-primary postcard-flip', 'data-sound': 'flip', onclick: flip }, 'FLIP')
      )
    );

    var noteArea = h('textarea', {
      class: 'note-input', id: 'pm-note-' + stamp.id, rows: '5',
      placeholder: 'Write a note by hand…', 'aria-label': 'Handwritten note'
    });
    noteArea.value = String(meta(stamp).note || '');
    var noteStatus = h('span', { class: 'mono note-status', text: 'autosaved' });
    noteArea.addEventListener('input', queueSave);

    var stickerLayer = null, selectedSticker = -1, stickerCount = null, stickerAddBtn = null;

    function stickerList() {
      stamp.meta = meta(stamp);
      if (!Array.isArray(stamp.meta.stickers)) stamp.meta.stickers = [];
      return stamp.meta.stickers;
    }
    function syncStickerTools() {
      var list = stickerList();
      if (stickerCount) stickerCount.textContent = list.length + '/20';
      if (stickerAddBtn) stickerAddBtn.disabled = list.length >= 20;
    }
    function placeSticker(src) {
      var list = stickerList();
      if (list.length >= 20) {
        PM.ui.toast('Twenty stickers is the limit for one postcard.', { type: 'warn' });
        return;
      }
      var n = list.length;
      var firstEver = PM.game.state().badges.indexOf('sticker_fan') === -1;
      list.push({
        src: src,
        x: 18 + (n % 4) * 21,
        y: 24 + (Math.floor(n / 4) % 4) * 18,
        scale: 1,
        rot: (hash(stamp.id + ':' + n) % 21) - 10,
        z: n + 1
      });
      selectedSticker = list.length - 1;
      var awarded = Number(stamp.meta.stickerAwards) || 0;
      if (awarded < 10) {
        stamp.meta.stickerAwards = awarded + 1;
        PM.game.award('stickerPlace', { first: firstEver });
      }
      renderStickers();
      queueSave();
    }
    function applyStickerTransform(node, item) {
      node.style.setProperty('--sx', String(clamp(Number(item.scale) || 1, .5, 3)));
      node.style.setProperty('--rot', (Number(item.rot) || 0) + 'deg');
      node.style.left = clamp(Number(item.x) || 50, 3, 97) + '%';
      node.style.top = clamp(Number(item.y) || 50, 4, 96) + '%';
      node.style.zIndex = String(Number(item.z) || 1);
    }
    function setSelected(index) {
      selectedSticker = index;
      if (!stickerLayer) return;
      var list = stickerList();
      Array.prototype.forEach.call(stickerLayer.children, function (node) {
        var i = Number(node.getAttribute('data-index'));
        var on = i === index;
        node.classList.toggle('is-selected', on);
        node.style.zIndex = on ? String(5000 + i) : String(Number(list[i] && list[i].z) || i + 1);
        var controls = node.querySelectorAll('.placed-actions, .sticker-handle');
        Array.prototype.forEach.call(controls, function (c) { c.hidden = !on; });
      });
    }
    function duplicateSticker(index) {
      var list = stickerList();
      if (!list[index] || list.length >= 20) return;
      var copy = JSON.parse(JSON.stringify(list[index]));
      copy.x = clamp((Number(copy.x) || 50) + 7, 3, 97);
      copy.y = clamp((Number(copy.y) || 50) + 7, 4, 96);
      copy.z = list.reduce(function (m, s) { return Math.max(m, Number(s && s.z) || 0); }, 0) + 1;
      list.splice(index + 1, 0, copy);
      selectedSticker = index + 1;
      renderStickers();
      queueSave();
    }
    function frontSticker(index) {
      var list = stickerList();
      if (!list[index]) return;
      list[index].z = list.reduce(function (m, s) { return Math.max(m, Number(s && s.z) || 0); }, 0) + 1;
      renderStickers();
      queueSave();
    }
    function deleteSticker(index) {
      var list = stickerList();
      if (!list[index]) return;
      list.splice(index, 1);
      selectedSticker = -1;
      renderStickers();
      queueSave();
    }
    function renderStickers() {
      if (!stickerLayer) return;
      stickerLayer.innerHTML = '';
      var list = stickerList();
      list.forEach(function (item, index) {
        if (!item || !item.src) return;
        var node = h('div', {
          class: 'placed-sticker' + (selectedSticker === index ? ' is-selected' : ''),
          'data-index': String(index), role: 'group',
          'aria-label': PM.stickers.nameOf(item.src) + ' sticker'
        });
        node.appendChild(PM.stickers.node(item.src, 'placed-art'));
        node.appendChild(h('button', {
          type: 'button', class: 'sticker-handle sticker-resize', hidden: selectedSticker !== index,
          'aria-label': 'Resize ' + PM.stickers.nameOf(item.src) + ' sticker', text: '+'
        }));
        node.appendChild(h('button', {
          type: 'button', class: 'sticker-handle sticker-rotate', hidden: selectedSticker !== index,
          'aria-label': 'Rotate ' + PM.stickers.nameOf(item.src) + ' sticker', text: '↻'
        }));
        node.appendChild(h('div', { class: 'placed-actions', hidden: selectedSticker !== index },
          h('button', {
            type: 'button', class: 'btn btn-icon sticker-act', 'aria-label': 'Duplicate sticker', text: '⧉',
            onclick: function (e) { e.stopPropagation(); duplicateSticker(index); }
          }),
          h('button', {
            type: 'button', class: 'btn btn-icon sticker-act', 'aria-label': 'Bring sticker to front', text: '↑',
            onclick: function (e) { e.stopPropagation(); frontSticker(index); }
          }),
          h('button', {
            type: 'button', class: 'btn btn-icon sticker-act', 'aria-label': 'Delete sticker', text: '×',
            onclick: function (e) { e.stopPropagation(); deleteSticker(index); }
          })
        ));
        applyStickerTransform(node, item);
        attachStickerDrag(node, item, index);
        stickerLayer.appendChild(node);
      });
      syncStickerTools();
    }
    function attachStickerDrag(node, item, index) {
      node.addEventListener('pointerdown', function (e) {
        if (e.target.closest('.sticker-handle, .placed-actions')) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        setSelected(index);
        try { node.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        var rect = back.getBoundingClientRect();
        var sx = e.clientX, sy = e.clientY;
        var ox = Number(item.x) || 50, oy = Number(item.y) || 50;
        function move(ev) {
          ev.preventDefault();
          item.x = clamp(ox + (ev.clientX - sx) / Math.max(1, rect.width) * 100, 3, 97);
          item.y = clamp(oy + (ev.clientY - sy) / Math.max(1, rect.height) * 100, 4, 96);
          applyStickerTransform(node, item);
          queueSave();
        }
        function up(ev) {
          node.removeEventListener('pointermove', move);
          node.removeEventListener('pointerup', up);
          node.removeEventListener('pointercancel', up);
          try { node.releasePointerCapture(ev.pointerId); } catch (err) { /* already released */ }
          renderStickers();
        }
        node.addEventListener('pointermove', move, { passive: false });
        node.addEventListener('pointerup', up);
        node.addEventListener('pointercancel', up);
      });

      function dragHandle(handle, mode) {
        handle.addEventListener('pointerdown', function (e) {
          e.stopPropagation();
          e.preventDefault();
          try { handle.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
          var r = node.getBoundingClientRect();
          var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          var startDist = Math.sqrt(Math.pow(e.clientX - cx, 2) + Math.pow(e.clientY - cy, 2)) || 1;
          var startAngle = Math.atan2(e.clientY - cy, e.clientX - cx) * 180 / Math.PI;
          var startScale = Number(item.scale) || 1, startRot = Number(item.rot) || 0;
          function move(ev) {
            ev.preventDefault();
            if (mode === 'resize') {
              var d = Math.sqrt(Math.pow(ev.clientX - cx, 2) + Math.pow(ev.clientY - cy, 2));
              item.scale = clamp(startScale * d / startDist, .5, 3);
            } else {
              var a = Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180 / Math.PI;
              item.rot = Math.round(startRot + a - startAngle);
              if (ev.shiftKey) item.rot = Math.round(item.rot / 15) * 15;
            }
            applyStickerTransform(node, item);
            queueSave();
          }
          function up(ev) {
            handle.removeEventListener('pointermove', move);
            handle.removeEventListener('pointerup', up);
            handle.removeEventListener('pointercancel', up);
            try { handle.releasePointerCapture(ev.pointerId); } catch (err) { /* already released */ }
          }
          handle.addEventListener('pointermove', move, { passive: false });
          handle.addEventListener('pointerup', up);
          handle.addEventListener('pointercancel', up);
        });
      }
      var resize = node.querySelector('.sticker-resize');
      var rotate = node.querySelector('.sticker-rotate');
      if (resize) dragHandle(resize, 'resize');
      if (rotate) dragHandle(rotate, 'rotate');
    }

    var noteTools = h('div', { class: 'postcard-tools' },
      h('button', {
        type: 'button', class: 'btn postcard-tool', 'aria-label': 'Insert emoji in note', text: '☺ EMOJI',
        onclick: function () {
          PM.panels.emoji({
            anchor: this, returnFocus: noteArea,
            onPick: function (glyph) { if (PM.panels.insertAtCaret(noteArea, glyph)) queueSave(); }
          });
        }
      }),
      stickerAddBtn = h('button', {
        type: 'button', class: 'btn postcard-tool', 'aria-label': 'Add a sticker to this postcard', text: '✦ STICKER',
        onclick: function () {
          if (stickerList().length >= 20) return;
          PM.panels.stickers({ anchor: this, returnFocus: this, onPick: placeSticker });
        }
      }),
      stickerCount = h('span', { class: 'mono sticker-count', text: '0/20' })
    );

    var addressStamp = h('div', { class: 'address-stamp' },
      h('span', { class: 'stamp-frame' }, imageNode(stamp, titleOf(stamp), 'address-stamp-img')));
    addressStamp.insertAdjacentHTML('beforeend',
      '<svg class="postmark-ring" viewBox="0 0 120 120" aria-hidden="true" focusable="false">' +
        '<defs><path id="' + ringId + '" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs>' +
        '<circle cx="60" cy="60" r="53" fill="none" stroke="currentColor" stroke-width="2"/>' +
        '<text class="postmark-ring-text"><textPath href="#' + ringId + '" startOffset="50%" text-anchor="middle">' +
          'POSTMARK · STAMP COLLECTION · ' + fmtDate(dateOf(stamp)) +
        '</textPath></text>' +
      '</svg>');
    var back = h('div', { class: 'postcard-face postcard-back' },
      h('div', { class: 'postcard-note-side' },
        h('label', { class: 'eyebrow', for: noteArea.id, text: 'HANDWRITTEN NOTE' }),
        noteArea, noteStatus, noteTools
      ),
      h('div', { class: 'postcard-address-side' },
        h('div', { class: 'address-top' },
          h('div', { class: 'address-lines mono' },
            h('span', { text: 'COLLECTOR #0001' }),
            h('span', { text: String(meta(stamp).place || 'Field notes') }),
            h('span', { text: fmtDate(dateOf(stamp)) })
          ),
          addressStamp
        ),
        h('div', { class: 'address-rule' }),
        h('button', { type: 'button', class: 'btn btn-ghost postcard-back-btn', 'data-sound': 'flip', onclick: flip }, 'FLIP BACK')
      )
    );
    stickerLayer = h('div', {
      class: 'postcard-sticker-layer', 'aria-label': 'Stickers on this postcard',
      onclick: function (e) { if (e.target === stickerLayer) { setSelected(-1); renderStickers(); } }
    });
    back.appendChild(stickerLayer);
    var card = h('div', { class: 'postcard-card', 'aria-flipped': 'false' }, front, back);
    renderStickers();

    function download() {
      var blob = stamp.png || stamp.src || stamp.thumb;
      if (!blob || typeof blob.size !== 'number') { PM.ui.toast('No PNG to download.', { type: 'warn' }); return; }
      try {
        var url = URL.createObjectURL(blob);
        var a = h('a', { href: url, download: codeOf(stamp) + '.png' });
        document.body.appendChild(a); a.click(); a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        PM.game.award('downloadFirst');
      } catch (e) { PM.ui.toast('Download failed.', { type: 'warn' }); }
    }
    function edit() {
      var id = stamp.id;
      close();
      prepareEdit(stamp).then(function () { PM.router.go('/editor?id=' + encodeURIComponent(id)); });
    }
    function remove() {
      suspended = true;
      PM.ui.dialog({
        title: 'Delete this stamp?',
        body: '“' + titleOf(stamp) + '” will be removed from the album. This cannot be undone.',
        actions: [
          { label: 'Keep it', value: false },
          { label: 'Delete stamp', kind: 'primary', value: true }
        ]
      }).then(function (ok) {
        suspended = false;
        if (!ok) return;
        PM.db.deleteStamp(stamp.id).then(function () {
          close();
          PM.ui.toast('Stamp deleted.', { type: 'good' });
          loadStamps();
        }).catch(function () { PM.ui.toast('Could not delete that stamp.', { type: 'warn' }); });
      });
    }

    // One high-resolution press render, shared by the visible stamp and the lens.
    loupe = PM.loupe.create({
      source: stampWrap, image: stampWrap.querySelector('img,canvas'),
      blob: stamp.png || stamp.src || stamp.thumb,
      settings: stamp.settings || {}, label: titleOf(stamp)
    });
    loupe.prepare();

    var loupeBtn = h('button', {
      type: 'button', class: 'btn detail-action', 'aria-pressed': 'false',
      html: PM.config.icons.eye + '<span>Loupe</span>',
      onclick: function () {
        loupe.toggle();
        loupeBtn.setAttribute('aria-pressed', String(loupe.isOpen()));
      }
    });

    var actions = h('div', { class: 'detail-actions' },
      loupeBtn,
      h('button', { type: 'button', class: 'btn', onclick: download }, 'Download PNG'),
      h('a', {
        class: 'btn', href: '#/editor?id=' + encodeURIComponent(stamp.id), 'data-sound': 'pop',
        onclick: function (e) { e.preventDefault(); edit(); }
      }, 'Edit in Editor'),
      h('button', { type: 'button', class: 'btn detail-danger', onclick: remove }, 'Delete')
    );

    panel.appendChild(head);
    panel.appendChild(h('div', { class: 'postcard-scene' }, card));
    panel.appendChild(actions);
    backdrop.appendChild(panel);
    backdrop.addEventListener('mousedown', function (e) { if (!suspended && e.target === backdrop) close(); });
    document.addEventListener('keydown', onKey);
    host.appendChild(backdrop);

    if (!PM.ui.reducedMotion() && originRect && originRect.width) {
      var finalRect = panel.getBoundingClientRect();
      var dx = originRect.left + originRect.width / 2 - (finalRect.left + finalRect.width / 2);
      var dy = originRect.top + originRect.height / 2 - (finalRect.top + finalRect.height / 2);
      var sx = clamp(originRect.width / Math.max(1, finalRect.width), .05, 1);
      var sy = clamp(originRect.height / Math.max(1, finalRect.height), .05, 1);
      panel.style.transition = 'none';
      panel.style.transformOrigin = 'center center';
      panel.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')';
      panel.style.opacity = '0';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          if (closed) return;
          panel.style.transition = 'transform 420ms var(--spring), opacity 200ms steps(4, end)';
          panel.style.transform = 'none';
          panel.style.opacity = '1';
        });
      });
    }
    var first = panel.querySelector('.detail-close');
    if (first && first.focus) first.focus({ preventScroll: true });
    detail = { close: close };
  }

  function onDemo() {
    if (detail) detail.close();
    loadStamps();
  }

  function importFile(file) {
    if (!PM.share || !PM.dock) {
      PM.ui.toast('Parcel import is unavailable.', { type: 'warn' });
      return Promise.resolve(false);
    }
    return PM.share.readFile(file).then(function (payload) {
      return PM.dock.preview(payload).then(function (ok) {
        if (!ok) return false;
        return PM.dock.unload(payload).then(function () {
          loadStamps();
          return true;
        });
      });
    }).catch(function (err) {
      PM.ui.toast((err && err.message) || 'That parcel could not be imported.', { type: 'warn' });
      return false;
    });
  }
  function importParcel() {
    if (!PM.share || !PM.share.pickFile) {
      PM.ui.toast('Parcel import is unavailable.', { type: 'warn' });
      return;
    }
    PM.share.pickFile().then(function (file) { if (file) return importFile(file); return false; });
  }
  function bindParcelDrop(node) {
    var depth = 0;
    function hasFiles(e) {
      var types = e.dataTransfer && e.dataTransfer.types;
      return !!types && Array.prototype.indexOf.call(types, 'Files') !== -1;
    }
    function over(e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      depth++;
      node.classList.add('is-over');
    }
    function leave(e) {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) node.classList.remove('is-over');
    }
    function drop(e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      node.classList.remove('is-over');
      var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) importFile(file);
    }
    node.addEventListener('dragenter', over);
    node.addEventListener('dragover', over);
    node.addEventListener('dragleave', leave);
    node.addEventListener('drop', drop);
    return function () {
      node.removeEventListener('dragenter', over);
      node.removeEventListener('dragover', over);
      node.removeEventListener('dragleave', leave);
      node.removeEventListener('drop', drop);
      node.classList.remove('is-over');
    };
  }
  var unbindParcelDrop = null;

  PM.router.register('album', {
    mount: function (root) {
      rootEl = root;
      mounted = true;
      filters = { view: 'all', tag: 'all', rarity: 'all', sort: 'newest' };
      root.innerHTML = '';
      var page = h('section', { class: 'page album-page' },
        h('header', { class: 'album-head' },
          h('div', {},
            h('span', { class: 'bracket-label', text: '<ALBUM_RACK>_' }),
            h('h1', { 'data-main-heading': '', text: 'ALBUM' })
          ),
          h('div', { class: 'album-head-actions' },
            h('p', { class: 'hand album-head-note', text: '↳ a loose collection, not a spreadsheet' }),
            h('button', {
              type: 'button', class: 'btn btn-ghost album-import-btn',
              'aria-label': 'Import a POSTMARK parcel file', text: 'Import parcel',
              onclick: importParcel
            })
          )
        ),
        h('div', { id: 'album-controls', class: 'album-controls' }),
        h('div', { id: 'album-content', class: 'album-content' })
      );
      root.appendChild(page);
      unbindParcelDrop = bindParcelDrop(page);
      document.addEventListener('pm:demo', onDemo);
      window.addEventListener('hashchange', onHash);
      loadStamps();
    },
    unmount: function () {
      mounted = false;
      mountSeq++;
      if (detail) { detail.close(); detail = null; }
      document.removeEventListener('pm:demo', onDemo);
      window.removeEventListener('hashchange', onHash);
      if (unbindParcelDrop) { unbindParcelDrop(); unbindParcelDrop = null; }
      revokeUrls();
      rootEl = null;
      stamps = [];
    }
  });
})();
