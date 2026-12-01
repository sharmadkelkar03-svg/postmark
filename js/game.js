(function () {
  var PM = window.PM = window.PM || {};
  var KEY = (PM.config && PM.config.storageKey) || 'pm_state_v1';
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function key(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function shift(days) { var d = new Date(); d.setDate(d.getDate() + days); return key(d); }
  function defaults() {
    var smallPhone = !!(window.matchMedia && window.matchMedia('(max-width: 720px)').matches);
    return {
      xp: 0, streak: 0, lastDay: null, lastEntryDay: null, daysSealed: [], badges: [],
      tried: { borders: [], parts: [] },
      moodEntries: [], moodCounts: {},
      counters: { sealed: 0, notes: 0, downloads: 0, loupe: 0, captures: 0, entries: 0, decorItems: 0, bindings: 0, driven: 0, shipped: 0, received: 0 },
      settings: {
        theme: 'midnight', cursor: true, cursorStyle: 'stamp', sound: false, volume: 40, ambience: 45, motion: false,
        grain: true, scanlines: true, artDensity: 'chunky',
        depotPreview: !smallPhone, depotQuality: 'low', depotDensity: 'balanced',
        roomQuality: smallPhone ? 'balanced' : 'high', roomPixels: 'medium', roomMood: 'sunny', roomHintSeen: false,
        senderName: '', publicUrl: ''
      },
      dispatchDone: { date: null }
    };
  }
  function merge(saved) {
    var d = defaults();
    if (!saved || typeof saved !== 'object') return d;
    d.xp = Number(saved.xp) || 0;
    d.streak = Number(saved.streak) || 0;
    d.lastDay = saved.lastDay || null;
    d.lastEntryDay = saved.lastEntryDay || null;
    d.daysSealed = Array.isArray(saved.daysSealed) ? saved.daysSealed.slice() : [];
    d.badges = Array.isArray(saved.badges) ? saved.badges.slice() : [];
    d.tried.borders = (saved.tried && Array.isArray(saved.tried.borders)) ? saved.tried.borders.slice() : [];
    d.tried.parts = (saved.tried && Array.isArray(saved.tried.parts)) ? saved.tried.parts.slice() : [];
    d.moodEntries = Array.isArray(saved.moodEntries) ? saved.moodEntries.slice() : [];
    if (saved.moodCounts && typeof saved.moodCounts === 'object' && !Array.isArray(saved.moodCounts)) {
      Object.keys(saved.moodCounts).forEach(function (k) {
        d.moodCounts[k] = Math.max(0, Number(saved.moodCounts[k]) || 0);
      });
    }
    ['sealed', 'notes', 'downloads', 'loupe', 'captures', 'entries', 'decorItems', 'bindings', 'driven', 'shipped', 'received'].forEach(function (k) {
      d.counters[k] = Number(saved.counters && saved.counters[k]) || 0;
    });
    ['theme', 'cursor', 'cursorStyle', 'sound', 'volume', 'ambience', 'motion', 'grain', 'scanlines', 'artDensity', 'depotPreview', 'depotQuality', 'depotDensity', 'roomQuality', 'roomPixels', 'roomMood', 'roomHintSeen', 'senderName', 'publicUrl'].forEach(function (k) {
      if (!saved.settings || typeof saved.settings[k] === 'undefined') return;
      d.settings[k] = (k === 'volume' || k === 'ambience')
        ? Math.max(0, Math.min(100, Number(saved.settings[k]) || 0))
        : saved.settings[k];
    });
    if (saved.settings && typeof saved.settings.cursorStyle === 'undefined' && saved.settings.cursor === false) {
      d.settings.cursorStyle = 'native';
    }
    d.dispatchDone.date = saved.dispatchDone && saved.dispatchDone.date || null;
    return d;
  }
  function load() {
    try { return merge(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (e) { return defaults(); }
  }
  var state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ } }
  function emit(name, detail) {
    try { document.dispatchEvent(new CustomEvent(name, { detail: detail })); } catch (e) { /* old browser */ }
  }
  function rankFor(xp) {
    var ranks = PM.config.ranks, out = ranks[0];
    for (var i = 0; i < ranks.length; i++) if (xp >= ranks[i].min) out = ranks[i];
    return out;
  }
  function badgeDef(id) {
    for (var i = 0; i < PM.config.badges.length; i++) if (PM.config.badges[i].id === id) return PM.config.badges[i];
    return null;
  }
  function streak() {
    if (!state.lastDay) return 0;
    if (state.lastDay === key() || state.lastDay === shift(-1)) return state.streak;
    return 0;
  }
  function knownMood(id) {
    var list = (PM.config && PM.config.roomMoods) || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return true;
    return false;
  }

  PM.game = {
    state: function () { return state; },
    rank: function () { return rankFor(state.xp); },
    recordDecor: function (payload) { return this.award('decorate', payload || {}); },
    bindBooklet: function () { return this.award('bindBooklet'); },
    recordDrive: function (distance) {
      var amount = Math.max(0, Number(distance) || 0);
      if (!amount) return state.counters.driven;
      state.counters.driven = (Number(state.counters.driven) || 0) + amount;
      save();
      return state.counters.driven;
    },
    nextRank: function () {
      var ranks = PM.config.ranks, cur = rankFor(state.xp);
      for (var i = 0; i < ranks.length; i++) if (ranks[i].id === cur.id) return ranks[i + 1] || null;
      return null;
    },
    progress: function () {
      var cur = rankFor(state.xp), next = this.nextRank();
      if (!next) return 1;
      return Math.max(0, Math.min(1, (state.xp - cur.min) / (next.min - cur.min)));
    },
    streak: streak,
    moodEntries: function () { return state.moodEntries.slice(); },
    moodCounts: function () {
      var out = {};
      Object.keys(state.moodCounts).forEach(function (k) { out[k] = Number(state.moodCounts[k]) || 0; });
      return out;
    },
    dailyPrompt: function () {
      var now = new Date();
      var start = new Date(now.getFullYear(), 0, 0);
      var day = Math.floor((now - start) / 86400000);
      var prompts = PM.config.prompts;
      return prompts[(day - 1 + prompts.length) % prompts.length];
    },
    isDispatchDone: function () { return state.dispatchDone.date === key(); },
    setSetting: function (k, v) {
      state.settings[k] = v;
      if (k === 'cursorStyle') state.settings.cursor = v !== 'native';
      if (k === 'cursor') {
        if (!v) state.settings.cursorStyle = 'native';
        else if (state.settings.cursorStyle === 'native') state.settings.cursorStyle = 'stamp';
      }
      save(); emit('pm:settings', { settings: state.settings, key: k, value: v });
      return state.settings;
    },
    reset: function () {
      state = defaults(); save();
      emit('pm:settings', { settings: state.settings, key: 'all', value: null });
      emit('pm:reset', { state: state });
      return state;
    },
    award: function (event, payload) {
      payload = payload || {};
      var before = rankFor(state.xp);
      var gained = 0, newBadges = [], earnedToday;
      function grant(id) {
        if (state.badges.indexOf(id) !== -1) return;
        var def = badgeDef(id);
        if (!def) return;
        state.badges.push(id); newBadges.push(def);
      }
      switch (event) {
        case 'seal':
          var rarity = payload.rarity || 'common';
          gained += 20 + (PM.config.rarityBonus[rarity] || 0);
          state.counters.sealed++;
          earnedToday = state.lastDay !== key();
          if (earnedToday) {
            if (state.lastDay === shift(-1)) state.streak = state.streak + 1;
            else state.streak = 1;
            state.lastDay = key();
            gained += 10;
          }
          if (state.daysSealed.indexOf(key()) === -1) state.daysSealed.push(key());
          gained += 5 * Math.min(Math.max(streak(), 1), 7);
          if (payload.border && state.tried.borders.indexOf(payload.border) === -1) state.tried.borders.push(payload.border);
          if (state.counters.sealed === 1) grant('first_dispatch');
          if (new Date().getHours() >= 22) grant('night_owl');
          if (new Date().getHours() < 7) grant('early_bird');
          if (streak() >= 3) grant('streak3');
          if (streak() >= 7) grant('streak7');
          var collection = typeof payload.collectionCount === 'number' ? payload.collectionCount : state.counters.sealed;
          if (collection >= 10) grant('collector10');
          if (collection >= 25) grant('collector25');
          if (['rare', 'epic', 'mythic'].indexOf(rarity) !== -1) grant('rare_find');
          if (rarity === 'mythic') grant('mythic_find');
          if (state.tried.borders.length >= PM.config.borders.length) grant('perf_master');
          break;
        case 'tryPart':
          var type = payload.type === 'border' ? 'borders' : 'parts';
          var id = payload.id;
          if (id && state.tried[type].indexOf(id) === -1) {
            state.tried[type].push(id); gained += 3;
            if (state.tried.borders.length >= PM.config.borders.length) grant('perf_master');
          }
          break;
        case 'setComplete':
          gained += 100; grant('set_complete'); break;
        case 'dispatchComplete':
          if (state.dispatchDone.date !== key()) { state.dispatchDone.date = key(); gained += 25; grant('first_dispatch'); }
          break;
        case 'note':
          gained += 5; state.counters.notes++;
          if (state.counters.notes >= 5) grant('pen_pal');
          break;
        case 'downloadFirst':
          if (state.counters.downloads === 0) { state.counters.downloads = 1; gained += 5; }
          break;
        case 'loupe':
          state.counters.loupe++; grant('loupe_inspector'); break;
        case 'capture':
          state.counters.captures++;
          if (state.counters.captures === 1) { gained += 5; grant('shutterbug'); }
          break;
        case 'stickerPlace':
          gained += 2;
          if (payload.first) grant('sticker_fan');
          break;
        case 'journalEntry':
          state.counters.entries++;
          state.lastEntryDay = key();
          if (payload.firstToday) gained += 15;
          if (state.counters.entries >= 1) grant('diarist');
          if (state.counters.entries >= 10) grant('chronicler');
          if (payload.bookComplete) grant('bookbinder');
          // Stage 6B: the first sealed entry in each room mood is worth +5 XP.
          if (knownMood(payload.mood)) {
            state.moodCounts[payload.mood] = (Number(state.moodCounts[payload.mood]) || 0) + 1;
            if (state.moodEntries.indexOf(payload.mood) === -1) {
              state.moodEntries.push(payload.mood);
              gained += 5;
            }
            if (state.moodEntries.length >= 5) grant('weather_writer');
            if (payload.mood === 'hail') grant('storm_chaser');
            if (payload.mood === 'city' || payload.mood === 'candle') grant('night_owl_writer');
            if (payload.mood === 'candle') grant('cozy_corner');
          }
          break;
        case 'decorate':
          gained += Math.max(0, Number(payload.xp) || 0);
          state.counters.decorItems += Math.max(0, Number(payload.count) || 0);
          if (Number(payload.pageItems) >= 8) grant('collage_artist');
          if (state.counters.decorItems >= 20) grant('decorator');
          break;
        case 'bindBooklet':
          if (state.counters.bindings === 0) {
            state.counters.bindings = 1;
            gained += 30;
            grant('bookbinder');
          }
          break;
        case 'bridgeCross':
          if (state.badges.indexOf('bridge_cross') === -1) {
            gained += 15;
            grant('bridge_cross');
          }
          break;
        case 'depotVisit':
          gained += 3;
          break;
        case 'export':
          if (state.counters.shipped === 0) gained += 20;
          state.counters.shipped++;
          if (state.counters.shipped === 1) grant('dockworker');
          if (state.counters.shipped >= 5) grant('postmaster_general');
          break;
        case 'receive':
          if (state.counters.received === 0) {
            gained += 10;
            grant('good_neighbour');
          }
          state.counters.received++;
          break;
        default: break;
      }
      state.xp += gained;
      if (state.xp >= 1400) grant('postmaster');
      save();
      var after = rankFor(state.xp);
      var rankUp = after.min > before.min ? { from: before, to: after } : null;
      if (rankUp) emit('pm:rankup', { from: before, to: after });
      newBadges.forEach(function (b) { emit('pm:badge', { badge: b }); });
      emit('pm:xp', { event: event, gained: gained, total: state.xp });
      return { xp: state.xp, gained: gained, rankUp: rankUp, newBadges: newBadges };
    }
  };
})();
