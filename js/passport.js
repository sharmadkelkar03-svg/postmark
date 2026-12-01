(function () {
  var PM = window.PM = window.PM || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var BADGE_KEY = 'pm_badge_dates_v1';
  var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  var RARITY_RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, mythic: 4 };
  var rootEl = null, mounted = false, loadSeq = 0, rendering = false, stampList = [];
  var badgeCache = null;

  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function dateKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function atMidnight(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function addDays(d, n) { var x = atMidnight(d); x.setDate(x.getDate() + n); return x; }
  function fromKey(k) {
    var bits = String(k || '').split('-');
    return new Date(Number(bits[0]), Number(bits[1]) - 1, Number(bits[2]));
  }
  function fmtDate(k) {
    var d = typeof k === 'string' ? fromKey(k) : new Date(Number(k) || Date.now());
    return pad(d.getDate()) + ' ' + MONTHS[d.getMonth()] + ' ' + String(d.getFullYear()).slice(-2);
  }

  function badgeDates() {
    if (badgeCache) return badgeCache;
    try {
      var parsed = JSON.parse(localStorage.getItem(BADGE_KEY) || '{}');
      badgeCache = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (e) { badgeCache = {}; }
    return badgeCache;
  }
  function badgeDate(id) {
    var map = badgeDates();
    if (!map[id]) {
      map[id] = dateKey(new Date());
      try { localStorage.setItem(BADGE_KEY, JSON.stringify(map)); } catch (e) { /* session only */ }
    }
    return map[id];
  }
  function bestStreak(days) {
    var sorted = (days || []).slice().sort();
    var best = 0, run = 0, prev = null;
    sorted.forEach(function (k) {
      var d = fromKey(k);
      if (isNaN(d.getTime())) return;
      run = (prev && Math.round((d - prev) / 86400000) === 1) ? run + 1 : 1;
      if (run > best) best = run;
      prev = d;
    });
    return best;
  }
  function rarityOf(s) { return String((s.meta && s.meta.rarity) || 'common').toLowerCase(); }
  function borderName(id) {
    var borders = PM.config.borders || [];
    for (var i = 0; i < borders.length; i++) if (borders[i].id === id) return borders[i].name;
    return id || '—';
  }
  function partsFor(rank, index) {
    var parts = PM.stamp.PARTS || [];
    var next = PM.config.ranks[index + 1];
    return parts.filter(function (p) {
      return p.minRank >= rank.min && (!next || p.minRank < next.min);
    });
  }
  function syncDispatch() {
    var s = PM.game.state(), today = dateKey(new Date());
    var sealed = s.daysSealed.indexOf(today) !== -1 || s.lastDay === today;
    if (sealed && s.dispatchDone.date !== today) PM.game.award('dispatchComplete');
    return PM.game.isDispatchDone();
  }

  function rankCard(s, rank, next) {
    var pct = Math.round(PM.game.progress() * 100);
    var xpTotal = h('span', { class: 'rank-xp-total mono', text: s.xp + ' XP' });
    PM.ui.countUp(xpTotal, s.xp, function (v) { return Math.round(v) + ' XP'; });
    var unlocks = h('div', { class: 'rank-unlocks' });
    PM.config.ranks.forEach(function (r, i) {
      var options = partsFor(r, i);
      var covers = (PM.config.journalCovers || []).filter(function (c) { return (c.minRank || 0) === r.min; });
      var list = h('div', { class: 'rank-option-list' });
      options.forEach(function (p) {
        list.appendChild(h('span', { class: 'rank-option', text: p.type + ': ' + p.name }));
      });
      covers.forEach(function (c) {
        list.appendChild(h('span', { class: 'rank-option', text: 'cover: ' + c.name }));
      });
      var cosmetic = null;
      (PM.config.rankCosmetics || []).forEach(function (c) { if (c.id === r.id) cosmetic = c; });
      if (cosmetic) {
        list.appendChild(h('span', {
          class: 'rank-option rank-cosmetic',
          style: { '--swatch': cosmetic.rug, '--swatch-2': cosmetic.lamp },
          text: 'room: rug / lamp / glow'
        }));
      }
      if (!options.length && !covers.length && !cosmetic) {
        list.appendChild(h('span', { class: 'rank-option', text: r.unlock }));
      }
      unlocks.appendChild(h('div', { class: 'rank-unlock' + (r.id === rank.id ? ' is-current' : '') },
        h('span', { class: 'mono rank-unlock-label', text: r.name.toUpperCase() + ' · ' + r.min + ' XP' }),
        h('p', { text: r.unlock }),
        list
      ));
    });
    return h('section', { class: 'panel rank-card', 'aria-labelledby': 'rank-card-title' },
      h('div', { class: 'rank-card-top' },
        h('div', {},
          h('span', { class: 'bracket-label', text: '<CURRENT_RANK>_' }),
          h('h2', { id: 'rank-card-title', text: rank.name.toUpperCase() })
        ),
        xpTotal
      ),
      h('span', {
        class: 'progress segmented rank-xp', role: 'progressbar',
        'aria-label': 'Experience towards next rank', 'aria-valuemin': '0', 'aria-valuemax': '100',
        'aria-valuenow': String(pct)
      }, h('span', { class: 'progress-fill', style: { width: pct + '%' } })),
      h('div', { class: 'rank-next mono' },
        h('span', { text: next ? (Math.max(0, next.min - s.xp) + ' XP TO ' + next.name.toUpperCase()) : 'MAX RANK REACHED' }),
        h('span', { text: next ? next.min + ' XP' : '★' })
      ),
      h('div', { class: 'rank-unlock-head' }, h('span', { class: 'eyebrow', text: 'Unlocks by rank' })),
      unlocks
    );
  }

  function ladder(rank, xp) {
    var wrap = h('div', { class: 'rank-ladder', 'aria-label': 'Rank ladder' });
    PM.config.ranks.forEach(function (r) {
      var state = r.min > xp ? 'is-locked' : (r.id === rank.id ? 'is-current' : 'is-earned');
      wrap.appendChild(h('div', { class: 'rank-step ' + state },
        h('span', { class: 'rank-step-name', text: r.name }),
        h('span', { class: 'rank-step-xp mono', text: r.min + ' XP' }),
        h('span', { class: 'rank-step-mark', 'aria-hidden': 'true' })
      ));
    });
    return h('section', { class: 'passport-block', 'aria-labelledby': 'ladder-title' },
      h('div', { class: 'section-head' },
        h('div', {},
          h('span', { class: 'bracket-label', text: '<RANK_LADDER>_' }),
          h('h2', { id: 'ladder-title', text: 'THE ROUTE.' })
        ),
        h('p', { class: 'hand', text: '↳ five stops, one stamp at a time' })
      ), wrap);
  }

  function streakCard(s) {
    var today = new Date(), todayKey = dateKey(today);
    var mondayOffset = (today.getDay() + 6) % 7;
    var end = addDays(today, 6 - mondayOffset);
    var start = addDays(end, -34);
    var cal = h('div', { class: 'streak-calendar', role: 'grid', 'aria-label': 'Five week sealing calendar' });
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach(function (day) {
      cal.appendChild(h('span', { class: 'cal-weekday mono', 'aria-hidden': 'true', text: day }));
    });
    for (var i = 0; i < 35; i++) {
      var d = addDays(start, i), k = dateKey(d);
      var sealed = s.daysSealed.indexOf(k) !== -1 || s.lastDay === k;
      var cell = h('span', {
        class: 'cal-day' + (sealed ? ' is-sealed' : '') + (k === todayKey ? ' is-today' : '') + (d > today ? ' is-future' : ''),
        role: 'gridcell',
        'aria-label': fmtDate(k) + (sealed ? ', sealed' : ', empty')
      });
      if (sealed) cell.appendChild(h('span', { class: 'cal-postmark mono', text: String(d.getDate()) }));
      else cell.appendChild(h('span', { class: 'cal-empty', 'aria-hidden': 'true', text: '·' }));
      cal.appendChild(cell);
    }
    var current = PM.game.streak();
    return h('section', { class: 'panel streak-card', 'aria-labelledby': 'streak-title' },
      h('div', { class: 'streak-head' },
        h('div', {},
          h('span', { class: 'bracket-label', text: '<SEAL_CALENDAR>_' }),
          h('h2', { id: 'streak-title', text: 'FIVE WEEKS.' })
        ),
        h('div', { class: 'streak-numbers' },
          h('span', {}, h('strong', { text: String(current) }), h('small', { class: 'mono', text: 'CURRENT' })),
          h('span', {}, h('strong', { text: String(bestStreak(s.daysSealed)) }), h('small', { class: 'mono', text: 'BEST' }))
        )
      ), cal);
  }

  function dispatchCard(s) {
    var done = PM.game.isDispatchDone();
    return h('section', { class: 'panel dispatch-card' + (done ? ' is-done' : ''), 'aria-labelledby': 'dispatch-title' },
      h('span', { class: 'bracket-label', text: '<DAILY_DISPATCH>_' }),
      h('h2', { id: 'dispatch-title', text: 'TODAY’S RUN.' }),
      h('p', { class: 'dispatch-prompt hand', text: '↳ ' + PM.game.dailyPrompt() }),
      h('div', { class: 'dispatch-status mono' },
        h('span', { text: done ? 'STATUS: SEALED' : 'STATUS: OPEN' }),
        h('strong', { text: '+25 XP' })
      ),
      done
        ? h('span', { class: 'chip chip-solid dispatch-chip', text: 'DISPATCH COMPLETE' })
        : h('a', { class: 'btn btn-primary', href: '#/camera' }, 'Seal a stamp today')
    );
  }

  function badgeGrid(s) {
    var wrap = h('div', { class: 'badge-grid' });
    PM.config.badges.forEach(function (b) {
      var earned = s.badges.indexOf(b.id) !== -1;
      var card = h('article', { class: 'badge-card ' + (earned ? 'is-earned' : 'is-locked') },
        h('div', { class: 'medal ' + (earned ? 'is-earned' : 'is-locked'), html: b.icon }),
        h('h3', { text: b.name }),
        h('p', { class: 'badge-hint', text: earned ? 'Earned ' + fmtDate(badgeDate(b.id)) : b.hint })
      );
      wrap.appendChild(card);
    });
    return h('section', { class: 'passport-block', 'aria-labelledby': 'badges-title' },
      h('div', { class: 'section-head' },
        h('div', {},
          h('span', { class: 'bracket-label', text: '<BADGE_CASE>_' }),
          h('h2', { id: 'badges-title', text: 'MARKS EARNED.' })
        ),
        h('p', { class: 'hand', text: '↳ ' + s.badges.length + '/' + PM.config.badges.length + ' collected' })
      ), wrap);
  }

  function statsGrid(s) {
    var rarest = null;
    stampList.forEach(function (stamp) {
      if (!rarest || (RARITY_RANK[rarityOf(stamp)] || 0) > (RARITY_RANK[rarityOf(rarest)] || 0)) rarest = stamp;
    });
    var borders = {}, bestId = '', bestCount = 0;
    stampList.forEach(function (stamp) {
      var id = (stamp.settings && stamp.settings.border) || '';
      if (!id) return;
      borders[id] = (borders[id] || 0) + 1;
      if (borders[id] > bestCount) { bestCount = borders[id]; bestId = id; }
    });
    var items = [
      { label: 'TOTAL STAMPS', value: String(stampList.length) },
      { label: 'RAREST STAMP', value: rarest ? ((rarest.meta && rarest.meta.title) || 'Untitled') : '—', sub: rarest ? rarityOf(rarest) : '' },
      { label: 'FAVOURITE BORDER', value: bestId ? borderName(bestId) : '—' },
      { label: 'NOTES WRITTEN', value: String(s.counters.notes || 0) },
      { label: 'JOURNAL ENTRIES', value: String(s.counters.entries || 0) },
      { label: 'CAMERA CAPTURES', value: String(s.counters.captures || 0) },
      { label: 'PARCELS SHIPPED', value: String(s.counters.shipped || 0) },
      { label: 'PARCELS RECEIVED', value: String(s.counters.received || 0) },
      { label: 'DISTANCE DRIVEN', value: String(Math.round(s.counters.driven || 0)), sub: 'toy-town units' }
    ];
    var wrap = h('div', { class: 'stats-grid' });
    items.forEach(function (item) {
      var value = h('strong', { class: 'stat-value', text: item.value });
      if (/^\d+$/.test(item.value)) PM.ui.countUp(value, Number(item.value));
      wrap.appendChild(h('div', { class: 'stat' },
        h('span', { class: 'eyebrow', text: item.label }),
        value,
        item.sub ? h('span', { class: 'mono stat-sub', text: item.sub }) : null
      ));
    });
    return h('section', { class: 'passport-block', 'aria-labelledby': 'stats-title' },
      h('div', { class: 'section-head' },
        h('div', {},
          h('span', { class: 'bracket-label', text: '<POSTAL_STATS>_' }),
          h('h2', { id: 'stats-title', text: 'THE RECORD.' })
        ),
        h('p', { class: 'hand', text: '↳ every mark counts' })
      ), wrap);
  }

  function moodsCard(s) {
    var defs = (PM.config && PM.config.roomMoods) || [];
    var used = s.moodEntries || [], counts = s.moodCounts || {}, rank = PM.game.rank();
    var grid = h('div', { class: 'mood-record-grid' });
    defs.forEach(function (d) {
      var n = Number(counts[d.id]) || 0;
      var known = used.indexOf(d.id) !== -1;
      var locked = rank.min < (d.minRank || 0);
      grid.appendChild(h('div', {
        class: 'mood-record' + (known ? ' is-known' : '') + (locked ? ' is-locked' : ''),
        style: { '--mood-paper': d.paper, '--mood-ink': d.ink }
      },
        h('span', { class: 'mood-record-icon mono', 'aria-hidden': 'true', text: d.icon || '·' }),
        h('strong', { text: d.name }),
        h('span', {
          class: 'mono mood-record-count',
          text: known ? (n + (n === 1 ? ' ENTRY' : ' ENTRIES'))
            : (locked ? ((d.minRank || 0) + ' XP') : 'NOT YET')
        })
      ));
    });
    return h('section', { class: 'passport-block', 'aria-labelledby': 'moods-title' },
      h('div', { class: 'section-head' },
        h('div', {},
          h('span', { class: 'bracket-label', text: '<MOOD_RECORD>_' }),
          h('h2', { id: 'moods-title', text: 'THE WEATHER.' })
        ),
        h('p', { class: 'hand', text: '↳ ' + used.length + '/' + defs.length + ' moods written' })
      ), grid);
  }

  function refresh() {
    if (!mounted || rendering || !rootEl) return;
    rendering = true;
    syncDispatch();
    var s = PM.game.state(), rank = PM.game.rank(), next = PM.game.nextRank();
    var host = rootEl.querySelector('#passport-content');
    if (host) {
      host.innerHTML = '';
      host.appendChild(rankCard(s, rank, next));
      host.appendChild(ladder(rank, s.xp));
      host.appendChild(h('div', { class: 'passport-two-col' }, streakCard(s), dispatchCard(s)));
      host.appendChild(badgeGrid(s));
      host.appendChild(statsGrid(s));
      host.appendChild(moodsCard(s));
    }
    rendering = false;
  }
  function showSkeleton() {
    if (!rootEl) return;
    var host = rootEl.querySelector('#passport-content');
    if (!host) return;
    host.innerHTML = '';
    for (var i = 0; i < 3; i++) {
      host.appendChild(h('div', { class: 'skeleton-card' },
        h('span', { class: 'skeleton', style: { width: '48%' } }),
        h('span', { class: 'skeleton' })));
    }
  }
  function loadStamps() {
    var token = ++loadSeq;
    showSkeleton();
    return PM.db.allStamps().then(function (list) {
      if (!mounted || token !== loadSeq) return;
      stampList = (list || []).filter(Boolean);
      refresh();
    }).catch(function () {
      if (!mounted || token !== loadSeq) return;
      stampList = [];
      refresh();
    });
  }

  function onXp() { refresh(); }
  function onBadge() { refresh(); }
  function onDemo() { loadStamps(); }
  function onReset() { loadStamps(); refresh(); }

  PM.router.register('passport', {
    mount: function (root) {
      rootEl = root;
      mounted = true;
      root.innerHTML = '';
      root.appendChild(h('section', { class: 'page passport-page' },
        h('header', { class: 'passport-head' },
          h('div', {},
            h('span', { class: 'bracket-label', text: '<POSTAL_PASSPORT>_' }),
            h('h1', { 'data-main-heading': '', text: 'PASSPORT' })
          ),
          h('p', { class: 'hand', text: '↳ your route, sealed and counted' })
        ),
        h('div', { id: 'passport-content', class: 'passport-content' })
      ));
      document.addEventListener('pm:xp', onXp);
      document.addEventListener('pm:badge', onBadge);
      document.addEventListener('pm:demo', onDemo);
      document.addEventListener('pm:reset', onReset);
      loadStamps();
    },
    unmount: function () {
      mounted = false;
      loadSeq++;
      document.removeEventListener('pm:xp', onXp);
      document.removeEventListener('pm:badge', onBadge);
      document.removeEventListener('pm:demo', onDemo);
      document.removeEventListener('pm:reset', onReset);
      rootEl = null;
      stampList = [];
    }
  });
})();
