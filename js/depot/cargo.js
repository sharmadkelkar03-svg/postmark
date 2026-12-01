(function () {
  var PM = window.PM = window.PM || {};
  var KEY = 'pm_cargo_v1';
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };

  // Van space is measured in crates. One stamp or page takes a crate,
  // three stickers share a crate, and each paper stock takes a crate.
  var CAPACITY = {
    'mail-clerk': 8, courier: 12, sorter: 16, cartographer: 20, postmaster: 28
  };
  var RANK_ORDER = ['mail-clerk', 'courier', 'sorter', 'cartographer', 'postmaster'];

  function blank() {
    return { stamps: [], books: [], stickers: [], papers: [], from: '', note: '' };
  }
  function arr(v) { return Array.isArray(v) ? v.slice() : []; }
  function clean(src) {
    var out = blank();
    if (!src || typeof src !== 'object') return out;
    out.stamps = arr(src.stamps).filter(function (v) { return typeof v === 'string'; });
    out.stickers = arr(src.stickers).filter(function (v) { return typeof v === 'string'; });
    out.papers = arr(src.papers).filter(function (v) { return typeof v === 'string'; });
    out.books = arr(src.books).map(function (b) {
      if (!b || typeof b !== 'object') return null;
      return { bookId: String(b.bookId || ''), pageIds: arr(b.pageIds).filter(function (p) { return typeof p === 'string'; }) };
    }).filter(function (b) { return b && b.bookId; });
    out.from = String(src.from || '').slice(0, 80);
    out.note = String(src.note || '').slice(0, 280);
    return out;
  }
  function load() {
    try { return clean(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (e) { return blank(); }
  }

  var state = load();
  var listeners = [];

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  }
  function rankId() {
    var id = PM.game && PM.game.rank && PM.game.rank().id;
    return CAPACITY[id] ? id : RANK_ORDER[0];
  }
  function capacity() { return CAPACITY[rankId()] || 8; }
  function usedFor(cargo) {
    cargo = cargo || state;
    var pages = 0;
    (cargo.books || []).forEach(function (b) { pages += (b.pageIds || []).length; });
    return (cargo.stamps || []).length + pages + Math.ceil((cargo.stickers || []).length / 3) + (cargo.papers || []).length;
  }
  function used() { return usedFor(state); }
  function fits(cargo) { return usedFor(cargo) <= capacity(); }
  function remaining() { return Math.max(0, capacity() - used()); }

  function emit(change) {
    var detail = { cargo: snapshot(), used: used(), capacity: capacity(), change: change || 'update' };
    try { document.dispatchEvent(new CustomEvent('pm:cargo', { detail: detail })); } catch (e) { /* old browser */ }
    listeners.forEach(function (fn) { try { fn(detail); } catch (e) { /* listener error */ } });
  }
  function snapshot() {
    return {
      stamps: state.stamps.slice(), stickers: state.stickers.slice(), papers: state.papers.slice(),
      books: state.books.map(function (b) { return { bookId: b.bookId, pageIds: b.pageIds.slice() }; }),
      from: state.from, note: state.note
    };
  }
  function unique(list) {
    var out = [];
    (list || []).forEach(function (v) { if (v && out.indexOf(v) === -1) out.push(v); });
    return out;
  }
  // Applies a patch atomically: an overflowing load is rejected in full.
  function apply(patch, change) {
    var next = clean(Object.assign ? Object.assign({}, state, patch) : (function () {
      var o = {};
      Object.keys(state).forEach(function (k) { o[k] = state[k]; });
      Object.keys(patch || {}).forEach(function (k) { o[k] = patch[k]; });
      return o;
    })());
    if (!fits(next)) {
      if (PM.sound) PM.sound.play('error');
      PM.ui.toast('The van is full: ' + usedFor(next) + ' / ' + capacity() + ' crates. Unload something first.', { type: 'warn' });
      emit('overflow');
      return false;
    }
    state = next;
    save();
    emit(change);
    return true;
  }

  function findBook(bookId) {
    for (var i = 0; i < state.books.length; i++) if (state.books[i].bookId === bookId) return state.books[i];
    return null;
  }
  function manifest() {
    var jobs = [
      Promise.all(state.stamps.map(function (id) {
        return PM.db.getStamp(id).then(function (s) { return s || null; }).catch(function () { return null; });
      })),
      Promise.all(state.books.map(function (entry) {
        return PM.db.getBook(entry.bookId).then(function (book) {
          return book ? { book: book, pageIds: entry.pageIds.slice() } : null;
        }).catch(function () { return null; });
      }))
    ];
    return Promise.all(jobs).then(function (all) {
      return {
        stamps: all[0].filter(Boolean),
        books: all[1].filter(Boolean),
        stickers: state.stickers.slice(),
        papers: state.papers.slice(),
        from: state.from, note: state.note,
        used: used(), capacity: capacity()
      };
    });
  }

  PM.cargo = {
    capacity: capacity,
    used: used,
    remaining: remaining,
    state: snapshot,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); return function () {
      var i = listeners.indexOf(fn); if (i !== -1) listeners.splice(i, 1);
    }; },
    setStamps: function (ids) { return apply({ stamps: unique(ids) }, 'stamps'); },
    addStamps: function (ids) {
      return apply({ stamps: unique(state.stamps.concat(arr(ids))) }, 'stamps');
    },
    removeStamp: function (id) {
      return apply({ stamps: state.stamps.filter(function (v) { return v !== id; }) }, 'stamp-removed');
    },
    setBooks: function (entries) {
      var books = arr(entries).map(function (e) {
        return { bookId: String(e && e.bookId || ''), pageIds: unique(e && e.pageIds) };
      }).filter(function (e) { return e.bookId && e.pageIds.length; });
      return apply({ books: books }, 'books');
    },
    setStickers: function (refs) { return apply({ stickers: unique(refs) }, 'stickers'); },
    addStickers: function (refs) {
      return apply({ stickers: unique(state.stickers.concat(arr(refs))) }, 'stickers');
    },
    removeSticker: function (ref) {
      return apply({ stickers: state.stickers.filter(function (v) { return v !== ref; }) }, 'sticker-removed');
    },
    setPapers: function (ids) { return apply({ papers: unique(ids) }, 'papers'); },
    removePaper: function (id) {
      return apply({ papers: state.papers.filter(function (v) { return v !== id; }) }, 'paper-removed');
    },
    removeBook: function (bookId, pageId) {
      var books = state.books.map(function (b) {
        if (b.bookId !== bookId) return { bookId: b.bookId, pageIds: b.pageIds.slice() };
        return { bookId: b.bookId, pageIds: pageId ? b.pageIds.filter(function (p) { return p !== pageId; }) : [] };
      }).filter(function (b) { return b.pageIds.length; });
      return apply({ books: books }, 'book-removed');
    },
    hasStamp: function (id) { return state.stamps.indexOf(id) !== -1; },
    hasSticker: function (ref) { return state.stickers.indexOf(ref) !== -1; },
    hasPaper: function (id) { return state.papers.indexOf(id) !== -1; },
    pagesOf: function (bookId) { var b = findBook(bookId); return b ? b.pageIds.slice() : []; },
    setFrom: function (value) { state.from = String(value || '').slice(0, 80); save(); emit('from'); },
    setNote: function (value) { state.note = String(value || '').slice(0, 280); save(); emit('note'); },
    clear: function () { state = blank(); save(); emit('clear'); },
    isEmpty: function () { return used() === 0; },
    manifest: manifest,
    // Small DOM helper shared by the building dialogs and the dock.
    capacityBar: function () {
      var usedNow = used(), cap = capacity();
      var fill = h('span', { class: 'progress-fill', style: { width: Math.min(100, usedNow / Math.max(1, cap) * 100) + '%' } });
      var label = h('span', { class: 'depot-cap-text mono', text: usedNow + ' / ' + cap + ' CRATES' });
      var bar = h('span', {
        class: 'progress segmented depot-cap-bar', role: 'progressbar',
        'aria-label': 'Van capacity', 'aria-valuemin': '0', 'aria-valuemax': String(cap), 'aria-valuenow': String(usedNow)
      }, fill);
      return h('div', { class: 'depot-cap-wrap' },
        h('div', { class: 'depot-cap-head' }, h('span', { class: 'eyebrow', text: 'VAN CAPACITY' }), label), bar);
    }
  };
})();
