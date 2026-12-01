(function () {
  var PM = window.PM = window.PM || {};
  var DB_NAME = 'postmark_db', STORE = 'stamps', VERSION = 2;
  var STORES = [STORE, 'books', 'stickers'];
  var openPromise = null, memory = { stamps: new Map(), books: new Map(), stickers: new Map() };
  var usingMemory = false, warned = false;

  function notifyFallback() {
    if (warned) return;
    warned = true;
    var msg = 'Storage unavailable — your data is kept in memory for this session.';
    if (PM.ui && PM.ui.toast) PM.ui.toast(msg, { type: 'warn', duration: 7000 });
    else PM._dbToast = msg;
  }
  function toMemory() { usingMemory = true; notifyFallback(); }
  function open() {
    if (usingMemory) return Promise.reject(new Error('memory store'));
    if (openPromise) return openPromise;
    openPromise = new Promise(function (resolve, reject) {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB unavailable')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, VERSION); } catch (e) { reject(e); return; }
      req.onupgradeneeded = function () {
        var db = req.result;
        STORES.forEach(function (name) {
          if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
        });
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('Database open failed')); };
      req.onblocked = function () { reject(new Error('Database blocked')); };
    });
    openPromise.catch(function () { toMemory(); });
    return openPromise;
  }
  function withDb(storeName, mode, action) {
    // Legacy callers use withDb(mode, action) and always target the stamp store.
    if (typeof storeName === 'string' && typeof mode === 'function') {
      action = mode; mode = storeName; storeName = STORE;
    }
    if (usingMemory) return Promise.reject(new Error('memory store'));
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx, store, result;
        try {
          tx = db.transaction(storeName, mode);
          store = tx.objectStore(storeName);
          result = action(store);
        } catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(result && typeof result.result !== 'undefined' ? result.result : result); };
        tx.onerror = function () { reject(tx.error || new Error('Transaction failed')); };
        tx.onabort = function () { reject(tx.error || new Error('Transaction aborted')); };
      });
    });
  }
  function apiFor(storeName) {
    return {
      put: function (rec) {
        return withDb(storeName, 'readwrite', function (st) { return st.put(rec); }).catch(function () {
          toMemory(); memory[storeName].set(rec.id, rec); return rec.id;
        });
      },
      get: function (id) {
        return withDb(storeName, 'readonly', function (st) { return st.get(id); }).catch(function () {
          toMemory(); return memory[storeName].has(id) ? memory[storeName].get(id) : null;
        });
      },
      all: function () {
        return withDb(storeName, 'readonly', function (st) { return st.getAll(); }).catch(function () {
          toMemory(); return Array.from(memory[storeName].values());
        });
      },
      remove: function (id) {
        return withDb(storeName, 'readwrite', function (st) { return st.delete(id); }).catch(function () {
          toMemory(); memory[storeName].delete(id); return undefined;
        });
      }
    };
  }
  var stampApi = apiFor(STORE), bookApi = apiFor('books'), stickerApi = apiFor('stickers');

  PM.db = {
    putStamp: stampApi.put,
    getStamp: stampApi.get,
    allStamps: stampApi.all,
    deleteStamp: stampApi.remove,
    putBook: bookApi.put,
    getBook: bookApi.get,
    allBooks: bookApi.all,
    deleteBook: bookApi.remove,
    putSticker: stickerApi.put,
    getSticker: stickerApi.get,
    allStickers: stickerApi.all,
    deleteSticker: stickerApi.remove,
    clearDemo: function () {
      return PM.db.allStamps().then(function (all) {
        var ids = all.filter(function (s) { return s && s.demo; }).map(function (s) { return s.id; });
        if (!ids.length) return 0;
        return withDb('readwrite', function (st) {
          ids.forEach(function (id) { st.delete(id); });
          return ids.length;
        }).catch(function () {
          toMemory(); ids.forEach(function (id) { memory.stamps.delete(id); }); return ids.length;
        });
      }).catch(function () {
        toMemory(); var n = 0;
        memory.stamps.forEach(function (s, k) { if (s && s.demo) { memory.stamps.delete(k); n++; } });
        return n;
      });
    },
    isMemory: function () { return usingMemory; }
  };
})();
