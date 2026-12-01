(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var DEFAULT_BOOK_TITLE = 'My Journal';
  // Stage 6B: room mood ids are now the canonical page moods. Old uppercase
  // labels are still readable through roomMood.coerce().
  var WEATHER = ['CLEAR', 'SUN', 'RAIN', 'FOG', 'WIND', 'SNOW', 'OVERCAST', 'STORM'];
  var ACCENTS = ['#C23A08', '#FF5B1F', '#3C6B12', '#0E5A63', '#7B3FA0', '#B3261E'];
  var PAGE_TARGET = 5;

  // One journal store, one key. Everything persisted by this route is plain
  // JSON under STORE_KEY; older local keys / IndexedDB books are migrated in.
  var STORE_KEY = 'postmark.journals.v2';
  var LEGACY_PREFIX = 'pm-journal-backup-';

  var rootEl = null, mounted = false, loadSeq = 0;
  var books = [], stampIndex = {}, book = null;
  var view = 'shelf', pageIndex = 0, currentPage = null, decorating = false;
  var dirty = false, saveTimer = null, lastReturnLine = -1;
  var memoryBackups = {}, storageWarned = false;
  var memoryStore = null, storageFailed = false, storageReason = '';
  var albumStampCache = null;
  var lastSaveInfo = { ok: true, text: '' };
  var typingMode = false, pendingTyping = false;
  var refs = {}, thumbUrls = {}, bgs = [], nudgeTimer = null;
  var swipeStart = null, dragDoc = null;

  function pad(n) { n = Number(n) || 0; return n < 10 ? '0' + n : String(n); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function uid(prefix) {
    return (prefix || 'pm') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }
  function todayLabel(d) {
    d = d || new Date();
    return pad(d.getDate()) + '|' + pad(d.getMonth() + 1) + '|' + String(d.getFullYear()).slice(-2);
  }
  function displayDate(raw) {
    var s = String(raw || '').trim();
    if (!s) return todayLabel();
    if (/^\d{2}\|\d{2}\|\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{1,2})\s+([A-Z]{3})\s+(\d{2,4})$/i);
    if (m) {
      var mi = MONTHS.indexOf(m[2].toUpperCase());
      if (mi >= 0) return pad(m[1]) + '|' + pad(mi + 1) + '|' + String(m[3]).slice(-2);
    }
    var t = Date.parse(s);
    if (!isNaN(t)) return todayLabel(new Date(t));
    return s;
  }
  function dayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function timeLabel() {
    var d = new Date();
    return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
  }
  function warnStorage() {
    if (storageWarned) return;
    storageWarned = true;
    var msg = 'Storage is unavailable — changes are kept in memory for this session.';
    if (PM.ui && PM.ui.toast) PM.ui.toast(msg, { type: 'warn', duration: 6000 });
    else PM._storageWarning = msg;
  }
  function reasonOf(error) {
    return String((error && error.message) || error || 'unknown error');
  }
  function saveClock() {
    var d = new Date();
    return todayLabel(d) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function cloneJson(value) {
    try { return JSON.parse(JSON.stringify(value)); }
    catch (e) { return null; }
  }
  function entryTime(entry) {
    return Number(entry && (entry.updated || entry.created)) || 0;
  }
  function pageMeta(p) {
    p = p || {};
    return {
      id: String(p.id || ''),
      date: displayDate(p.date || todayLabel()),
      title: String(p.title || ''),
      mood: String(p.mood || ''),
      paper: String(p.paper || p.bg || 'plain'),
      weather: String(p.weather || ''),
      weatherIcon: String(p.weatherIcon || ''),
      enteredAt: Number(p.enteredAt) || 0
    };
  }
  function pagesToSpreads(pages, looseItems) {
    var out = [];
    var source = Array.isArray(pages) ? pages : [];
    var seen = {};
    for (var i = 0; i < source.length; i += 2) {
      var left = source[i] || {};
      var right = source[i + 1] || null;
      var spreadItems = [];
      function addSide(item, side) {
        if (!item || typeof item !== 'object') return;
        var copy = cloneJson(item);
        if (!copy) return;
        if (copy.id && seen[copy.id]) return;
        if (copy.id) seen[copy.id] = true;
        copy.side = side;
        spreadItems.push(copy);
      }
      (Array.isArray(looseItems) ? looseItems : []).forEach(function (item) {
        if (!item) return;
        var ref = String(item.page || item.pageId || '');
        if (right && ref === String(right.id)) addSide(item, 'right');
        else if (ref === String(left.id)) addSide(item, 'left');
      });
      (Array.isArray(left.items) ? left.items : []).forEach(function (item) { addSide(item, 'left'); });
      if (right) (Array.isArray(right.items) ? right.items : []).forEach(function (item) { addSide(item, 'right'); });
      out.push({
        date: displayDate(left.date || (right && right.date) || todayLabel()),
        title: String(left.title || (right && right.title) || ''),
        leftText: String(left.text || ''),
        rightText: String((right && right.text) || ''),
        meta: { left: pageMeta(left), right: pageMeta(right) },
        items: spreadItems
      });
    }
    return out.length ? out : [{
      date: todayLabel(), title: '', leftText: '', rightText: '',
      meta: { left: pageMeta(null), right: pageMeta(null) }, items: []
    }];
  }
  function bookMeta(b) {
    b = b || {};
    return {
      cover: String(b.cover || ''), texture: String(b.texture || 'kraft'),
      roomType: String(b.roomType || ''), capacity: Number(b.capacity) || PAGE_TARGET,
      accent: String(b.accent || ACCENTS[0]), accentInk: String(b.accentInk || inkFor(b.accent || ACCENTS[0])),
      currentPage: Math.max(0, Number(b.currentPage) || 0)
    };
  }
  function bookToEntry(b) {
    if (!b) return null;
    return {
      id: String(b.id || uid('book')),
      title: String(b.title || DEFAULT_BOOK_TITLE),
      created: Number(b.createdAt || b.created) || Date.now(),
      updated: Number(b.updatedAt || b.updated || b.createdAt || Date.now()),
      spreads: pagesToSpreads(b.pages, b.items),
      meta: bookMeta(b)
    };
  }
  function spreadPage(meta, date, title, text, side) {
    var p = newPage();
    meta = meta || {};
    p.id = String(meta.id || uid('pg'));
    p.date = dateInputValue(displayDate(meta.date || date || p.date));
    p.title = String(meta.title !== undefined ? meta.title : (title || ''));
    p.text = String(text || '');
    p.mood = String(meta.mood || '');
    p.paper = String(meta.paper || 'plain');
    p.bg = p.paper;
    p.weather = String(meta.weather || '');
    p.weatherIcon = String(meta.weatherIcon || '');
    if (meta.enteredAt) p.enteredAt = Number(meta.enteredAt);
    p.items = [];
    return p;
  }
  function entryToBook(entry) {
    if (!entry) return null;
    var spreads = Array.isArray(entry.spreads) && entry.spreads.length ? entry.spreads : [{}];
    var pages = [], looseItems = [];
    spreads.forEach(function (s) {
      s = s || {};
      var meta = s.meta || {};
      var left = spreadPage(meta.left, s.date, s.title, s.leftText, 'left');
      pages.push(left);
      var hasRight = s.rightText || (meta.right && (meta.right.id || meta.right.title || meta.right.text));
      var right = hasRight ? spreadPage(meta.right, s.date, s.title, s.rightText, 'right') : null;
      if (right) pages.push(right);
      (Array.isArray(s.items) ? s.items : []).forEach(function (raw) {
        var item = cloneJson(raw);
        if (!item || typeof item !== 'object') return;
        var side = String(item.side || 'left') === 'right' ? 'right' : 'left';
        var target = side === 'right' && right ? right : left;
        item.page = target.id;
        item.pageId = target.id;
        delete item.side;
        looseItems.push(item);
        target.items = target.items || [];
        target.items.push(item);
      });
    });
    var meta = entry.meta || {};
    return {
      id: String(entry.id || uid('book')),
      title: String(entry.title || DEFAULT_BOOK_TITLE),
      cover: String(meta.cover || ''), texture: String(meta.texture || 'kraft'),
      roomType: String(meta.roomType || ''), capacity: Number(meta.capacity) || PAGE_TARGET,
      accent: String(meta.accent || ACCENTS[0]), accentInk: String(meta.accentInk || inkFor(meta.accent || ACCENTS[0])),
      createdAt: Number(entry.created) || Date.now(),
      updatedAt: Number(entry.updated) || Number(entry.created) || Date.now(),
      currentPage: Math.max(0, Number(meta.currentPage) || 0),
      pages: pages, items: looseItems
    };
  }
  function normalizeEntry(entry) {
    if (!entry || typeof entry !== 'object' || !entry.id) return null;
    var spreads = Array.isArray(entry.spreads) ? entry.spreads : [];
    return {
      id: String(entry.id),
      title: String(entry.title || DEFAULT_BOOK_TITLE),
      created: Number(entry.created) || Date.now(),
      updated: Number(entry.updated || entry.created) || Date.now(),
      spreads: spreads.map(function (s) {
        s = s || {};
        return {
          date: displayDate(s.date) === s.date ? s.date : dateInputValue(displayDate(s.date || todayLabel())),
          title: String(s.title || ''),
          leftText: String(s.leftText || ''),
          rightText: String(s.rightText || ''),
          meta: s.meta && typeof s.meta === 'object' ? s.meta : { left: pageMeta(null), right: pageMeta(null) },
          items: (Array.isArray(s.items) ? s.items : []).map(function (item) { return item && typeof item === 'object' ? item : null; }).filter(Boolean)
        };
      }),
      meta: entry.meta && typeof entry.meta === 'object' ? entry.meta : bookMeta(null)
    };
  }
  function legacyToEntry(value) {
    if (!value) return null;
    if (Array.isArray(value)) {
      var many = value.map(legacyToEntry).filter(Boolean);
      return many.length ? { collection: many } : null;
    }
    if (Array.isArray(value.journals)) return legacyToEntry(value.journals);
    if (value.collection) return value.collection;
    if (Array.isArray(value.pages) || Array.isArray(value.spreads)) {
      var spreads = Array.isArray(value.spreads) && value.spreads.length
        ? value.spreads
        : pagesToSpreads(value.pages, value.items);
      return normalizeEntry({
        id: value.id, title: value.title,
        created: value.createdAt || value.created || value.savedAt || Date.now(),
        updated: value.savedAt || value.updatedAt || value.updated || value.createdAt || Date.now(),
        spreads: spreads, meta: value.meta || bookMeta(value)
      });
    }
    return null;
  }
  function readStoreRaw() {
    if (storageFailed) return memoryStore || '';
    try { return localStorage.getItem(STORE_KEY) || ''; }
    catch (e) {
      storageFailed = true;
      storageReason = reasonOf(e);
      warnStorage();
      renderStorageBar();
      return memoryStore || '';
    }
  }
  function readStoreData() {
    var raw = readStoreRaw();
    if (!raw) return { version: 2, journals: [] };
    try {
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.journals)) throw new Error('journal store is not an object with journals[]');
      data.journals = data.journals.map(normalizeEntry).filter(Boolean);
      return data;
    } catch (e) {
      return { version: 2, journals: [], error: reasonOf(e) };
    }
  }
  function storeDataFromBooks() {
    return { version: 2, journals: books.map(bookToEntry).filter(Boolean) };
  }
  function setSaveStatus(ok, text) {
    lastSaveInfo = { ok: !!ok, text: String(text || '') };
    var message = (ok ? 'Saved ' : 'ERROR: ') + lastSaveInfo.text;
    if (spread && spread.status) {
      spread.status.textContent = message;
      spread.status.classList.toggle('is-error', !ok);
    }
    if (refs.status) {
      refs.status.textContent = message;
      if (refs.status.classList) refs.status.classList.toggle('is-error', !ok);
    }
    updateTypingHud();
    if (!ok) renderStorageBar();
  }
  function markUnsaved() {
    dirty = true;
    if (spread && spread.status) spread.status.textContent = 'Unsaved…';
    if (refs.status) refs.status.textContent = 'Unsaved…';
    updateTypingHud();
  }
  function writeStoreData(data, opts) {
    opts = opts || {};
    var payload;
    try {
      payload = JSON.stringify({ version: 2, journals: (data && data.journals) || [] });
    } catch (e) {
      setSaveStatus(false, 'could not serialize — ' + reasonOf(e));
      return false;
    }
    var usedMemory = false;
    try { localStorage.setItem(STORE_KEY, payload); }
    catch (e) {
      usedMemory = true;
      storageFailed = true;
      storageReason = reasonOf(e);
      memoryStore = payload;
      warnStorage();
    }
    var readBack = payload;
    if (!usedMemory) {
      try { readBack = localStorage.getItem(STORE_KEY) || ''; }
      catch (e) {
        usedMemory = true;
        storageFailed = true;
        storageReason = reasonOf(e);
        memoryStore = payload;
        warnStorage();
      }
    }
    if (readBack !== payload) {
      setSaveStatus(false, 'verification mismatch — stored copy differs');
      renderStorageBar();
      return false;
    }
    try {
      var verified = JSON.parse(readBack);
      if (!verified || !Array.isArray(verified.journals)) throw new Error('verified copy has no journals[]');
    } catch (e) {
      setSaveStatus(false, 'verification failed — ' + reasonOf(e));
      renderStorageBar();
      return false;
    }
    dirty = false;
    setSaveStatus(true, saveClock());
    if (!opts.silent) refreshSavedRail();
    if (usedMemory) renderStorageBar();
    return true;
  }
  function refreshSavedRail() {
    if (!rootEl) return;
    Array.prototype.forEach.call(rootEl.querySelectorAll('.j-saved-rail'), function (node) {
      if (!node.parentNode) return;
      node.parentNode.replaceChild(savedRail(), node);
    });
  }
  function renderStorageBar() {
    if (!rootEl) return;
    var old = rootEl.querySelector('#j-storage-bar');
    if (old) old.parentNode.removeChild(old);
    if (!storageFailed && lastSaveInfo.ok) return;
    var message = storageFailed
      ? 'Storage blocked (' + storageReason + '). Changes are in memory only — export before leaving.'
      : 'Save error: ' + lastSaveInfo.text;
    var file = h('input', { type: 'file', accept: '.json,application/json', class: 'j-storage-file' });
    file.addEventListener('change', function () {
      var picked = file.files && file.files[0];
      if (!picked) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || ''));
          if (!parsed || !Array.isArray(parsed.journals)) throw new Error('file has no journals[] array');
          var clean = { version: 2, journals: parsed.journals.map(normalizeEntry).filter(Boolean) };
          writeStoreData(clean);
          books = clean.journals.map(entryToBook).filter(Boolean);
          if (view === 'write' && book) {
            var reopen = findBook(book.id);
            book = reopen || books[0] || null;
            if (book) openSpread(spread ? spread.current : 0, spread ? spread.mode : 'type');
            else renderShelf();
          } else renderShelf();
        } catch (e) {
          setSaveStatus(false, 'import failed — ' + reasonOf(e));
        }
      };
      reader.onerror = function () { setSaveStatus(false, 'import failed — could not read file'); };
      reader.readAsText(picked);
    });
    var bar = h('div', { id: 'j-storage-bar', class: 'j-storage-bar', role: 'status' },
      h('span', { class: 'j-storage-msg', text: message }),
      h('button', {
        type: 'button', class: 'btn j-storage-btn', text: 'EXPORT JSON',
        onclick: function () {
          try {
            var blob = new Blob([memoryStore || JSON.stringify(readStoreData())], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var link = h('a', { href: url, download: 'postmark-journals.json' });
            document.body.appendChild(link);
            link.click();
            if (link.parentNode) link.parentNode.removeChild(link);
            window.setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 1000);
          } catch (e) { setSaveStatus(false, 'export failed — ' + reasonOf(e)); }
        }
      }),
      h('button', { type: 'button', class: 'btn j-storage-btn', text: 'IMPORT JSON', onclick: function () { file.click(); } }),
      file
    );
    rootEl.appendChild(bar);
  }
  function collectLegacyEntries(dbBooks) {
    var found = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!key || key === STORE_KEY || key === 'pm_state_v1') continue;
        if (key.indexOf(LEGACY_PREFIX) !== 0 && !/journal/i.test(key)) continue;
        var raw = localStorage.getItem(key);
        if (!raw) continue;
        var parsed = null;
        try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
        var entry = legacyToEntry(parsed);
        if (entry && entry.collection) found = found.concat(entry.collection);
        else if (entry) found.push(entry);
      }
    } catch (e) { /* localStorage unavailable */ }
    Object.keys(memoryBackups).forEach(function (key) {
      var parsed = null;
      try { parsed = JSON.parse(memoryBackups[key]); } catch (e) { parsed = null; }
      var entry = legacyToEntry(parsed);
      if (entry && entry.collection) found = found.concat(entry.collection);
      else if (entry) found.push(entry);
    });
    (dbBooks || []).forEach(function (record) {
      var entry = legacyToEntry(record);
      if (entry && !entry.collection) found.push(entry);
    });
    return found;
  }
  function loadJournalEntries(dbBooks) {
    var data = readStoreData();
    var entries = (data.journals || []).slice();
    var byId = {};
    entries.forEach(function (entry) { byId[entry.id] = entry; });
    var changed = !!data.error || !data.version;
    collectLegacyEntries(dbBooks).forEach(function (incoming) {
      if (!incoming || !incoming.id) return;
      var existing = byId[incoming.id];
      if (!existing) {
        entries.push(incoming);
        byId[incoming.id] = incoming;
        changed = true;
      } else if (entryTime(incoming) > entryTime(existing)) {
        var index = entries.indexOf(existing);
        entries[index] = incoming;
        byId[incoming.id] = incoming;
        changed = true;
      }
    });
    if (changed) writeStoreData({ version: 2, journals: entries }, { silent: true });
    return entries;
  }
  function fmtCreated(ts) {
    return todayLabel(new Date(Number(ts) || Date.now()));
  }
  function pageCount(b) { return b && Array.isArray(b.pages) ? b.pages.length : 0; }
  function host() { return rootEl && rootEl.querySelector('#journal-content'); }
  function shelfHost() { return rootEl && (rootEl.querySelector('#room-fallback') || rootEl.querySelector('#journal-content')); }
  function roomActive() { return !!(PM.room && PM.room.active && PM.room.active()); }
  function roomTypeFor(texture) {
    var types = (PM.roomBooks && PM.roomBooks.types()) || [];
    for (var i = 0; i < types.length; i++) if (types[i].texture === texture) return types[i];
    return null;
  }
  function moodDefs() { return (PM.config && PM.config.roomMoods) || []; }
  function moodDef(id) {
    var list = moodDefs();
    var key = (PM.roomMood && PM.roomMood.coerce) ? PM.roomMood.coerce(id) : String(id || '');
    for (var i = 0; i < list.length; i++) if (list[i].id === key) return list[i];
    return list[0] || { id: 'sunny', name: 'SUNNY COUNTRYSIDE', icon: '☀', paper: '#FFF8E1', ink: '#2A2412' };
  }
  function moodId(id) { return moodDef(id).id; }
  function moodTag(id) {
    var d = moodDef(id);
    return (d.icon || '·') + ' ' + (d.name || 'UNKNOWN MOOD');
  }
  function weatherIcon(value) {
    var key = String(value || '').toUpperCase(), map = (PM.config && PM.config.weatherIcons) || {};
    return map[key] || (key ? '·' : '');
  }
  function weatherTag(p) {
    if (!p) return '';
    var icon = p.weatherIcon || weatherIcon(p.weather);
    return (icon ? icon + ' ' : '') + (p.weather || '');
  }
  function pageMoodId(p) {
    return moodId((p && p.mood) || (PM.roomMood ? PM.roomMood.currentId() : 'sunny'));
  }
  function moodPaperStyle(id) {
    var d = moodDef(id);
    return { '--paper-bg': d.paper || '#FFF8E1', '--paper-ink': d.ink || '#2A2412' };
  }
  function applyPaperTint(id) {
    if (!refs.paper) return;
    var d = moodDef(id);
    refs.paper.style.setProperty('--paper-bg', d.paper || '#FFF8E1');
    refs.paper.style.setProperty('--paper-ink', d.ink || '#2A2412');
    refs.paper.style.setProperty('--j-soft', d.ink || '#2A2412');
  }
  function blobUrl(record) {
    var blob = record && (record.png || record.src || record.thumb);
    if (!blob || typeof Blob === 'undefined' || !(blob instanceof Blob)) return '';
    if (!record.id) return '';
    if (!thumbUrls[record.id]) {
      try { thumbUrls[record.id] = URL.createObjectURL(blob); } catch (e) { return ''; }
    }
    return thumbUrls[record.id];
  }
  function rarityRank(record) {
    var name = String((record && record.rarity) || (record && record.meta && record.meta.rarity) || 'common').toLowerCase();
    return { common: 0, uncommon: 1, rare: 2, epic: 3, mythic: 4 }[name] || 0;
  }
  function rarestStamps(n) {
    return Object.keys(stampIndex).map(function (id) { return stampIndex[id]; })
      .sort(function (a, b) { return rarityRank(b) - rarityRank(a) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); })
      .slice(0, Math.max(0, Number(n) || 3));
  }
  function syncRoomReading(title) {
    if (!roomActive() || !PM.room.showReading) return;
    PM.room.showReading(title || (book && book.title) || 'JOURNAL');
  }

  /* ---------- Transparent two-page journal spread ------------------------- */

  var spread = null, decorHandle = null;

  function compactSpread() { return window.innerWidth < 700; }
  function spreadPaper(p) {
    var id = String((p && (p.paper || p.bg)) || 'plain');
    var map = { cream: 'plain', blueprint: 'aged', carbon: 'aged', lined: 'ruled', grid: 'quadrille', tea: 'aged' };
    return map[id] || (['plain', 'ruled', 'dotted', 'quadrille', 'aged'].indexOf(id) >= 0 ? id : 'plain');
  }
  function dateInputValue(raw) {
    var s = String(raw || '').trim();
    if (/^\d{2}\|\d{2}\|\d{2}$/.test(s)) return s;
    var digits = s.replace(/\D/g, '').slice(0, 6);
    if (digits.length >= 6) return digits.slice(0, 2) + '|' + digits.slice(2, 4) + '|' + digits.slice(4, 6);
    if (digits.length >= 4) return digits.slice(0, 2) + '|' + digits.slice(2);
    return digits;
  }
  function stopDecor() {
    if (decorHandle && PM.decor && PM.decor.release) PM.decor.release(decorHandle);
    decorHandle = null;
  }
  function spreadStatus(text) {
    if (spread && spread.status) spread.status.textContent = text;
    if (roomActive() && PM.room && PM.room.setTypingHud) {
      var total = book && book.pages ? book.pages.length : 1;
      var words = spread && book ? String((book.pages[spread.current] || {}).text || '').trim() : '';
      PM.room.setTypingHud({
        page: 'PAGE ' + pad((spread ? spread.current : 0) + 1) + ' / ' + pad(total),
        words: (words ? words.split(/\s+/) : []).length + ' WORDS',
        save: String(text || '').toUpperCase()
      });
    }
  }
  function scheduleSpreadSave() {
    if (!book) return;
    markUnsaved();
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(function () {
      saveTimer = null;
      flushSpreadSave();
    }, 300);
  }
  function flushSpreadSave() {
    return flushStoreSave();
  }
  function flushStoreSave() {
    if (saveTimer) { window.clearTimeout(saveTimer); saveTimer = null; }
    if (!books.length && !book) return Promise.resolve(false);
    if (book && view === 'write') syncPageFromForm();
    if (book) {
      book.updatedAt = Date.now();
      if (spread) book.currentPage = spread.current;
    }
    var ok = writeStoreData(storeDataFromBooks());
    return Promise.resolve(ok);
  }
  function savedRail() {
    var rail = h('aside', { class: 'j-saved-rail', 'aria-label': 'Saved journals' },
      h('span', { class: 'eyebrow', text: 'SAVED JOURNALS' }));
    var list = h('div', { class: 'j-saved-list' });
    var entries = readStoreData().journals.slice();
    if (!entries.length) entries = books.map(bookToEntry).filter(Boolean);
    var items = entries.sort(function (a, b) { return entryTime(b) - entryTime(a); }).slice(0, 6);
    if (!items.length) list.appendChild(h('p', { class: 'hand', text: '↳ no journals yet' }));
    items.forEach(function (entry) {
      var when = displayDate(fmtCreated(entry.updated || entry.created));
      list.appendChild(h('button', {
        type: 'button', class: 'j-saved-entry',
        'aria-label': 'Open ' + (entry.title || 'Untitled'),
        onclick: function () { openBook(entry.id); }
      },
        h('strong', { text: entry.title || 'Untitled' }),
        h('small', { class: 'mono', text: when + ' · ' + ((entry.spreads || []).length * 2) + ' PAGES' })
      ));
    });
    rail.appendChild(list);
    return rail;
  }
  function spreadPair() {
    if (!book || !spread) return [];
    var idx = clamp(spread.current, 0, book.pages.length - 1);
    if (compactSpread()) return [idx];
    var left = idx % 2 === 0 ? idx : idx - 1;
    return [left, left + 1].filter(function (i) { return i < book.pages.length; });
  }
  function spreadPageNode(index) {
    var p = book.pages[index] || newPage();
    var mid = pageMoodId(p);
    var paperClass = spreadPaper(p);
    var page = h('div', {
      class: 'j-spread-page paper-' + paperClass + (index === spread.current ? ' is-active' : '') +
        (spread.mode === 'decorate' ? ' is-decorate' : ''),
      'data-page': String(index), 'data-page-index': String(index), style: moodPaperStyle(mid)
    },
      h('div', { class: 'j-spread-meta' },
        h('span', { class: 'j-spread-date mono', text: displayDate(p.date) }),
        h('span', { class: 'mono j-spread-no', text: 'PAGE ' + pad(index + 1) + ' / ' + pad(book.pages.length) })
      )
    );
    var pageDeco = h('div', { class: 'page-deco', 'data-page-deco': String(index), 'aria-hidden': 'false' });
    function modeButton(mode, label) {
      return h('button', {
        type: 'button', class: 'j-page-mode' + (spread.mode === mode ? ' is-active' : ''),
        'aria-pressed': String(spread.mode === mode), text: label,
        onclick: function (e) { e.stopPropagation(); switchSpreadMode(mode); }
      });
    }
    var hoverBar = h('div', { class: 'j-page-hoverbar', role: 'group', 'aria-label': 'Page mode' },
      modeButton('type', 'TYPE'), modeButton('decorate', 'DECORATE'));
    function pageItems() {
      return (book.items || []).filter(function (it) { return it && String(it.page || it.pageId || '') === String(p.id); })
        .concat(Array.isArray(p.items) ? p.items : []);
    }
    function staticArt() {
      if (!PM.decor || !PM.decor.pageArt) return;
      var displayPage = { id: p.id, bg: spreadPaper(p), items: pageItems() };
      var art = PM.decor.pageArt(displayPage, { readOnly: true });
      if (!art) return;
      art.classList.add('j-item-layer');
      art.style.pointerEvents = 'none';
      pageDeco.appendChild(art);
      if (PM.decor.hydrateStatic) PM.decor.hydrateStatic(art, displayPage);
    }
    if (spread.mode === 'type') {
      var date = h('input', {
        type: 'text', class: 'j-spread-date-input mono', maxlength: '8', inputmode: 'numeric',
        placeholder: 'dd|mm|yy', 'aria-label': 'Date for page ' + (index + 1),
        'data-spread-field': 'date', 'data-page-index': String(index)
      });
      date.value = dateInputValue(p.date);
      var title = h('input', {
        type: 'text', class: 'j-spread-title', maxlength: '80', placeholder: 'Untitled entry',
        'aria-label': 'Title for page ' + (index + 1),
        'data-spread-field': 'title', 'data-page-index': String(index)
      });
      title.value = p.title || '';
      var text = h('textarea', {
        class: 'j-spread-text', rows: '8', wrap: 'soft', autocomplete: 'off',
        autocapitalize: 'off', spellcheck: 'false',
        'aria-label': 'Journal text for page ' + (index + 1),
        'data-spread-field': 'text', 'data-page-index': String(index)
      });
      text.value = p.text || '';
      page.appendChild(date);
      page.appendChild(title);
      page.appendChild(h('div', { class: 'j-red-rule', 'aria-hidden': 'true' }));
      page.appendChild(text);
      page.appendChild(pageDeco);
      staticArt();
      page.appendChild(hoverBar);
      page.addEventListener('pointerdown', function (e) {
        if (e.target.closest('input, textarea, button, .decor-host, .page-deco')) return;
        try { text.focus({ preventScroll: true }); } catch (err) { text.focus(); }
        spread.current = index;
        book.currentPage = index;
        page.classList.add('is-active');
      });
    } else {
      page.appendChild(h('div', { class: 'j-spread-static-title', text: p.title || 'Untitled entry' }));
      page.appendChild(h('div', { class: 'j-red-rule', 'aria-hidden': 'true' }));
      page.appendChild(h('div', { class: 'j-spread-text-static', text: p.text || '— blank page —' }));
      if (index !== spread.current) staticArt();
      var mount = h('div', { class: 'j-decor-mount', 'data-decor-host': 'true', 'data-page': String(index) }, pageDeco);
      page.appendChild(mount);
      page.appendChild(hoverBar);
    }
    return page;
  }
  function renderSpreadUi() {
    if (!spread || !book || !host()) return;
    stopDecor();
    var node = host();
    node.textContent = '';
    var shell = h('section', { class: 'j-spread' + (spread.visible ? '' : ' items-hidden') });
    var top = h('div', { class: 'j-spread-top' },
      h('button', {
        type: 'button', class: 'btn btn-ghost j-spread-back', text: '← SAVE AND BACK',
        onclick: saveAndBack
      }),
      h('span', { class: 'eyebrow', text: (book.title || 'JOURNAL').toUpperCase() }),
      spread.status = h('span', { class: 'mono j-save-status', text: 'Saved' })
    );
    shell.appendChild(top);

    var stage = h('div', { class: 'j-spread-stage' });
    var prev = h('button', {
      type: 'button', class: 'j-turn j-turn-prev', 'aria-label': 'Previous spread', text: '‹',
      onclick: function () { turnSpread(-1); }
    });
    prev.disabled = spread.current === 0;
    var pages = h('div', { class: 'j-spread-pages' });
    spreadPair().forEach(function (i) { pages.appendChild(spreadPageNode(i)); });
    var next = h('button', {
      type: 'button', class: 'j-turn j-turn-next', 'aria-label': 'Next spread', text: '›',
      onclick: function () { turnSpread(1); }
    });
    next.disabled = spread.current >= book.pages.length - 1;
    stage.appendChild(prev);
    stage.appendChild(pages);
    stage.appendChild(next);
    shell.appendChild(stage);

    var tabs = h('div', { class: 'j-spread-tabs', role: 'tablist', 'aria-label': 'Pages' });
    book.pages.forEach(function (p, i) {
      tabs.appendChild(h('button', {
        type: 'button', role: 'tab', class: 'j-spread-tab',
        'aria-selected': String(i === spread.current),
        text: pad(i + 1) + ' · ' + ((p.title || 'Untitled').slice(0, 16)),
        onclick: function () { goToPage(i); }
      }));
    });
    shell.appendChild(tabs);

    var paperSelect = h('select', { class: 'j-spread-paper', 'aria-label': 'Paper style', 'data-spread-paper': 'true' });
    [['plain', 'PLAIN'], ['ruled', 'RULED'], ['dotted', 'DOTTED'], ['quadrille', 'QUADRILLE'], ['aged', 'AGED']].forEach(function (pair) {
      var opt = h('option', { value: pair[0], text: pair[1] });
      if (pair[0] === spreadPaper(book.pages[spread.current])) opt.selected = true;
      paperSelect.appendChild(opt);
    });
    var toolbar = h('div', { class: 'j-spread-tools', role: 'group', 'aria-label': 'Spread tools' },
      h('button', {
        type: 'button', class: 'btn j-mode-btn' + (spread.mode === 'type' ? ' is-active' : ''),
        'aria-pressed': String(spread.mode === 'type'), text: 'TYPE',
        onclick: function () { switchSpreadMode('type'); }
      }),
      h('button', {
        type: 'button', class: 'btn j-mode-btn' + (spread.mode === 'decorate' ? ' is-active' : ''),
        'aria-pressed': String(spread.mode === 'decorate'), text: 'DECORATE',
        onclick: function () { switchSpreadMode('decorate'); }
      }),
      h('button', {
        type: 'button', class: 'btn', text: '+ NEW SPREAD',
        onclick: function () {
          book.pages.push(newPage());
          goToPage(book.pages.length - 1);
        }
      }),
      paperSelect,
      h('button', {
        type: 'button', class: 'btn j-visible-btn', 'aria-pressed': String(spread.visible),
        text: spread.visible ? 'ITEMS VISIBLE (H)' : 'ITEMS HIDDEN (H)',
        onclick: toggleSpreadItems
      })
    );
    shell.appendChild(toolbar);
    shell.appendChild(savedRail());
    node.appendChild(shell);

    if (spread.mode === 'decorate') mountSpreadDecor();
    spreadStatus(lastSaveInfo.ok ? 'Saved ' + saveClock() : 'ERROR: ' + lastSaveInfo.text);
  }
  function mountSpreadDecor() {
    var mount = host() && host().querySelector('[data-decor-host][data-page="' + spread.current + '"]');
    if (!mount || !PM.decor || !PM.decor.decorateHost) return;
    var layer = mount.querySelector('.page-deco') || mount;
    var real = book.pages[spread.current] || newPage();
    if (!Array.isArray(book.items)) book.items = [];
    if (!Array.isArray(real.items)) real.items = [];
    real.items.forEach(function (item) { if (item && !item.page) item.page = real.id; });
    var onPage = function (item) { return item && String(item.page || item.pageId || '') === String(real.id); };
    var proxy = {
      id: real.id, paper: spreadPaper(real), bg: spreadPaper(real),
      items: book.items.filter(onPage).concat(real.items.filter(onPage))
    };
    var otherItems = book.items.filter(function (item) { return !onPage(item); });
    decorHandle = PM.decor.decorateHost(proxy, mount, {
      tab: 'stickers', page: String(real.id), items: proxy.items,
      saveHook: function () {
        book.items = otherItems.concat(proxy.items);
        real.items = proxy.items.filter(function (item) { return item && String(item.page || item.pageId || '') === String(real.id); });
        scheduleSpreadSave();
      },
      onPaper: function (paper) {
        book.pages.forEach(function (p) { p.paper = paper; p.bg = paper; });
        scheduleSpreadSave();
      }
    });
    // The decorate host is a grid by default. Move only its canvas into the
    // page's absolutely-positioned .page-deco layer; the tray stays a sibling
    // so it cannot be clipped by the layer's overflow:hidden.
    if (decorHandle && decorHandle.canvas && layer !== decorHandle.canvas.parentNode) {
      layer.appendChild(decorHandle.canvas);
    }
  }
  function openSpread(index, mode) {
    if (!book) return;
    if (saveTimer || dirty) flushSpreadSave();
    clearAutosave();
    stopDecor();
    closePanels();
    if (!book.pages || !book.pages.length) book.pages.push(newPage());
    var target = clamp(typeof index === 'number' ? index : (Number(book.currentPage) || 0), 0, book.pages.length - 1);
    spread = { mode: mode === 'decorate' ? 'decorate' : 'type', current: target, visible: true, timer: null, status: null };
    view = 'write';
    pageIndex = target;
    currentPage = book.pages[target];
    book.currentPage = target;
    dirty = false;
    refs = {};
    setHeading('JOURNAL');
    if (roomActive()) {
      var st = stageClass();
      if (st) st.classList.add('is-type-mode');
      if (PM.room && PM.room.enterTyping) {
        PM.room.enterTyping({
          title: book.title,
          onExit: function (done) {
            if (done) flushSpreadSave();
            stopDecor();
            if (PM.room && PM.room.focusShelf) PM.room.focusShelf();
            renderShelf();
          }
        });
      }
    }
    syncRoomReading(book.title);
    renderSpreadUi();
    if (spread.mode === 'type') {
      window.setTimeout(function () {
        var field = host() && host().querySelector('[data-page-index="' + spread.current + '"][data-spread-field="text"]');
        if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } }
      }, 60);
    }
  }
  function goToPage(index) {
    if (!spread || !book) return;
    flushSpreadSave();
    spread.current = clamp(index, 0, book.pages.length - 1);
    book.currentPage = spread.current;
    pageIndex = spread.current;
    currentPage = book.pages[spread.current];
    renderSpreadUi();
    if (spread.mode === 'type') {
      var field = host() && host().querySelector('[data-page-index="' + spread.current + '"][data-spread-field="text"]');
      if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } }
    }
  }
  function turnSpread(dir) {
    if (!spread || !book) return;
    var step = compactSpread() ? dir : dir * 2;
    goToPage(spread.current + step);
  }
  function switchSpreadMode(mode) {
    if (!spread || spread.mode === mode) return;
    flushSpreadSave();
    spread.mode = mode === 'decorate' ? 'decorate' : 'type';
    renderSpreadUi();
  }
  function toggleSpreadItems() {
    if (!spread) return;
    spread.visible = !spread.visible;
    var shell = host() && host().querySelector('.j-spread');
    if (shell) shell.classList.toggle('items-hidden', !spread.visible);
    var btn = host() && host().querySelector('.j-visible-btn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(spread.visible));
      btn.textContent = spread.visible ? 'ITEMS VISIBLE (H)' : 'ITEMS HIDDEN (H)';
    }
  }
  function saveAndBack() {
    flushSpreadSave();
    stopDecor();
    if (roomActive() && PM.room && PM.room.isTyping && PM.room.isTyping()) {
      PM.room.exitTyping(true);
    } else {
      if (roomActive() && PM.room && PM.room.focusShelf) PM.room.focusShelf();
      renderShelf();
    }
  }
  function onSpreadInput(e) {
    var el = e.target;
    if (!spread || !book || !el || !el.getAttribute) return;
    var field = el.getAttribute('data-spread-field');
    if (!field) return;
    var idx = Number(el.getAttribute('data-page-index'));
    var p = book.pages[idx];
    if (!p) return;
    spread.current = idx;
    book.currentPage = idx;
    if (field === 'date') {
      var formatted = dateInputValue(el.value);
      if (formatted !== el.value) {
        var pos = el.selectionStart;
        el.value = formatted;
        try { el.setSelectionRange(pos, pos); } catch (err) { /* caret is optional */ }
      }
      p.date = formatted;
    } else if (field === 'title') p.title = el.value;
    else {
      p.text = el.value;
      flowSpreadText(el, idx);
    }
    scheduleSpreadSave();
    if (PM.sound && PM.sound.play) PM.sound.play('mechanism');
  }
  function onSpreadChange(e) {
    var el = e.target;
    if (!spread || !book || !el || !el.getAttribute || el.getAttribute('data-spread-paper') !== 'true') return;
    book.pages.forEach(function (p) { p.paper = el.value; p.bg = el.value; });
    Array.prototype.forEach.call(host().querySelectorAll('.j-spread-page'), function (node) {
      ['plain', 'ruled', 'dotted', 'quadrille', 'aged'].forEach(function (name) { node.classList.remove('paper-' + name); });
      node.classList.add('paper-' + el.value);
    });
    scheduleSpreadSave();
  }
  function flowSpreadText(textarea, idx) {
    if (!textarea || !book || spread.flowLock) return;
    var maxLines = compactSpread() ? 22 : 26;
    var lineHeight = parseFloat(getComputedStyle(textarea).lineHeight) || 24;
    if (textarea.scrollHeight <= textarea.clientHeight + 2) return;
    var value = String(textarea.value || '');
    var fontSize = parseFloat(getComputedStyle(textarea).fontSize) || 17;
    var cols = Math.max(24, Math.floor(textarea.clientWidth / (fontSize * 0.62)));
    var maxChars = cols * maxLines;
    if (value.length <= maxChars) return;
    var cut = value.lastIndexOf(' ', maxChars);
    if (cut < maxChars * 0.55) cut = maxChars;
    var head = value.slice(0, cut).replace(/\s+$/, '');
    var tail = value.slice(cut).replace(/^\s+/, '');
    if (!tail) return;
    spread.flowLock = true;
    book.pages[idx].text = head;
    var nextIdx = idx + 1;
    if (!book.pages[nextIdx]) book.pages.push(newPage());
    book.pages[nextIdx].text = tail + (book.pages[nextIdx].text ? '\n' + book.pages[nextIdx].text : '');
    spread.current = nextIdx;
    book.currentPage = nextIdx;
    renderSpreadUi();
    var next = host() && host().querySelector('[data-page-index="' + nextIdx + '"][data-spread-field="text"]');
    if (next) { try { next.focus({ preventScroll: true }); } catch (e) { next.focus(); } }
    spread.flowLock = false;
    if (PM.ui && PM.ui.toast) PM.ui.toast('Text flowed onto the next page.');
  }
  function onSpreadKeydown(e) {
    if (!spread || !host()) return;
    var typing = e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]');
    if (typing) return;
    var key = String(e.key || '').toLowerCase();
    if (key === 'h') { e.preventDefault(); toggleSpreadItems(); }
    else if (key === 'escape') { e.preventDefault(); saveAndBack(); }
  }
  function onSpreadResize() {
    if (!spread || !book || !host()) return;
    window.clearTimeout(spread.resizeTimer);
    spread.resizeTimer = window.setTimeout(function () {
      if (spread) renderSpreadUi();
    }, 160);
  }

  function inkFor(color) {
    var c = String(color || '').replace(/^#/, '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    if (!/^[0-9a-f]{6}$/i.test(c)) return '#0E0F12';
    var r = parseInt(c.slice(0, 2), 16), g = parseInt(c.slice(2, 4), 16), b = parseInt(c.slice(4, 6), 16);
    function lum(v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    }
    var L = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
    return L > 0.179 ? '#0E0F12' : '#F2EFE6';
  }
  function coverVars(b) {
    var accent = (b && b.accent) || 'var(--accent)';
    return { '--book-accent': accent, '--book-ink': (b && b.accentInk) || inkFor(accent) };
  }

  function closePanels() {
    if (PM.panels) PM.panels.closeAll();
  }
  function clearAutosave() {
    if (saveTimer) { window.clearTimeout(saveTimer); saveTimer = null; }
  }
  function setHeading(text) {
    var node = rootEl && rootEl.querySelector('#journal-title');
    if (node) node.textContent = text;
  }
  function revokeUrls() {
    Object.keys(thumbUrls).forEach(function (id) {
      try { URL.revokeObjectURL(thumbUrls[id]); } catch (e) { /* already gone */ }
    });
    thumbUrls = {};
  }
  function dataUrlFromBlob(blob) {
    return new Promise(function (resolve) {
      if (!blob) { resolve(''); return; }
      if (typeof blob === 'string') { resolve(blob.indexOf('data:') === 0 ? blob : ''); return; }
      try {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { resolve(''); };
        reader.readAsDataURL(blob);
      } catch (e) { resolve(''); }
    });
  }
  // One album reader for the whole Journal route. Album PNGs already have
  // transparent perforated edges; caching them as data URLs keeps them stable
  // in the single JSON journal store (no Blob objects are ever serialized).
  function getAlbumStamps() {
    if (albumStampCache) return albumStampCache;
    var reader = (PM.db && PM.db.allStamps) ? PM.db.allStamps : function () { return Promise.resolve([]); };
    albumStampCache = Promise.resolve().then(function () { return reader(); }).then(function (list) {
      return Promise.all((list || []).filter(Boolean).map(function (record) {
        var art = record.png || record.src || record.thumb || record.blob;
        return dataUrlFromBlob(art).then(function (dataURL) {
          return dataURL ? { id: String(record.id), dataURL: dataURL } : null;
        });
      }));
    }).then(function (list) {
      return list.filter(Boolean);
    }).catch(function () { return []; });
    return albumStampCache;
  }
  function onPageHide() {
    if (!book) return;
    if (view === 'write') syncPageFromForm();
    flushStoreSave();
  }
  function generatedStamp() {
    var fake = { dataset: { art: 'journal' }, getAttribute: function () { return ''; } };
    try {
      var made = window.fallback(fake);
      if (made) { made.className = 'j-stamp-fallback-art'; return made; }
    } catch (e) { /* art is optional */ }
    return h('span', { class: 'j-stamp-fallback mono', text: 'PM' });
  }
  function stampThumb(stamp, cls) {
    var blob = stamp && (stamp.png || stamp.src || stamp.thumb);
    if (!blob || typeof Blob === 'undefined' || !(blob instanceof Blob)) return generatedStamp();
    if (!thumbUrls[stamp.id]) {
      try { thumbUrls[stamp.id] = URL.createObjectURL(blob); } catch (e) { return generatedStamp(); }
    }
    var img = h('img', { class: cls || 'j-cover-stamp-img', src: thumbUrls[stamp.id], alt: '' });
    img.onerror = function () {
      var art = generatedStamp();
      if (this.parentNode) this.parentNode.replaceChild(art, this);
    };
    return img;
  }
  function coverStamp(b, cls) {
    var stamp = b && b.cover ? stampIndex[b.cover] : null;
    if (!stamp) return h('span', { class: 'j-cover-stamp-empty', 'aria-hidden': 'true', text: '✦' });
    return h('span', { class: 'j-cover-stamp' }, stampThumb(stamp, cls));
  }

  function newPage() {
    return {
      id: uid('pg'), date: todayLabel(), title: '', text: '', paper: 'plain',
      mood: '', weather: '', weatherIcon: '', items: [], bg: ''
    };
  }
  function defaultBook() {
    var texture = 'kraft';
    var roomType = roomTypeFor(texture);
    return {
      id: uid('book'), title: DEFAULT_BOOK_TITLE, cover: '', texture: texture,
      roomType: roomType ? roomType.id : '', capacity: roomType ? roomType.pages : PAGE_TARGET,
      accent: ACCENTS[0], accentInk: inkFor(ACCENTS[0]),
      createdAt: Date.now(), pages: [newPage()]
    };
  }
  function loadAll() {
    var token = ++loadSeq;
    var dbBooks = PM.db && PM.db.allBooks ? PM.db.allBooks() : Promise.resolve([]);
    var dbStamps = PM.db && PM.db.allStamps ? PM.db.allStamps() : Promise.resolve([]);
    return Promise.all([
      Promise.resolve(dbBooks).catch(function () { return []; }),
      Promise.resolve(dbStamps).catch(function () { return []; })
    ]).then(function (all) {
      if (!mounted || token !== loadSeq) return;
      var entries = loadJournalEntries(all[0] || []);
      books = entries.map(entryToBook).filter(Boolean).sort(function (a, b) {
        return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
      });
      stampIndex = {};
      (all[1] || []).forEach(function (s) { if (s && s.id) stampIndex[s.id] = s; });
      if (!books.length) {
        books.push(defaultBook());
        flushStoreSave();
      }
      renderShelf();
      renderStorageBar();
      if (roomActive() && PM.room.refreshBooks) PM.room.refreshBooks();
      if (roomActive() && PM.room.refreshStamps) PM.room.refreshStamps(rarestStamps(3));
    }).catch(function (error) {
      if (!mounted || token !== loadSeq) return;
      storageFailed = true;
      storageReason = reasonOf(error);
      warnStorage();
      if (!books.length) books.push(defaultBook());
      renderShelf();
      renderStorageBar();
    });
  }

  function selectedChip(row) {
    if (!row) return '';
    var on = row.querySelector('[aria-pressed="true"]');
    return on ? on.getAttribute('data-value') || '' : '';
  }
  function syncPageFromForm() {
    if (!currentPage || view !== 'write') return;
    if (refs.title) currentPage.title = refs.title.value;
    if (refs.text) currentPage.text = refs.text.value;
    if (refs.paperName) currentPage.paper = refs.paperName;
    if (refs.moodRow) currentPage.mood = moodId(selectedChip(refs.moodRow));
    if (refs.weatherRow) {
      currentPage.weather = selectedChip(refs.weatherRow);
      currentPage.weatherIcon = weatherIcon(currentPage.weather);
    }
  }
  function touch() {
    markUnsaved();
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(function () {
      saveTimer = null;
      flushStoreSave();
    }, 300);
  }
  function saveBook() {
    return flushStoreSave();
  }

  function chipRow(label, values, selected, onPick, labelFor) {
    var wrap = h('div', { class: 'j-chips', role: 'group', 'aria-label': label });
    values.forEach(function (value) {
      wrap.appendChild(h('button', {
        type: 'button', class: 'chip j-chip', 'data-value': value,
        'aria-pressed': String(selected === value),
        onclick: function () {
          Array.prototype.forEach.call(wrap.children, function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
          touch();
          if (typeof onPick === 'function') onPick(value);
        }
      }, labelFor ? labelFor(value) : value));
    });
    return h('div', { class: 'j-chip-row' }, h('span', { class: 'eyebrow', text: label }), wrap);
  }

  function moodChipRow(selected) {
    var id = moodId(selected || (PM.roomMood ? PM.roomMood.currentId() : 'sunny'));
    var wrap = h('div', { class: 'j-chips j-mood-chips', role: 'group', 'aria-label': 'Mood' });
    moodDefs().forEach(function (d) {
      var btn = h('button', {
        type: 'button', class: 'chip j-chip j-mood-chip', 'data-value': d.id,
        'aria-pressed': String(d.id === id), 'aria-label': d.name + ' mood',
        style: { '--chip-paper': d.paper, '--chip-ink': d.ink },
        onclick: function () {
          Array.prototype.forEach.call(wrap.children, function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
          if (currentPage) currentPage.mood = d.id;
          applyPaperTheme(refs.paper, refs.paperName || 'cream', d.id);
          if (PM.roomMood && PM.roomMood.set) PM.roomMood.set(d.id, { noSave: true });
          touch();
        }
      }, (d.icon || '·') + ' ' + d.name);
      wrap.appendChild(btn);
    });
    return h('div', { class: 'j-chip-row' }, h('span', { class: 'eyebrow', text: 'MOOD' }), wrap);
  }

  function onRoomMood(e) {
    if (view !== 'write' || !currentPage || !refs.moodRow) return;
    var id = e && e.detail && e.detail.id;
    if (!id) return;
    currentPage.mood = moodId(id);
    applyPaperTheme(refs.paper, refs.paperName || 'cream', currentPage.mood);
    Array.prototype.forEach.call(refs.moodRow.querySelectorAll('.j-mood-chip'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-value') === currentPage.mood));
    });
    touch();
  }

  function renderShelf() {
    if (!rootEl) return;
    clearAutosave();
    stopDecor();
    spread = null;
    closePanels();
    if (stageClass()) stageClass().classList.remove('is-type-mode');
    if (typingMode && roomActive() && PM.room && PM.room.isTyping && PM.room.isTyping()) PM.room.exitTyping(false);
    typingMode = false;
    view = 'shelf';
    book = null;
    currentPage = null;
    refs = {};
    setHeading('SHELF');
    if (roomActive() && PM.room.hideReading) PM.room.hideReading();
    var node = shelfHost(), content = host();
    if (!node) return;
    if (content && content !== node) content.innerHTML = '';
    node.innerHTML = '';
    var shelf = h('section', { class: 'j-shelf-wrap' });
    shelf.appendChild(h('div', { class: 'j-shelf-head' },
      h('span', { class: 'eyebrow', text: books.length + ' BOOK' + (books.length === 1 ? '' : 'S') + ' ON THE SHELF' }),
      h('p', { class: 'hand', text: '↳ bind one, then fill it a page at a time' })
    ));
    var grid = h('div', { class: 'j-shelf' });
    books.forEach(function (b) { grid.appendChild(bookSpine(b)); });
    grid.appendChild(h('button', {
      type: 'button', class: 'j-new-book', 'aria-label': 'Bind a new journal book',
      onclick: function () { newBookDialog(); }
    },
      h('span', { class: 'j-new-plus', 'aria-hidden': 'true', text: '+' }),
      h('strong', { text: 'NEW BOOK' }),
      h('small', { class: 'mono', text: 'bind your own' })
    ));
    shelf.appendChild(grid);
    shelf.appendChild(h('p', { class: 'j-shelf-foot mono', text: 'SEAL FIVE PAGES TO EARN THE BOOKBINDER MARK' }));
    node.appendChild(shelf);
    node.appendChild(savedRail());
  }

  function bookSpine(b) {
    var count = pageCount(b);
    var type = PM.roomBooks ? PM.roomBooks.typeForBook(b) : null;
    var capacity = (type && type.pages) || PAGE_TARGET;
    var pct = Math.min(100, count / capacity * 100);
    var card = h('div', {
      class: 'j-book j-texture-' + (b.texture || 'kraft'),
      style: coverVars(b),
      role: 'button', tabindex: '0',
      'aria-label': 'Open ' + (b.title || 'Untitled book') + ', ' + count + ' pages'
    });
    card.dataset.bookId = b.id;
    card.addEventListener('click', function (e) {
      if (e.target.closest('button')) return;
      openBook(b.id, true);
    });
    card.addEventListener('keydown', function (e) {
      if (e.target !== card || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      openBook(b.id, true);
    });
    card.appendChild(h('span', { class: 'j-book-tape', 'aria-hidden': 'true' }));
    card.appendChild(h('span', { class: 'j-book-title', text: b.title || 'Untitled' }));
    card.appendChild(coverStamp(b, 'j-cover-stamp-img'));
    card.appendChild(h('span', { class: 'j-book-meta mono', text: fmtCreated(b.createdAt) }));
    card.appendChild(h('span', {
      class: 'progress tiny j-book-progress', role: 'progressbar',
      'aria-label': (b.title || 'Book') + ' progress', 'aria-valuemin': '0',
      'aria-valuemax': String(capacity), 'aria-valuenow': String(Math.min(count, capacity))
    }, h('span', { class: 'progress-fill', style: { width: pct + '%' } })));
    card.appendChild(h('span', { class: 'j-book-count mono', text: count + ' / ' + capacity + ' PAGES' }));
    card.appendChild(h('div', { class: 'j-book-hover-actions' },
      h('button', {
        type: 'button', class: 'btn j-book-action', text: 'TYPE',
        onclick: function (e) { e.stopPropagation(); openBook(b.id, true); }
      }),
      h('button', {
        type: 'button', class: 'btn btn-primary j-book-action', text: 'DECORATE',
        onclick: function (e) { e.stopPropagation(); openBook(b.id, true); window.setTimeout(function () { if (spread) switchSpreadMode('decorate'); }, 0); }
      })
    ));
    return card;
  }

  function findBook(id) {
    for (var i = 0; i < books.length; i++) if (books[i] && books[i].id === id) return books[i];
    return null;
  }
  function openBook(id, instant) {
    var chosen = findBook(id);
    if (!chosen) return;
    book = chosen;
    currentPage = null;
    pageIndex = clamp(Number(chosen.currentPage) || 0, 0, Math.max(0, pageCount(chosen) - 1));
    var start = pageIndex;
    if (roomActive() && PM.room.is3D && PM.room.is3D() && !instant && PM.room.focusDesk) {
      if (PM.room.refreshBooks) PM.room.refreshBooks();
      PM.room.focusDesk(chosen.title);
      Promise.resolve(PM.room.pickBook(id)).then(function () {
        if (mounted && book === chosen) openSpread(start, 'type');
      });
      return;
    }
    openSpread(start, 'type');
  }
  function backToShelf() {
    if (spread) { saveAndBack(); return; }
    if (!roomActive()) { renderShelf(); return; }
    if (view === 'write') saveBook();
    if (PM.room.putBookBack) PM.room.putBookBack();
    renderShelf();
  }
  function beginNewBook() {
    // The bind panel is a DOM dialog in every room state. A 3D picker can look
    // empty under file://, so it is no longer part of this action.
    if (roomActive() && PM.room.hideBookTypes) PM.room.hideBookTypes();
    newBookDialog();
  }
  function updateTypingHud() {
    if (!roomActive() || !PM.room || !PM.room.setTypingHud) return;
    var words = (currentPage && currentPage.text || '').trim();
    var wc = words ? words.split(/\s+/).length : 0;
    var total = (book && book.pages) ? book.pages.length : 1;
    var idx = Math.min(pageIndex + 1, total);
    PM.room.setTypingHud({
      page: 'PAGE ' + pad(idx) + ' / ' + pad(total),
      words: wc + ' WORDS',
      save: (refs.status && refs.status.textContent) ? String(refs.status.textContent).toUpperCase() : (dirty ? 'UNSAVED…' : 'SAVED')
    });
  }
  function exitTypingMode(done) {
    typingMode = false;
    if (roomActive() && PM.room && PM.room.isTyping && PM.room.isTyping()) PM.room.exitTyping(!!done);
    if (stageClass()) stageClass().classList.remove('is-type-mode');
    if (done) { saveBook(); }
    renderAfterTyping();
  }
  function stageClass() { return rootEl && rootEl.querySelector('.room-stage'); }
  function renderAfterTyping() {
    if (roomActive() && PM.room && PM.room.focusShelf) PM.room.focusShelf();
    if (view === 'write') { saveBook(); openPages(pageIndex); }
    else renderShelf();
  }
  function enterTypingMode() {
    if (!book) {
      var recent = books[0];
      if (recent) { book = recent; pageIndex = Math.max(0, (book.pages || []).length - 1); }
      else { pendingTyping = true; beginNewBook(); return; }
    }
    if (!book.pages || !book.pages.length) book.pages.push(newPage());
    if (spread && spread.mode === 'type') {
      var field = host() && host().querySelector('[data-page-index="' + spread.current + '"][data-spread-field="text"]');
      if (field) { try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); } }
      return;
    }
    openSpread(clamp(pageIndex, 0, book.pages.length - 1), 'type');
  }
  function applyTypingModeUi() {
    var st = stageClass();
    if (st) st.classList.toggle('is-type-mode', !!typingMode);
    var page = rootEl && rootEl.querySelector('.journal-write');
    if (page) page.classList.toggle('is-typing-mode', !!typingMode);
    updateTypingHud();
  }
  function toggleTypingTray(open) {
    if (!roomActive() || !PM.room || !PM.room.getTypingTrayBody) return;
    var bodyEl = PM.room.getTypingTrayBody();
    if (!bodyEl) return;
    if (PM.room.setTypingTrayOpen) PM.room.setTypingTrayOpen(!!open);
    bodyEl.innerHTML = '';
    if (!open) return;

    var tab = 'stickers';
    var tabs = h('div', { class: 'room-typing-tray-tabs', role: 'tablist', 'aria-label': 'Insert type' });
    var content = h('div', { class: 'room-typing-tray-content' });
    bodyEl.appendChild(tabs);
    bodyEl.appendChild(content);

    function tabButton(value, label) {
      return h('button', {
        type: 'button', role: 'tab', class: 'btn btn-ghost', 'data-tab': value,
        'aria-selected': String(tab === value), text: label,
        onclick: function () { tab = value; render(); }
      });
    }
    tabs.appendChild(tabButton('stickers', '✦ STICKERS'));
    tabs.appendChild(tabButton('stamps', '◎ MY STAMPS'));
    tabs.appendChild(tabButton('emoji', '☺ EMOJI'));

    function renderStickers() {
      content.textContent = '';
      var builtins = (PM.stickers && PM.stickers.builtins) || [];
      content.appendChild(h('p', {
        class: 'room-typing-tray-note',
        text: builtins.length + ' BUILT IN · SCROLL FOR ALL · INSERTS AT CARET'
      }));
      var grid = h('div', { class: 'room-typing-tray-grid', role: 'group', 'aria-label': 'Sticker choices' });
      content.appendChild(grid);
      (PM.stickers ? PM.stickers.list() : Promise.resolve([])).then(function (items) {
        if (!bodyEl.contains(content)) return;
        (items || []).forEach(function (item) {
          var src = String((item && item.src) || '');
          if (!src) return;
          grid.appendChild(h('button', {
            type: 'button', class: 'sticker-choice', 'aria-label': 'Place ' + (item.name || 'sticker') + ' sticker',
            onclick: function () {
              if (PM.sound) PM.sound.play('pop');
              if (typeof refs.placeItem === 'function') refs.placeItem(src);
            }
          }, PM.stickers.node(src, 'sticker-swatch'),
            h('span', { class: 'sticker-choice-name', text: item.name || PM.stickers.nameOf(src) })));
        });
      }).catch(function () {
        grid.appendChild(h('p', { class: 'room-typing-tray-note', text: 'Stickers could not be listed.' }));
      });
    }
    function renderStamps() {
      content.textContent = '';
      content.appendChild(h('p', { class: 'room-typing-tray-note', text: 'MY STAMPS · INSERTS AT CARET' }));
      var grid = h('div', { class: 'room-typing-tray-grid room-typing-stamp-grid', role: 'group', 'aria-label': 'My stamps' });
      content.appendChild(grid);
      getAlbumStamps().then(function (list) {
        if (!bodyEl.contains(content)) return;
        if (!list.length) {
          grid.appendChild(h('p', { class: 'room-typing-tray-note', text: 'No stamps yet — make one in the ALBUM.' }));
          grid.appendChild(h('button', {
            type: 'button', class: 'btn btn-ghost', text: 'MAKE A STAMP',
            onclick: function () { window.location.hash = '#/studio'; }
          }));
          return;
        }
        var byId = PM.journal.stamps ? PM.journal.stamps() : {};
        list.forEach(function (entry) {
          var def = byId[entry.id] || {};
          var name = String((def.meta && def.meta.title) || def.title || def.label || 'Stamp');
          grid.appendChild(h('button', {
            type: 'button', class: 'sticker-choice', 'aria-label': 'Place ' + name + ' stamp',
            onclick: function () {
              if (PM.sound) PM.sound.play('seal');
              if (typeof refs.placeItem === 'function') {
                refs.placeItem(entry.dataURL, { type: 'stamp', stampId: entry.id, dataURL: entry.dataURL });
              }
            }
          }, h('img', { class: 'room-typing-stamp-img', src: entry.dataURL, alt: '' }),
            h('span', { class: 'sticker-choice-name', text: name })));
        });
      }).catch(function () {
        grid.appendChild(h('p', { class: 'room-typing-tray-note', text: 'Stamps could not be listed.' }));
      });
    }
    function renderEmoji() {
      content.textContent = '';
      var cats = (PM.panels && PM.panels.emojiCategories) ? PM.panels.emojiCategories() : {};
      var names = Object.keys(cats);
      var current = names[0] || '';
      var catRow = h('div', { class: 'room-type-emoji-cats', role: 'tablist', 'aria-label': 'Emoji categories' });
      var grid = h('div', { class: 'room-type-emoji-grid', role: 'group', 'aria-label': 'Emoji choices' });
      content.appendChild(h('p', { class: 'room-typing-tray-note', text: 'INSERTS EXACTLY AT THE CARET' }));
      content.appendChild(catRow);
      content.appendChild(grid);
      function showCat(cat) {
        current = cat;
        Array.prototype.forEach.call(catRow.children, function (b) {
          b.setAttribute('aria-selected', String(b.getAttribute('data-cat') === cat));
        });
        grid.textContent = '';
        (cats[cat] || []).forEach(function (glyph) {
          grid.appendChild(h('button', {
            type: 'button', class: 'emoji-btn', text: glyph,
            'aria-label': 'Insert emoji ' + glyph,
            onclick: function () {
              if (PM.sound) PM.sound.play('pop');
              if (refs.text) insertText(refs.text, glyph);
            }
          }));
        });
      }
      names.forEach(function (cat) {
        catRow.appendChild(h('button', {
          type: 'button', role: 'tab', class: 'btn btn-ghost', 'data-cat': cat,
          'aria-selected': String(cat === current), text: cat.toUpperCase(),
          onclick: function () { showCat(cat); }
        }));
      });
      if (current) showCat(current);
    }
    function render() {
      Array.prototype.forEach.call(tabs.children, function (b) {
        var on = b.getAttribute('data-tab') === tab;
        b.setAttribute('aria-selected', String(on));
        b.classList.toggle('btn-primary', on);
      });
      if (tab === 'emoji') renderEmoji();
      else if (tab === 'stamps') renderStamps();
      else renderStickers();
    }
    render();
  }

  function roomAction(name) {
    if (name === 'putback') { backToShelf(); return; }
    if (name === 'postcards') { openPostcards(); return; }
    if (name === 'typewriter') { enterTypingMode(); return; }
    if (name === 'newpage') {
      if (!book) { beginNewBook(); return; }
      var np = newPage();
      book.pages.splice((spread ? spread.current : pageIndex) + 1, 0, np);
      touch();
      if (spread) goToPage(spread.current + 1);
      else openSpread(pageIndex + 1, 'type');
      return;
    }
    if (!book) {
      PM.ui.toast('Bind or open a book first.', { type: 'warn' });
      return;
    }
    if (name === 'pages') openPages(0);
    else if (name === 'decorate') openSpread(spread ? spread.current : pageIndex, 'decorate');
    else if (name === 'bind' && PM.flipbook && PM.flipbook.open) PM.flipbook.open(book);
  }

  function openPostcards() {
    var received = Object.keys(stampIndex).map(function (id) { return stampIndex[id]; }).filter(function (s) {
      return s && (s.received || (s.meta && s.meta.received));
    });
    if (!received.length) {
      PM.ui.toast('Caveat: the corkboard is bare — unload a parcel at the depot first.', { type: 'warn', duration: 5200 });
      if (PM.roomMood && PM.roomMood.announce) PM.roomMood.announce('No postcards on the board yet.');
      return;
    }
    var body = h('div', { class: 'j-postcard-list' },
      h('p', { class: 'hand', text: '↳ ' + received.length + ' received ' + (received.length === 1 ? 'postcard' : 'postcards') + ' pinned here' })
    );
    received.slice(0, 6).forEach(function (s) {
      body.appendChild(h('div', { class: 'j-postcard-row' },
        h('span', { class: 'j-postcard-thumb' }, stampThumb(s, 'j-cover-stamp-img')),
        h('span', {},
          h('strong', { text: (s.meta && s.meta.title) || 'Received stamp' }),
          h('small', { class: 'mono', text: 'FROM ' + ((s.meta && s.meta.from) || 'SOMEONE') })
        )
      ));
    });
    if (received.length > 6) {
      body.appendChild(h('span', { class: 'mono', text: '+ ' + (received.length - 6) + ' MORE IN THE ALBUM' }));
    }
    return PM.ui.dialog({
      title: 'RECEIVED POST', body: body,
      actions: [{ label: 'Close', value: false }, { label: 'Open album', kind: 'primary', value: 'album' }]
    }).then(function (v) { if (v === 'album') window.location.hash = '#/album'; });
  }

  function newBookDialog(preferredTexture, fromRoomPicker) {
    var xp = PM.game.state().xp;
    var state = { title: '', texture: preferredTexture || 'kraft', accent: ACCENTS[0], cover: '' };
    var titleInput = h('input', {
      type: 'text', class: 'j-field', maxlength: '40', placeholder: 'Field notes',
      'aria-label': 'Book title', oninput: function () { state.title = this.value; }
    });

    var textureWrap = h('div', { class: 'j-option-row', role: 'group', 'aria-label': 'Cover texture' });
    function rankFor(cover) {
      if (fromRoomPicker) {
        var rt = roomTypeFor(cover.id);
        if (rt) return rt.minRank || 0;
      }
      return cover.minRank || 0;
    }
    (PM.config.journalCovers || []).forEach(function (cover) {
      var minRank = rankFor(cover);
      var unlocked = xp >= minRank;
      var btn = h('button', {
        type: 'button', class: 'j-texture-choice j-texture-' + cover.id,
        'data-value': cover.id, 'aria-pressed': String(state.texture === cover.id),
        disabled: !unlocked,
        'aria-label': cover.name + (unlocked ? '' : ', unlocks at ' + minRank + ' XP'),
        onclick: function () {
          state.texture = cover.id;
          Array.prototype.forEach.call(textureWrap.children, function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
        }
      },
        h('span', { class: 'j-texture-swatch', 'aria-hidden': 'true' }),
        h('span', { class: 'j-choice-name', text: cover.name }),
        unlocked ? null : h('small', { class: 'j-choice-lock mono', text: minRank + ' XP' })
      );
      textureWrap.appendChild(btn);
    });

    var accentWrap = h('div', { class: 'j-option-row', role: 'group', 'aria-label': 'Cover accent colour' });
    ACCENTS.forEach(function (color, i) {
      var btn = h('button', {
        type: 'button', class: 'j-accent-choice', 'data-value': color,
        'aria-label': 'Accent colour ' + (i + 1),
        'aria-pressed': String(state.accent === color),
        style: { '--swatch': color },
        onclick: function () {
          state.accent = color;
          Array.prototype.forEach.call(accentWrap.children, function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
        }
      }, h('span', { class: 'j-accent-swatch', 'aria-hidden': 'true' }));
      accentWrap.appendChild(btn);
    });

    var coverWrap = h('div', { class: 'j-option-row j-cover-picker', role: 'group', 'aria-label': 'Cover stamp from album' });
    function pickCover(el, id) {
      state.cover = id;
      Array.prototype.forEach.call(coverWrap.children, function (b) { b.setAttribute('aria-pressed', 'false'); });
      el.setAttribute('aria-pressed', 'true');
    }
    coverWrap.appendChild(h('button', {
      type: 'button', class: 'j-cover-choice', 'data-value': '', 'aria-pressed': 'true',
      onclick: function () { pickCover(this, ''); }
    }, h('span', { class: 'j-cover-stamp-empty', 'aria-hidden': 'true', text: '—' }),
      h('small', { class: 'mono', text: 'NO STAMP' })));
    Object.keys(stampIndex).sort().forEach(function (id) {
      var s = stampIndex[id];
      var btn = h('button', {
        type: 'button', class: 'j-cover-choice', 'data-value': id, 'aria-pressed': 'false',
        'aria-label': 'Use stamp ' + ((s.meta && s.meta.title) || 'Untitled') + ' on cover',
        onclick: function () { pickCover(this, id); }
      }, stampThumb(s, 'j-cover-stamp-img'),
        h('small', { class: 'mono', text: ((s.meta && s.meta.title) || 'STAMP').slice(0, 16) }));
      coverWrap.appendChild(btn);
    });

    var body = h('div', { class: 'j-bind-form' },
      h('label', { class: 'j-field-label' }, h('span', { class: 'eyebrow', text: 'TITLE' }), titleInput),
      h('div', { class: 'j-field-label' }, h('span', { class: 'eyebrow', text: 'COVER TEXTURE' }), textureWrap),
      h('div', { class: 'j-field-label' }, h('span', { class: 'eyebrow', text: 'ACCENT' }), accentWrap),
      h('div', { class: 'j-field-label' }, h('span', { class: 'eyebrow', text: 'COVER STAMP' }), coverWrap)
    );
    return PM.ui.dialog({
      title: 'CREATE A NEW BOOK', body: body,
      onOpen: function () { try { titleInput.focus(); } catch (e) { /* focus is optional */ } },
      actions: [{ label: 'Cancel', value: false }, { label: 'Create', kind: 'primary', value: true }]
    }).then(function (ok) {
      if (PM.room && PM.room.hideBookTypes) PM.room.hideBookTypes();
      if (!ok) {
        pendingTyping = false;
        if (roomActive() && PM.room.focusShelf) PM.room.focusShelf();
        return;
      }
      var chosen = textureWrap.querySelector('[aria-pressed="true"]');
      var texture = chosen ? chosen.getAttribute('data-value') : 'kraft';
      var def = null;
      (PM.config.journalCovers || []).forEach(function (c) { if (c.id === texture) def = c; });
      var minRank = def ? rankFor(def) : 0;
      if (def && xp < minRank) {
        PM.ui.toast('That cover unlocks at ' + minRank + ' XP.', { type: 'warn' });
        return;
      }
      var title = (titleInput.value || 'Field notes').trim().slice(0, 40) || 'Field notes';
      var roomType = roomTypeFor(texture);
      var nb = {
        id: uid('book'), title: title, cover: state.cover, texture: texture,
        roomType: roomType ? roomType.id : '', capacity: roomType ? roomType.pages : PAGE_TARGET,
        accent: state.accent, accentInk: inkFor(state.accent),
        createdAt: Date.now(), pages: [newPage()]
      };
      books.unshift(nb);
      book = nb;
      if (roomActive() && PM.room.refreshBooks) PM.room.refreshBooks();
      if (pendingTyping) { pendingTyping = false; typingMode = true; }
      var saved = flushStoreSave();
      if (!saved) PM.ui.toast('Book added, but the save failed — see the error above.', { type: 'warn' });
      openSpread(0, 'type');
    });
  }

  function typewriterArt() {
    var keys = '';
    for (var i = 0; i < 20; i++) {
      var x = 28 + (i % 10) * 27, y = 86 + Math.floor(i / 10) * 17;
      keys += '<rect x="' + x + '" y="' + y + '" width="21" height="12" fill="var(--surface)" stroke="var(--line)" shape-rendering="crispEdges"/>';
    }
    return h('div', { class: 'j-typewriter', 'aria-hidden': 'true', html:
      '<svg viewBox="0 0 320 132" preserveAspectRatio="xMidYMid meet">' +
        '<rect x="72" y="4" width="176" height="74" fill="var(--stamp-paper)" stroke="var(--line)" stroke-width="2"/>' +
        '<path d="M92 20h136M92 34h112M92 48h126" stroke="var(--j-soft)" stroke-width="2"/>' +
        '<rect class="j-carriage" x="26" y="64" width="268" height="14" fill="var(--accent)" shape-rendering="crispEdges"/>' +
        '<rect x="16" y="78" width="288" height="10" fill="var(--line)" shape-rendering="crispEdges"/>' +
        '<rect x="12" y="88" width="296" height="42" fill="var(--surface2)" stroke="var(--line)" stroke-width="2" shape-rendering="crispEdges"/>' +
        keys +
        '<circle cx="272" cy="108" r="7" fill="var(--accent2)"/>' +
      '</svg>'
    });
  }
  function updateWordCount() {
    if (!refs.count || !refs.text) return;
    var words = refs.text.value.trim() ? refs.text.value.trim().split(/\s+/) : [];
    refs.count.textContent = words.length + ' WORDS · 28 LINES';
    updateTypingHud();
  }
  function nudgeCarriage() {
    if (PM.ui.reducedMotion() || !refs.carriage) return;
    refs.carriage.classList.remove('is-typing', 'is-returning');
    void refs.carriage.offsetWidth;
    refs.carriage.classList.add('is-typing');
    if (nudgeTimer) window.clearTimeout(nudgeTimer);
    nudgeTimer = window.setTimeout(function () { refs.carriage.classList.remove('is-typing'); }, 110);
  }
  function inkStrike() {
    if (PM.ui.reducedMotion() || !refs.strike) return;
    var hit = h('span', { class: 'j-ink-hit', style: { left: (8 + Math.random() * 70) + '%' } });
    refs.strike.appendChild(hit);
    window.setTimeout(function () { if (hit.parentNode) hit.parentNode.removeChild(hit); }, 220);
  }
  function carriageReturn(lineIndex) {
    lastReturnLine = lineIndex;
    if (PM.sound) PM.sound.play('ding');
    if (PM.ui.reducedMotion() || !refs.carriage) return;
    refs.carriage.classList.add('is-returning');
    window.setTimeout(function () { if (refs.carriage) refs.carriage.classList.remove('is-returning'); }, 260);
  }

  var PAPERS = [
    { id: 'cream', label: 'CREAM' },
    { id: 'blueprint', label: 'BLUEPRINT' },
    { id: 'carbon', label: 'CARBON COPY' }
  ];
  var PAPER_STYLES = {
    cream: null,
    blueprint: { bg: '#17466F', ink: '#DCEEFF' },
    carbon: { bg: '#2B2A2A', ink: '#D8D3C5' }
  };
  function applyPaperTheme(node, id, mood) {
    if (!node) return;
    node.classList.remove('paper-cream', 'paper-blueprint', 'paper-carbon');
    node.classList.add('paper-' + id);
    var t = PAPER_STYLES[id];
    var d = moodDef(mood);
    node.style.setProperty('--paper-bg', t ? t.bg : (d.paper || '#F4EBCF'));
    node.style.setProperty('--paper-ink', t ? t.ink : (d.ink || '#252015'));
    node.style.setProperty('--j-soft', t ? t.ink : (d.ink || '#252015'));
  }
  function machine() {
    if (!roomActive() || !PM.room || !PM.room.machine) return null;
    return PM.room.machine();
  }
  function machineAction(name, value) {
    if (!roomActive() || !PM.room || !PM.room.machineAction) return false;
    return PM.room.machineAction(name, value);
  }
  function insertText(input, text) {
    if (!input || !text) return;
    PM.panels.insertAtCaret(input, String(text));
    try { input.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) { /* older browser */ }
    try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
  }
  // Stickers are dropped where the caret is, in paper percentages, so they
  // survive reloads and still sit near the line the writer was typing on.
  function caretPaperPosition() {
    var input = refs.text;
    var value = input ? String(input.value || '') : '';
    var pos = input && typeof input.selectionStart === 'number' ? input.selectionStart : value.length;
    var before = value.slice(0, pos);
    var lines = before.split('\n');
    var line = Math.max(0, lines.length - 1);
    var col = Array.from(lines[line] || '').length;
    var lineH = 24;
    try { lineH = parseFloat(getComputedStyle(input).lineHeight) || 24; } catch (e) { /* keep default */ }
    var wrap = 54;
    var wrapped = Math.floor(col / wrap);
    var colOnLine = col % wrap;
    var x = 10 + (colOnLine / Math.max(1, wrap - 1)) * 80;
    var y = 14 + ((line + wrapped) % 26) * 2.7;
    return { x: clamp(x, 6, 94), y: clamp(y, 8, 92) };
  }
  function mirrorLines(value, cols, rows) {
    var out = String(value || '').split('\n');
    var lines = [];
    out.forEach(function (line) {
      var chars = Array.from(line);
      if (!chars.length) { lines.push(''); return; }
      for (var i = 0; i < chars.length; i += cols) lines.push(chars.slice(i, i + cols).join(''));
    });
    if (lines.length > rows) lines = lines.slice(lines.length - rows);
    if (!lines.length) lines.push('');
    return lines;
  }

  function openWrite(index) {
    if (!book) return;
    openSpread(index, 'type');
    return;
    clearAutosave();
    closePanels();
    pageIndex = clamp(index, 0, book.pages.length - 1);
    currentPage = book.pages[pageIndex] || newPage();
    if (book.pages.indexOf(currentPage) === -1) book.pages.splice(pageIndex, 0, currentPage);
    view = 'write';
    dirty = false;
    lastReturnLine = -1;
    refs = {};
    var restored = moodId(currentPage.mood || (PM.roomMood ? PM.roomMood.currentId() : 'sunny'));
    if (PM.roomMood && PM.roomMood.unlocked && !PM.roomMood.unlocked(restored)) {
      restored = PM.roomMood.currentId();
    }
    currentPage.mood = restored;
    currentPage.weatherIcon = weatherIcon(currentPage.weather);
    if (PM.roomMood && PM.roomMood.set) PM.roomMood.set(restored, { noSave: true });
    setHeading('WRITE');
    var node = host();
    if (!node) return;
    node.innerHTML = '';

    var page = h('section', { class: 'journal-write' });
    var machineArt = typewriterArt();
    machineArt.removeAttribute('aria-hidden');
    machineArt.setAttribute('role', 'button');
    machineArt.setAttribute('tabindex', '0');
    machineArt.setAttribute('aria-label', 'Open the typewriter');
    function openTypewriter() {
      if (PM.sound) PM.sound.play('click');
      if (typingMode || !roomActive()) focusType();
      else enterTypingMode();
    }
    machineArt.addEventListener('click', openTypewriter);
    machineArt.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openTypewriter(); }
    });
    page.appendChild(machineArt);
    refs.carriage = machineArt.querySelector('.j-carriage');
    page.appendChild(h('div', { class: 'j-write-bar' },
      h('button', { type: 'button', class: 'btn btn-ghost', text: '← PAGES', onclick: function () { saveBook(); openPages(pageIndex); } }),
      h('span', { class: 'eyebrow', text: book.title.toUpperCase() }),
      refs.status = h('span', { class: 'mono j-save-status', text: 'saved' })
    ));

    var paper = h('div', { class: 'journal-paper j-write-page', style: moodPaperStyle(restored) });
    refs.paper = paper;
    refs.date = h('span', { class: 'j-date mono', text: displayDate(currentPage.date) });
    refs.pageNo = h('span', { class: 'mono j-page-no', text: 'PAGE ' + pad(pageIndex + 1) + ' / ' + pad(book.pages.length) });
    paper.appendChild(h('div', { class: 'j-paper-meta' }, refs.date, refs.pageNo));
    refs.title = h('input', {
      type: 'text', class: 'j-title', maxlength: '80', placeholder: 'Untitled entry',
      'aria-label': 'Entry title', oninput: touch
    });
    refs.title.value = currentPage.title || '';
    paper.appendChild(refs.title);
    paper.appendChild(h('div', { class: 'j-red-rule', 'aria-hidden': 'true' }));
    refs.itemsLayer = h('div', { class: 'j-item-layer', 'aria-label': 'Stickers on this page' });

    // M5: a physically hidden input keeps the OS keyboard and IME alive while
    // the visible sheet is a pixel-perfect mirror of the 3D paper texture.
    var paperName = (PM.typewriter3d && PM.typewriter3d.THEMES && PM.typewriter3d.THEMES[currentPage.paper])
      ? currentPage.paper : 'cream';
    currentPage.paper = paperName;
    refs.paperName = paperName;
    paper.classList.add('paper-' + paperName);
    var autoReturn = true, machineSound = true, machineMode = 'write', exploded = false;
    var history = [currentPage.text || ''], historyIndex = 0, lastValue = currentPage.text || '';
    var historyTimer = null, srTimer = null, virtualShift = false;

    refs.text = h('textarea', {
      class: 'j-type-input', rows: '1', wrap: 'soft', autocomplete: 'off', autocapitalize: 'off',
      spellcheck: 'false', 'aria-label': 'Typewriter keyboard — type your entry here',
      'aria-describedby': 'j-type-help'
    });
    refs.text.value = lastValue;
    refs.mirror = h('div', { class: 'j-typed-mirror', 'aria-hidden': 'true' },
      h('pre', { class: 'j-typed-lines' }), h('span', { class: 'j-typed-caret' }));
    refs.srMirror = h('div', { class: 'room-sr-status-live', role: 'status', 'aria-live': 'polite' });
    refs.readText = h('pre', { class: 'j-read-text' });
    refs.readPanel = h('div', { class: 'j-read-panel', hidden: true, role: 'region', 'aria-label': 'Read this entry' },
      h('div', { class: 'j-read-head mono' }, h('strong', { text: 'READ SHEET' }),
        h('button', {
          type: 'button', class: 'btn btn-ghost j-read-close', text: 'CLOSE',
          onclick: function () { refs.readPanel.hidden = true; if (refs.readBtn) refs.readBtn.setAttribute('aria-expanded', 'false'); focusType(); }
        })),
      refs.readText,
      h('p', { class: 'hand', text: '↳ exact text, including accents and emoji' }));

    function escHtml(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function renderMirror(value) {
      var pre = refs.mirror && refs.mirror.querySelector('.j-typed-lines');
      if (pre) {
        var lines = mirrorLines(value, 54, 28);
        var safe = escHtml(lines.join('\n'));
        pre.innerHTML = safe + '<span class="j-caret-blink" aria-hidden="true">▌</span>';
      }
      if (refs.readText && !refs.readPanel.hidden) refs.readText.textContent = value || '— blank sheet —';
    }
    function announceTyped(value) {
      if (srTimer) window.clearTimeout(srTimer);
      srTimer = window.setTimeout(function () {
        if (refs.srMirror) refs.srMirror.textContent = 'Sheet now reads: ' + String(value || '').slice(-180);
      }, 420);
    }
    function driveMachine(next) {
      var m = machine();
      if (!m || typeof m.enqueue !== 'function') return;
      var before = Array.from(lastValue), after = Array.from(next), i = 0;
      while (i < before.length && i < after.length && before[i] === after[i]) i++;
      var removed = before.length - i, added = after.slice(i), budget = 64;
      for (var r = 0; r < removed && budget > 0; r++, budget--) m.enqueue({ type: 'backspace' });
      for (var a = 0; a < added.length && budget > 0; a++, budget--) {
        m.enqueue(added[a] === '\n' ? { type: 'newline' } : { type: 'char', ch: added[a] });
      }
      if (removed || added.length) nudgeCarriage();
    }
    function wrappedLineCount(value) { return mirrorLines(value, 54, 999).length; }
    function splitAtWrap(value, maxLines) {
      var out = String(value || '').split('\n');
      var lines = [], charCount = 0, lineMap = [];
      out.forEach(function (line, li) {
        var chars = Array.from(line);
        if (!chars.length) { lines.push({ text: '', src: li, start: charCount }); charCount += 1; return; }
        for (var i = 0; i < chars.length; i += 54) {
          lines.push({ text: chars.slice(i, i + 54).join(''), src: li, start: charCount + i });
        }
        charCount += line.length + 1;
      });
      if (lines.length <= maxLines) return null;
      // Split at maxLines boundary - approximate by joining original with newlines preserved.
      var keep = lines.slice(0, maxLines);
      var rest = lines.slice(maxLines);
      // Reconstruct: easier to split by char count in original string.
      var cut = keep.reduce(function (n, l, i) { return n + Array.from(l.text).length + (i < keep.length - 1 ? 1 : 0); }, 0);
      // Better: walk original string producing wrapped lines until maxLines.
      var orig = String(value || '');
      var arr = Array.from(orig);
      var line = 0, col = 0, cutIdx = arr.length;
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] === '\n') { line++; col = 0; if (line >= maxLines) { cutIdx = i + 1; break; } }
        else { col++; if (col > 54) { line++; col = 1; if (line >= maxLines) { cutIdx = i; break; } } }
      }
      if (cutIdx >= arr.length) return null;
      return { head: arr.slice(0, cutIdx).join(''), tail: arr.slice(cutIdx).join('').replace(/^\n/, '') };
    }
    function checkPageOverflow(value) {
      if (!book || !currentPage) return value;
      if (wrappedLineCount(value) <= 28) return value;
      var parts = splitAtWrap(value, 28);
      if (!parts || !parts.tail) return value;
      currentPage.text = parts.head;
      var np = newPage();
      np.mood = currentPage.mood;
      np.weather = currentPage.weather;
      np.weatherIcon = currentPage.weatherIcon;
      np.paper = currentPage.paper || refs.paperName || 'cream';
      np.text = parts.tail;
      book.pages.splice(pageIndex + 1, 0, np);
      saveBook();
      pageIndex = pageIndex + 1;
      currentPage = np;
      if (refs.title) refs.title.value = np.title || '';
      if (refs.text) refs.text.value = np.text;
      lastValue = np.text;
      renderMirror(np.text);
      if (refs.pageNo) refs.pageNo.textContent = 'PAGE ' + pad(pageIndex + 1) + ' / ' + pad(book.pages.length);
      if (refs.date) refs.date.textContent = displayDate(np.date);
      if (refs.paperName) refs.paperName = np.paper;
      applyPaperTheme(refs.paper, np.paper || 'cream', np.mood);
      renderItems();
      updateWordCount();
      updateTypingHud();
      if (PM.sound) PM.sound.play('page');
      return np.text;
    }
    function syncText(value, fromInput) {
      value = String(value || '');
      if (fromInput) value = checkPageOverflow(value);
      if (!fromInput && refs.text.value !== value) refs.text.value = value;
      currentPage.text = value;
      driveMachine(value);
      lastValue = value;
      renderMirror(value);
      updateWordCount();
      inkStrike();
      touch();
      announceTyped(value);
    }
    function updateHistoryButtons() {
      if (refs.undoBtn) refs.undoBtn.disabled = historyIndex <= 0;
      if (refs.redoBtn) refs.redoBtn.disabled = historyIndex >= history.length - 1;
    }
    function snapshot(value) {
      if (history[historyIndex] === value) return;
      history = history.slice(0, historyIndex + 1);
      history.push(value);
      if (history.length > 120) history.shift();
      historyIndex = history.length - 1;
      updateHistoryButtons();
    }
    function queueSnapshot(value) {
      if (historyTimer) window.clearTimeout(historyTimer);
      historyTimer = window.setTimeout(function () { historyTimer = null; snapshot(value); }, 320);
    }
    function flushHistory() {
      if (!historyTimer) return;
      window.clearTimeout(historyTimer); historyTimer = null; snapshot(lastValue);
    }
    function stepHistory(dir) {
      flushHistory();
      var next = clamp(historyIndex + dir, 0, history.length - 1);
      if (next === historyIndex) return;
      historyIndex = next;
      syncText(history[historyIndex], false);
      updateHistoryButtons();
    }
    function focusType() {
      try { refs.text.focus({ preventScroll: true }); } catch (e) { refs.text.focus(); }
    }
    function backspaceAtCaret() {
      var v = refs.text.value, s = refs.text.selectionStart, e = refs.text.selectionEnd;
      if (s === e && s > 0) s--;
      refs.text.setRangeText('', s, e, 'start');
      syncText(refs.text.value, true); queueSnapshot(refs.text.value);
      focusType();
    }
    function copySheet() {
      var text = currentPage.text || refs.text.value;
      var done = function (ok) { PM.ui.toast(ok ? 'Sheet copied.' : 'Copy unavailable here.', { type: ok ? 'info' : 'warn' }); focusType(); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      } else {
        var tmp = document.createElement('textarea'); tmp.value = text;
        tmp.style.position = 'fixed'; tmp.style.opacity = '0'; document.body.appendChild(tmp);
        tmp.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        if (tmp.parentNode) tmp.parentNode.removeChild(tmp);
        done(ok);
      }
    }

    refs.text.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === 'z') {
        e.preventDefault(); stepHistory(e.shiftKey ? 1 : -1); return;
      }
      if (e.key === 'Enter') {
        e.preventDefault(); insertText(refs.text, '\n'); carriageReturn(-1);
        machineAction('carriageReturn'); if (PM.sound) PM.sound.play('mechanism'); return;
      }
      if (e.key === 'Backspace') {
        e.preventDefault(); backspaceAtCaret(); nudgeCarriage();
        machineAction('backspace'); if (PM.sound) PM.sound.play('mechanism'); return;
      }
      if (e.key === 'Shift') { virtualShift = true; machineAction('setShift', true); return; }
      if (e.key.length === 1) {
        nudgeCarriage();
        if (PM.sound) PM.sound.play('mechanism');
        var before = refs.text.value.slice(0, refs.text.selectionStart);
        var lines = before.split('\n'), line = lines.length - 1;
        if (Array.from(lines[line]).length >= 54 && lastReturnLine !== line) {
          carriageReturn(line); machineAction('bell');
        }
      }
    });
    refs.text.addEventListener('keyup', function (e) { if (e.key === 'Shift') { virtualShift = false; machineAction('setShift', false); } });
    refs.text.addEventListener('input', function () { syncText(refs.text.value, true); queueSnapshot(refs.text.value); });
    refs.text.addEventListener('compositionend', function () { syncText(refs.text.value, true); queueSnapshot(refs.text.value); });
    paper.appendChild(refs.text);
    paper.appendChild(refs.mirror);
    paper.appendChild(refs.srMirror);
    paper.appendChild(refs.readPanel);
    paper.appendChild(h('p', { id: 'j-type-help', class: 'room-sr-status', text: 'Type with the physical or on-screen keyboard. Accents and emoji are kept exactly as typed.' }));
    paper.appendChild(refs.itemsLayer);
    refs.strike = h('div', { class: 'j-strike', 'aria-hidden': 'true' });
    paper.appendChild(refs.strike);
    paper.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button, input, .j-read-panel')) return;
      if (typingMode && view === 'write' && PM.room && PM.room.isTyping && PM.room.isTyping()) focusType();
      else if (roomActive()) enterTypingMode();
      else focusType();
    });

    refs.moodRow = moodChipRow(currentPage.mood);
    refs.weatherRow = chipRow('WEATHER', WEATHER, currentPage.weather, function (v) {
      currentPage.weatherIcon = weatherIcon(v);
    }, function (v) { return weatherIcon(v) + ' ' + v; });
    applyPaperTint(currentPage.mood);
    applyPaperTheme(paper, paperName, restored);
    refs.count = h('span', { class: 'mono j-word-count', text: '0 WORDS · 28 LINES' });

    function placeItem(src, opts) {
      opts = opts || {};
      var items = Array.isArray(currentPage.items) ? currentPage.items : (currentPage.items = []);
      if (items.length >= 12) {
        PM.ui.toast('Twelve items is the limit for one page.', { type: 'warn' });
        return;
      }
      var id = String(src || '');
      if (!id) return;
      var pos = caretPaperPosition();
      var n = items.length;
      var type = opts.type === 'stamp' ? 'stamp' : 'sticker';
      var item = {
        id: uid('item'), src: id, ref: type === 'stamp' ? 'stamp:' + (opts.stampId || id) : id,
        type: type, kind: type, page: currentPage.id,
        x: pos.x, y: pos.y, scale: 1,
        rot: Math.round(Math.random() * 30 - 15), z: n + 1
      };
      if (type === 'stamp') {
        item.stampId = String(opts.stampId || '');
        item.dataURL = String(opts.dataURL || id);
        item.thumb = item.dataURL;
      }
      items.push(item);
      touch();
      renderItems();
      if (PM.sound) PM.sound.play(type === 'stamp' ? 'seal' : 'pop');
      if (refs.text) { try { refs.text.focus({ preventScroll: true }); } catch (e) { refs.text.focus(); } }
    }
    refs.placeItem = placeItem;
    function renderItems() {
      if (!refs.itemsLayer) return;
      refs.itemsLayer.innerHTML = '';
      var items = Array.isArray(currentPage.items) ? currentPage.items : [];
      items.forEach(function (item, index) {
        if (!item) return;
        var id = String(item.id || item.src || '');
        if (!id) return;
        item.id = id;
        item.src = id;
        var isStamp = item.type === 'stamp' || item.stampId || String(item.ref || '').indexOf('stamp:') === 0;
        var art;
        if (isStamp) {
          var stampSrc = String(item.dataURL || item.thumb || '');
          if (!stampSrc && item.stampId && stampIndex[item.stampId]) stampSrc = blobUrl(stampIndex[item.stampId]);
          art = h('img', { class: 'j-item-art j-stamp-art', src: stampSrc, alt: '' });
          if (!stampSrc) art = generatedStamp();
        } else {
          art = PM.stickers.node(id, 'j-item-art');
        }
        var el = h('div', {
          class: 'j-item' + (isStamp ? ' is-stamp' : ''), 'data-index': String(index), role: 'group',
          'aria-label': isStamp ? 'Stamp on this page' : (PM.stickers.nameOf(id) + ' sticker'),
          style: {
            left: clamp(Number(item.x) || 50, 3, 97) + '%',
            top: clamp(Number(item.y) || 50, 4, 96) + '%',
            zIndex: Number(item.z) || index + 1,
            '--sx': clamp(Number(item.scale) || 1, .5, 3),
            '--rot': (Number(item.rot) || 0) + 'deg'
          }
        }, art);
        el.appendChild(h('button', {
          type: 'button', class: 'j-item-del', 'aria-label': 'Remove sticker', text: '×',
          onclick: function (e) {
            e.stopPropagation();
            items.splice(index, 1);
            touch(); renderItems();
          }
        }));
        el.addEventListener('pointerdown', function (e) {
          if (e.target.closest('.j-item-del')) return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          try { el.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
          var r = refs.itemsLayer.getBoundingClientRect();
          var sx = e.clientX, sy = e.clientY;
          var ox = Number(item.x) || 50, oy = Number(item.y) || 50;
          function move(ev) {
            ev.preventDefault();
            item.x = clamp(ox + (ev.clientX - sx) / Math.max(1, r.width) * 100, 3, 97);
            item.y = clamp(oy + (ev.clientY - sy) / Math.max(1, r.height) * 100, 4, 96);
            el.style.left = item.x + '%';
            el.style.top = item.y + '%';
            touch();
          }
          function up(ev) {
            el.removeEventListener('pointermove', move);
            el.removeEventListener('pointerup', up);
            el.removeEventListener('pointercancel', up);
            try { el.releasePointerCapture(ev.pointerId); } catch (err) { /* already released */ }
          }
          el.addEventListener('pointermove', move, { passive: false });
          el.addEventListener('pointerup', up);
          el.addEventListener('pointercancel', up);
        });
        refs.itemsLayer.appendChild(el);
      });
    }

    var tools = h('div', { class: 'j-tools' },
      h('button', {
        type: 'button', class: 'btn j-tool', 'aria-label': 'Insert emoji', text: '☺ EMOJI',
        onclick: function () {
          var anchor = this;
          PM.panels.emoji({
            anchor: anchor, returnFocus: refs.text,
            onPick: function (glyph) { insertText(refs.text, glyph); }
          });
        }
      }),
      h('button', {
        type: 'button', class: 'btn j-tool', 'aria-label': 'Place a sticker', text: '✦ STICKER',
        onclick: function () { PM.panels.stickers({ anchor: this, returnFocus: this, onPick: placeItem }); }
      }),
      h('button', {
        type: 'button', class: 'btn j-tool', text: 'NEXT PAGE →',
        onclick: function () {
          var np = newPage();
          book.pages.splice(pageIndex + 1, 0, np);
          saveBook();
          openWrite(pageIndex + 1);
        }
      })
    );

    var prompt = h('div', { class: 'j-prompt-row' },
      h('p', { class: 'hand', text: '↳ today: ' + PM.game.dailyPrompt() }),
      h('button', {
        type: 'button', class: 'btn btn-ghost j-prompt-btn', text: 'USE PROMPT',
        onclick: function () {
          if (!refs.text.value.trim()) insertText(refs.text, PM.game.dailyPrompt() + '. ');
          else focusType();
        }
      })
    );

    // The sheet feed is the first step of the ritual; it also re-syncs the 3D
    // carriage when a page is reopened.
    var feed = h('div', { class: 'j-sheet-feed' },
      h('span', { class: 'hand', text: '↳ roll a fresh sheet into the platen' }),
      h('button', {
        type: 'button', class: 'btn j-feed-btn', text: 'ROLL IN A SHEET',
        onclick: function () {
          paper.classList.remove('is-feeding');
          void paper.offsetWidth;
          paper.classList.add('is-feeding');
          if (PM.sound) PM.sound.play('carriage');
          machineAction('carriageReturn');
          focusType();
        }
      })
    );

    // --- control desk -------------------------------------------------------
    refs.undoBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', text: '↶ UNDO', 'aria-label': 'Undo typing',
      onclick: function () { stepHistory(-1); }
    });
    refs.redoBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', text: '↷ REDO', 'aria-label': 'Redo typing',
      onclick: function () { stepHistory(1); }
    });
    refs.readBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', text: 'READ', 'aria-expanded': 'false',
      'aria-label': 'Read the whole sheet',
      onclick: function () {
        var open = refs.readPanel.hidden;
        refs.readPanel.hidden = !open;
        this.setAttribute('aria-expanded', String(open));
        if (open) { refs.readText.textContent = currentPage.text || '— blank sheet —'; refs.readPanel.scrollIntoView({ block: 'nearest' }); }
        focusType();
      }
    });
    var copyBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', text: 'COPY', 'aria-label': 'Copy sheet text', onclick: copySheet
    });
    var clearBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', text: 'CLEAR', 'aria-label': 'Clear this sheet',
      onclick: function () { flushHistory(); syncText('', false); snapshot(''); focusType(); }
    });

    var paperRow = h('div', { class: 'j-desk-group', role: 'group', 'aria-label': 'Paper theme' },
      h('span', { class: 'eyebrow', text: 'PAPER' }));
    PAPERS.forEach(function (p) {
      paperRow.appendChild(h('button', {
        type: 'button', class: 'btn j-desk-btn j-paper-btn', 'data-value': p.id,
        'aria-pressed': String(p.id === paperName), text: p.label,
        onclick: function () {
          refs.paperName = p.id;
          currentPage.paper = p.id;
          applyPaperTheme(paper, p.id, currentPage.mood);
          Array.prototype.forEach.call(paperRow.querySelectorAll('.j-paper-btn'), function (b) {
            b.setAttribute('aria-pressed', String(b === this));
          }, this);
          machineAction('setPaper', p.id);
          if (PM.sound) PM.sound.play('page');
          touch(); focusType();
        }
      }));
    });

    var autoBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', 'aria-pressed': 'true', text: 'AUTO RETURN ON',
      onclick: function () {
        autoReturn = !autoReturn;
        this.setAttribute('aria-pressed', String(autoReturn));
        this.textContent = 'AUTO RETURN ' + (autoReturn ? 'ON' : 'OFF');
        machineAction('setAutoReturn', autoReturn);
        focusType();
      }
    });
    var soundBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', 'aria-pressed': 'true', text: 'MECHANISM SOUND ON',
      onclick: function () {
        machineSound = !machineSound;
        this.setAttribute('aria-pressed', String(machineSound));
        this.textContent = 'MECHANISM SOUND ' + (machineSound ? 'ON' : 'OFF');
        machineAction('setSound', machineSound);
        focusType();
      }
    });

    var modeRow = h('div', { class: 'j-desk-group', role: 'group', 'aria-label': 'Machine view' },
      h('span', { class: 'eyebrow', text: 'VIEW' }));
    refs.modeButtons = [];
    [['write', 'WRITE'], ['mechanism', 'MECHANISM'], ['explode', 'EXPLODE']].forEach(function (pair) {
      var btn = h('button', {
        type: 'button', class: 'btn j-desk-btn', 'aria-pressed': String(pair[0] === 'write'), text: pair[1],
        onclick: function () {
          machineMode = pair[0];
          exploded = machineMode === 'explode';
          if (PM.room && PM.room.setMachineMode) PM.room.setMachineMode(exploded ? 'mechanism' : 'write', exploded);
          else machineAction('setMode', exploded ? 'mechanism' : 'write');
          machineAction('setExploded', exploded);
          refs.modeButtons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === this)); }, this);
          if (PM.sound) PM.sound.play('mechanism');
          focusType();
        }
      });
      refs.modeButtons.push(btn); modeRow.appendChild(btn);
    });

    // Compact on-screen keyboard: always present on touch screens, opt-in on
    // desktop. Every key routes through the same hidden input as typing.
    refs.vkeyWrap = h('div', { class: 'j-vkey', 'aria-label': 'On-screen typewriter keys' });
    function vkButton(label, fn, cls) {
      return h('button', {
        type: 'button', class: 'btn j-vk' + (cls ? ' ' + cls : ''), text: label,
        'aria-label': label === 'BACK' ? 'Backspace' : 'Type ' + label.toLowerCase(),
        onclick: function () { fn(this); }
      });
    }
    [['1234567890'], ['QWERTYUIOP'], ['ASDFGHJKL'], ['ZXCVBNM']].forEach(function (row) {
      var line = h('div', { class: 'j-vk-row' });
      row[0].split('').forEach(function (ch) {
        line.appendChild(vkButton(ch, function () { insertText(refs.text, virtualShift ? ch : ch.toLowerCase()); }));
      });
      refs.vkeyWrap.appendChild(line);
    });
    var special = h('div', { class: 'j-vk-row j-vk-special' },
      vkButton('SHIFT', function (btn) {
        virtualShift = !virtualShift;
        btn.setAttribute('aria-pressed', String(virtualShift));
        machineAction('setShift', virtualShift);
        focusType();
      }),
      vkButton('SPACE', function () { insertText(refs.text, ' '); }),
      vkButton('ENTER', function () { insertText(refs.text, '\n'); carriageReturn(-1); machineAction('carriageReturn'); }),
      vkButton('BACK', backspaceAtCaret)
    );
    refs.vkeyWrap.appendChild(special);
    var vkeyBtn = h('button', {
      type: 'button', class: 'btn j-desk-btn', text: '⌨ KEYS', 'aria-expanded': 'false',
      'aria-label': 'Show on-screen keyboard',
      onclick: function () {
        var open = !refs.vkeyWrap.classList.contains('is-open');
        refs.vkeyWrap.classList.toggle('is-open', open);
        this.setAttribute('aria-expanded', String(open));
        if (open) focusType();
      }
    });

    var desk = h('div', { class: 'j-machine-desk', role: 'group', 'aria-label': 'Typewriter control desk' },
      h('div', { class: 'j-desk-row' }, refs.undoBtn, refs.redoBtn, refs.readBtn, copyBtn, clearBtn, vkeyBtn),
      paperRow,
      h('div', { class: 'j-desk-row' }, autoBtn, soundBtn),
      modeRow,
      refs.vkeyWrap
    );

    var done = h('button', {
      type: 'button', class: 'btn btn-primary j-done', 'data-sound': 'file', text: 'FILE SHEET ✓',
      'aria-label': 'File this sheet and continue',
      onclick: function () { if (PM.sound) PM.sound.play('file'); doneEntry(); }
    });

    page.appendChild(paper);
    page.appendChild(feed);
    page.appendChild(h('div', { class: 'j-write-options' }, refs.moodRow, refs.weatherRow));
    page.appendChild(prompt);
    page.appendChild(desk);
    page.appendChild(tools);
    page.appendChild(h('div', { class: 'j-write-foot' }, refs.count, done));
    node.appendChild(page);
    page.addEventListener('mousedown', function (e) {
      if (e.target.closest('button')) e.preventDefault();
    });

    renderMirror(lastValue);
    updateHistoryButtons();
    if (machine()) {
      machineAction('setText', lastValue);
      machineAction('setPaper', paperName);
      machineAction('setAutoReturn', autoReturn);
      machineAction('setSound', machineSound);
      machineAction('setMode', 'write');
      machineAction('setExploded', false);
    }

    function doneEntry() {
      syncPageFromForm();
      var firstToday = PM.game.state().lastEntryDay !== dayKey();
      var complete = book.pages.length >= PAGE_TARGET;
      var already = !!currentPage.enteredAt;
      if (!already) currentPage.enteredAt = Date.now();
      saveBook();
      showDoneSeal();
      if (!already) {
        PM.game.award('journalEntry', {
          firstToday: firstToday, bookComplete: complete,
          mood: currentPage.mood || (PM.roomMood ? PM.roomMood.currentId() : 'sunny')
        });
      }
      window.setTimeout(function () {
        if (mounted && view === 'write') openPages(pageIndex);
      }, PM.ui.reducedMotion() ? 0 : 1050);
    }

    renderItems();
    updateWordCount();
    syncRoomReading(book.title);
    window.setTimeout(function () {
      if (mounted && view === 'write' && refs.text === page.querySelector('.j-type-input')) focusType();
    }, 60);
    if (typingMode) {
      applyTypingModeUi();
      if (roomActive() && PM.room && PM.room.enterTyping && !PM.room.isTyping()) {
        PM.room.enterTyping({
          title: book.title,
          onExit: function (done) {
            typingMode = false;
            var st = stageClass(); if (st) st.classList.remove('is-type-mode');
            var pg = rootEl && rootEl.querySelector('.journal-write'); if (pg) pg.classList.remove('is-typing-mode');
            saveBook();
            if (roomActive() && PM.room && PM.room.focusShelf) PM.room.focusShelf();
            renderShelf();
          }
        });
      }
      updateTypingHud();
      window.setTimeout(function () { if (refs.text) { try { refs.text.focus({ preventScroll: true }); } catch (e) { refs.text.focus(); } } }, 80);
    }
  }

  function showDoneSeal() {
    var overlay = h('div', { class: 'j-done-overlay', role: 'presentation' },
      h('div', { class: 'j-done-seal' },
        h('strong', { text: 'DONE' }),
        h('span', { class: 'mono', text: 'ENTERED ' + todayLabel() })
      )
    );
    document.body.appendChild(overlay);
    bgs.push(overlay);
    window.setTimeout(function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      bgs = bgs.filter(function (n) { return n !== overlay; });
    }, PM.ui.reducedMotion() ? 500 : 1400);
  }

  function largePage(p) {
    var mid = pageMoodId(p);
    var wrap = h('div', {
      class: 'journal-paper j-large-page' + (p.bg ? ' paper-' + p.bg : '') + (p.paper && p.paper !== 'cream' ? ' paper-' + p.paper : ''),
      style: moodPaperStyle(mid)
    },
      h('div', { class: 'j-paper-meta' },
        h('span', { class: 'j-date mono', text: displayDate(p.date) }),
        h('span', { class: 'mono j-page-no', text: p.enteredAt ? 'ENTERED' : 'DRAFT' })
      ),
      h('h2', { class: 'j-large-title', text: p.title || 'Untitled entry' }),
      h('div', { class: 'j-red-rule', 'aria-hidden': 'true' }),
      h('p', { class: 'j-large-text', text: p.text || '— this page is still blank —' })
    );
    var decoLayer = h('div', { class: 'page-deco' });
    wrap.appendChild(decoLayer);
    if (PM.decor && PM.decor.pageArt) {
      var art = PM.decor.pageArt(p, { readOnly: true });
      if (art) {
        art.classList.add('j-item-layer');
        decoLayer.appendChild(art);
        if (PM.decor.hydrateStatic) PM.decor.hydrateStatic(art, p);
      }
    }
    if (p.mood || p.weather || p.weatherIcon) {
      wrap.appendChild(h('div', { class: 'j-large-tags' },
        p.mood ? h('span', { class: 'chip j-mood-tag', text: moodTag(p.mood) }) : null,
        (p.weather || p.weatherIcon)
          ? h('span', { class: 'chip j-weather-tag', text: weatherTag(p) }) : null
      ));
    }
    if (!(p.text || '').trim() && !(p.items || []).length) {
      wrap.appendChild(h('div', { class: 'j-empty-slot empty-note' },
        h('span', { class: 'empty-art', 'aria-hidden': 'true', text: '✦' }),
        h('p', { class: 'hand', text: 'A blank page is an invitation — try DECORATE.' })
      ));
    }
    return wrap;
  }

  function openPages(index, decorate, dir) {
    if (!book) return;
    clearAutosave();
    closePanels();
    view = 'pages';
    currentPage = null;
    refs = {};
    decorating = !!decorate;
    var prevIndex = pageIndex;
    pageIndex = clamp(index, 0, book.pages.length - 1);
    var flipDir = dir || (pageIndex > prevIndex ? 1 : pageIndex < prevIndex ? -1 : 0);
    setHeading('PAGES');
    var node = host();
    if (!node) return;
    node.innerHTML = '';
    var page = h('section', { class: 'journal-pages' });
    page.appendChild(h('div', { class: 'j-pages-bar' },
      h('button', { type: 'button', class: 'btn btn-ghost', text: '← SHELF', onclick: backToShelf }),
      h('span', { class: 'eyebrow', text: book.title.toUpperCase() }),
      h('button', {
        type: 'button', class: 'btn btn-primary', text: '+ ADD PAGE',
        onclick: function () {
          var np = newPage();
          book.pages.push(np);
          flushStoreSave();
          openWrite(book.pages.length - 1);
        }
      })
    ));

    page.appendChild(h('div', { class: 'j-pages-actions', role: 'group', 'aria-label': 'Page tools' },
      h('button', {
        type: 'button', class: 'btn j-action-decor', text: '✦ DECORATE',
        onclick: function () { decorating = !decorating; drawView(); }
      }),
      h('button', {
        type: 'button', class: 'btn', 'data-sound': 'page', text: 'BIND BOOKLET',
        onclick: function () { if (PM.flipbook) PM.flipbook.open(book); }
      }),
      h('button', {
        type: 'button', class: 'btn btn-ghost', text: 'DOWNLOAD FLIPBOOK',
        onclick: function () { if (PM.flipbook) PM.flipbook.download(book); }
      }),
      h('button', {
        type: 'button', class: 'btn btn-ghost', text: 'PRINT / PDF',
        onclick: function () { if (PM.flipbook) PM.flipbook.print(book); }
      }),
      h('button', {
        type: 'button', class: 'btn btn-ghost', text: 'PAGE → PNG',
        onclick: function () { if (PM.flipbook) PM.flipbook.downloadPage(book, book.pages[pageIndex]); }
      })
    ));

    var strip = h('div', { class: 'j-thumbs', role: 'listbox', 'aria-label': 'Page thumbnails' });
    book.pages.forEach(function (p, i) {
      var thumb = h('button', {
        type: 'button', class: 'j-thumb' + (i === pageIndex ? ' is-active' : ''),
        'data-index': String(i), role: 'option', 'aria-selected': String(i === pageIndex),
        'aria-label': 'Page ' + (i + 1) + ', ' + (p.title || 'Untitled')
      },
        h('span', { class: 'mono j-thumb-no', text: pad(i + 1) }),
        h('span', { class: 'j-thumb-title', text: p.title || 'Untitled' }),
        h('span', { class: 'j-thumb-mood mono', text: p.mood ? moodTag(p.mood) : '' }),
        h('span', { class: 'j-thumb-line', text: (p.text || 'blank page').split('\n')[0].slice(0, 34) })
      );
      attachThumbDrag(thumb, i, strip);
      strip.appendChild(thumb);
    });
    page.appendChild(strip);

    var viewHost = h('div', { class: 'j-pages-view' });
    page.appendChild(viewHost);

    function drawView() {
      viewHost.textContent = '';
      stopDecor();
      var shown = book.pages[pageIndex] || newPage();
      if (decorating && PM.decor) {
        var layout = h('section', { class: 'j-decor-layout' });
        layout.appendChild(h('div', { class: 'j-decor-head' },
          h('p', { class: 'hand', text: '↳ drag, tap or use the tray to decorate this page' }),
          h('button', {
            type: 'button', class: 'btn btn-primary', text: 'DONE DECORATING',
            onclick: function () { decorating = false; flushStoreSave(); drawView(); }
          })
        ));
        var mount = h('div', { class: 'j-decor-mount' });
        layout.appendChild(mount);
        viewHost.appendChild(layout);
        PM.decor.decorateHost(shown, mount);
        return;
      }
      var large = largePage(shown);
      if (flipDir) large.classList.add(flipDir > 0 ? 'is-flip-next' : 'is-flip-prev');
      viewHost.appendChild(large);
      viewHost.appendChild(h('div', { class: 'j-page-nav' },
        h('button', {
          type: 'button', class: 'btn btn-icon', 'aria-label': 'Previous page', text: '←',
          disabled: pageIndex === 0, onclick: function () { openPages(pageIndex - 1); }
        }),
        h('span', { class: 'mono j-page-position', text: pad(pageIndex + 1) + ' / ' + pad(book.pages.length) }),
        h('button', {
          type: 'button', class: 'btn btn-icon', 'aria-label': 'Next page', text: '→',
          disabled: pageIndex === book.pages.length - 1, onclick: function () { openPages(pageIndex + 1); }
        }),
        h('button', { type: 'button', class: 'btn', text: 'EDIT', onclick: function () { book.currentPage = pageIndex; openSpread(pageIndex, 'type'); } }),
        h('button', {
          type: 'button', class: 'btn j-page-delete', text: 'DELETE',
          onclick: function () {
            if (book.pages.length <= 1) { PM.ui.toast('A book needs at least one page.', { type: 'warn' }); return; }
            suspended = true;
            PM.ui.dialog({
              title: 'Delete this page?',
              body: '“' + (shown.title || 'Untitled entry') + '” will be removed from ' + book.title + '.',
              actions: [{ label: 'Keep it', value: false }, { label: 'Delete page', kind: 'primary', value: true }]
            }).then(function (ok) {
              suspended = false;
              if (!ok) return;
              if (roomActive() && PM.room.tossPage) PM.room.tossPage();
              var commit = function () {
                if (!mounted || !book) return;
                book.pages.splice(pageIndex, 1);
                flushStoreSave();
                openPages(clamp(pageIndex, 0, book.pages.length - 1));
              };
              if (large && !PM.ui.reducedMotion()) {
                large.classList.add('is-crumpling');
                window.setTimeout(commit, 620);
              } else commit();
            });
          }
        })
      ));
      attachSwipe(large);
    }

    drawView();
    node.appendChild(page);
    syncRoomReading(book.title);
  }

  var suspended = false;

  function attachThumbDrag(thumb, index, strip) {
    thumb.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      var order = book.pages.map(function (_, i) { return i; });
      var from = order.indexOf(index), sx = e.clientX, sy = e.clientY, moved = false;
      function move(ev) {
        if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) < 8) return;
        ev.preventDefault();
        moved = true;
        thumb.classList.add('is-dragging');
        var target = document.elementFromPoint(ev.clientX, ev.clientY);
        var over = target && target.closest ? target.closest('.j-thumb') : null;
        if (!over || !strip.contains(over)) return;
        var to = order.indexOf(Number(over.getAttribute('data-index')));
        if (to < 0 || to === from) return;
        order.splice(to, 0, order.splice(from, 1)[0]);
        from = to;
        order.forEach(function (orig) {
          var el = strip.querySelector('.j-thumb[data-index="' + orig + '"]');
          if (el) strip.appendChild(el);
        });
      }
      function up() {
        if (dragDoc) { dragDoc.removeEventListener('pointermove', move); dragDoc.removeEventListener('pointerup', up); dragDoc.removeEventListener('pointercancel', up); dragDoc = null; }
        thumb.classList.remove('is-dragging');
        if (!moved) { openWrite(index); return; }
        var selectedOrig = pageIndex;
        var next = order.indexOf(selectedOrig);
        book.pages = order.map(function (orig) { return book.pages[orig]; });
        flushStoreSave();
        openPages(next < 0 ? 0 : next);
      }
      dragDoc = document;
      document.addEventListener('pointermove', move, { passive: false });
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    });
  }
  function attachSwipe(node) {
    node.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      swipeStart = { x: e.clientX, y: e.clientY };
    });
    node.addEventListener('pointerup', function (e) {
      if (!swipeStart) return;
      var dx = e.clientX - swipeStart.x, dy = e.clientY - swipeStart.y;
      swipeStart = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy)) return;
      var next = pageIndex + (dx < 0 ? 1 : -1);
      if (next >= 0 && next < book.pages.length) openPages(next);
    });
    node.addEventListener('pointercancel', function () { swipeStart = null; });
  }

  function roomKeys(e) {
    if (!roomActive() || e.key !== 'Escape') return;
    if (document.querySelector && (document.querySelector('.dlg-backdrop') || document.querySelector('.fb-viewer'))) return;
    if (typingMode || (PM.room && PM.room.isTyping && PM.room.isTyping())) return;
    if (view === 'shelf') {
      var stage = document.querySelector('.room-stage.is-picking');
      if (stage && PM.room.hideBookTypes) {
        e.preventDefault();
        PM.room.hideBookTypes();
        if (PM.room.focusShelf) PM.room.focusShelf();
      }
      return;
    }
    e.preventDefault();
    backToShelf();
  }

  function testStampDataUrl() {
    try {
      var canvas = document.createElement('canvas');
      var settings = { preset: 'mono-dither', border: 'perforate', perforation: 'round', paper: 'album', background: 'tan' };
      if (PM.stamp && PM.stamp.render) PM.stamp.render(canvas, null, { settings: settings, width: 96, height: 96 }, 96);
      else {
        canvas.width = canvas.height = 96;
        var ctx = canvas.getContext('2d');
        if (ctx) { ctx.clearRect(0, 0, 96, 96); ctx.fillStyle = '#EDE7D6'; ctx.fillRect(8, 8, 80, 80); }
      }
      return canvas.toDataURL('image/png');
    } catch (e) {
      return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
    }
  }
  function journalSelfTest() {
    var results = [];
    function check(name, ok, detail) {
      var line = '[journal self-test] ' + (ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '');
      results.push({ name: name, ok: !!ok, detail: String(detail || '') });
      if (ok) console.log(line); else console.error(line);
    }
    try { flushSpreadSave(); } catch (e) { /* keep testing with the stored copy */ }
    var before = readStoreData();
    var testId = uid('selftest');
    var stampId = uid('stamp');
    var stampUrl = testStampDataUrl();
    var marker = 'SELF TEST ' + todayLabel();
    var entry = normalizeEntry({
      id: testId, title: 'SELF TEST', created: Date.now(), updated: Date.now(),
      spreads: [{
        date: todayLabel(), title: 'SELF TEST', leftText: marker, rightText: '',
        items: [
          { id: uid('item'), type: 'sticker', ref: 'builtin:star', x: 41, y: 37, rot: 7, scale: 1.2, side: 'left' },
          { id: uid('item'), type: 'stamp', ref: 'stamp:' + stampId, stampId: stampId, dataURL: stampUrl, thumb: stampUrl, x: 59, y: 63, rot: -5, scale: 1, side: 'left' }
        ]
      }]
    });
    var saved = writeStoreData({ version: 2, journals: before.journals.concat([entry]) }, { silent: true });
    if (!saved) {
      check('text', false, 'write failed — ' + lastSaveInfo.text);
      check('sticker', false, 'write failed');
      check('stamp', false, 'write failed');
      return { ok: false, results: results };
    }
    var reloaded = readStoreData();
    var found = null;
    (reloaded.journals || []).forEach(function (candidate) { if (candidate && candidate.id === testId) found = candidate; });
    var reopened = found ? entryToBook(found) : null;
    var page = reopened && reopened.pages ? reopened.pages[0] : null;
    var items = (reopened && reopened.items) || [];
    var sticker = null, stamp = null;
    items.forEach(function (item) {
      if (!item) return;
      if (item.type === 'sticker') sticker = item;
      if (item.type === 'stamp' || item.stampId) stamp = item;
    });
    check('text', !!page && String(page.text || '') === marker, page ? 'text survived save + reload' : 'no page after reload');
    check('sticker', !!sticker && Number(sticker.x) === 41 && Number(sticker.y) === 37 && Number(sticker.rot) === 7, sticker ? 'x/y/rot preserved' : 'sticker missing');
    check('stamp', !!stamp && String(stamp.stampId || '') === stampId && String(stamp.dataURL || '').indexOf('data:image/png;base64,') === 0, stamp ? 'stamp id + cached PNG preserved' : 'stamp missing');
    var okAll = results.every(function (r) { return r.ok; });
    var restored = writeStoreData({ version: 2, journals: before.journals }, { silent: true });
    refreshSavedRail();
    if (!restored) setSaveStatus(false, 'self-test cleanup failed — ' + lastSaveInfo.text);
    else if (!okAll) setSaveStatus(false, 'self-test failed — ' + results.filter(function (r) { return !r.ok; }).map(function (r) { return r.name; }).join(', '));
    console.log('[journal self-test] ' + (okAll ? 'PASS all checks' : 'FAIL ' + results.filter(function (r) { return !r.ok; }).length + ' check(s)'));
    return { ok: okAll && restored, results: results };
  }
  window.__journalSelfTest = journalSelfTest;

  PM.journal = {
    books: function () { return books; },
    stamps: function () { return stampIndex; },
    openBook: openBook,
    beginNewBook: beginNewBook,
    backToShelf: backToShelf,
    renderShelf: renderShelf,
    rarestStamps: rarestStamps,
    coverImage: function (record) { return blobUrl(record); },
    stampImage: function (record) { return blobUrl(record); },
    getAlbumStamps: getAlbumStamps,
    action: roomAction
  };

  PM.router.register('journal', {
    mount: function (root) {
      rootEl = root;
      mounted = true;
      view = 'shelf';
      book = null;
      currentPage = null;
      refs = {};
      decorating = false;
      albumStampCache = null;
      root.innerHTML = '';
      document.body.classList.add('pm-journal-active');
      if (PM.decor) PM.decor.saveHook = function () { if (book) flushStoreSave(); };
      var content = h('div', { id: 'journal-content', class: 'journal-content' });
      if (!PM.room || !PM.room.attach) {
        root.appendChild(h('section', { class: 'page journal-page pm-room-page' },
          h('header', { class: 'journal-head' },
            h('div', {},
              h('span', { class: 'bracket-label', text: '<FIELD_JOURNAL>_' }),
              h('h1', { id: 'journal-title', 'data-main-heading': '', text: 'JOURNAL' })
            ),
            h('p', { class: 'hand', text: '↳ paper, ink and the days in between' })
          ),
          content
        ));
      }
      if (PM.room && PM.room.attach) {
        PM.room.attach(root, {
          content: content,
          getBooks: function () { return books; },
          coverImage: blobUrl,
          stampImage: blobUrl,
          rarestStamps: rarestStamps,
          onBook: function (id) { openBook(id); },
          onNewBook: beginNewBook,
          onTypewriter: enterTypingMode,
          onTypingTray: function (open) { toggleTypingTray(open); },
          onAction: roomAction
        });
      }
      document.addEventListener('keydown', roomKeys);
      document.addEventListener('keydown', onSpreadKeydown);
      document.addEventListener('input', onSpreadInput);
      document.addEventListener('change', onSpreadChange);
      window.addEventListener('resize', onSpreadResize);
      document.addEventListener('pm:room:mood', onRoomMood);
      window.addEventListener('pagehide', onPageHide);
      loadAll();
    },
    unmount: function () {
      document.body.classList.remove('pm-journal-active');
      document.removeEventListener('keydown', roomKeys);
      document.removeEventListener('keydown', onSpreadKeydown);
      document.removeEventListener('input', onSpreadInput);
      document.removeEventListener('change', onSpreadChange);
      window.removeEventListener('resize', onSpreadResize);
      document.removeEventListener('pm:room:mood', onRoomMood);
      window.removeEventListener('pagehide', onPageHide);
      if (spread) flushSpreadSave();
      stopDecor();
      if (spread && spread.timer) window.clearTimeout(spread.timer);
      spread = null;
      if (PM.room && PM.room.leave) PM.room.leave();
      mounted = false;
      loadSeq++;
      typingMode = false; pendingTyping = false;
      clearAutosave();
      if (book) {
        if (view === 'write') syncPageFromForm();
        flushStoreSave();
      }
      closePanels();
      bgs.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      bgs = [];
      swipeStart = null;
      dragDoc = null;
      revokeUrls();
      if (PM.decor) PM.decor.saveHook = null;
      rootEl = null;
      book = null;
      currentPage = null;
      refs = {};
    }
  });
})();
