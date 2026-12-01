(function () {
  var PM = window.PM = window.PM || {};
  var homeCleanup = null;

  function stampFigure(art, caption) {
    return '<figure class="float-stamp">' +
      '<div class="stamp-frame"><img data-art-slot src="assets/illustrations/' + art + '.svg" data-art="' + art + '" alt="Decorative hand-drawn stamp art" onerror="this.replaceWith(fallback(this))"></div>' +
      '<figcaption>' + caption + '</figcaption>' +
    '</figure>';
  }
  function homeMarkup() {
    var rank = PM.game.rank();
    var ladder = PM.config.ranks.map(function (r) {
      return '<div class="ladder-step' + (r.id === rank.id ? ' is-current' : '') + '">' +
        '<span class="ladder-name">' + r.name + '</span>' +
        '<span class="ladder-xp">' + r.min + ' XP</span>' +
        '<span class="ladder-mark"></span>' +
      '</div>';
    }).join('');
    var steps = [
      { n: '01', title: 'SNAP', icon: PM.config.icons.snap, copy: 'Pick a photo from your camera roll. Anything can carry a story.' },
      { n: '02', title: 'STAMP', icon: PM.config.icons.studio, copy: 'Choose an ink, a border and a note. Press it into a collectible stamp.' },
      { n: '03', title: 'COLLECT', icon: PM.config.icons.collect, copy: 'File it in your album, earn XP and climb the postal ranks.' }
    ].map(function (s) {
      return '<article class="panel step-card">' +
        '<span class="step-num">' + s.n + '</span>' +
        '<h3>' + s.title + '</h3><p>' + s.copy + '</p>' +
        '<span class="step-icon">' + s.icon + '</span>' +
      '</article>';
    }).join('');
    return '<section class="page home">' +
      '<div class="hero">' +
        '<div class="hero-copy">' +
          '<span class="bracket-label">&lt;FIELD_NOTES&gt;_</span>' +
          '<h1><span class="hero-line">STAMP YOUR</span><span class="hero-line accent-word">WORLD.</span></h1>' +
          '<p class="hero-sub">Turn any photo into a postage stamp. Collect them. Rank up.</p>' +
          '<div class="hero-actions">' +
            '<a class="btn btn-primary" href="#/studio">Make a stamp <span aria-hidden="true">→</span></a>' +
            '<a class="btn btn-ghost" href="#/album">Open album</a>' +
          '</div>' +
          '<p class="hand hero-note">↳ start with one ordinary thing</p>' +
        '</div>' +
        '<div class="hero-art" aria-label="Decorative stamp illustrations">' +
          stampFigure('stamp-aurora', 'aurora / 01') +
          stampFigure('stamp-harbor', 'harbor / 02') +
          stampFigure('stamp-circuit', 'circuit / 03') +
        '</div>' +
      '</div>' +
      '<section class="section" aria-labelledby="how-title">' +
        '<div class="section-head"><div><span class="bracket-label">&lt;PROCESS&gt;_</span><h2 id="how-title">THREE MOVES.</h2></div>' +
        '<p class="hand section-note">↳ no glue, no queues</p></div>' +
        '<div class="how-grid">' + steps + '</div>' +
      '</section>' +
      '<section class="section" aria-labelledby="ladder-title">' +
        '<div class="section-head"><div><span class="bracket-label">&lt;RANK_LADDER&gt;_</span><h2 id="ladder-title">CLIMB THE ROUTE.</h2></div>' +
        '<p class="hand section-note">↳ currently: ' + rank.name + '</p></div>' +
        '<div class="ladder">' + ladder + '</div>' +
      '</section>' +
      '<section class="section panel quest-card" aria-labelledby="quest-title">' +
        '<div>' +
          '<span class="bracket-label">&lt;FIRST_DISPATCH&gt;_</span>' +
          '<h2 id="quest-title">YOUR FIRST RUN.</h2>' +
          '<p class="hand">↳ ' + PM.game.dailyPrompt() + '</p>' +
        '</div>' +
        '<div>' +
          '<div class="quest-head"><span class="eyebrow">Quest progress</span><span class="quest-count" id="quest-count">0/3</span></div>' +
          '<span class="progress" id="quest-bar"><span class="progress-fill"></span></span>' +
          '<div class="quest-list" id="quest-list"></div>' +
        '</div>' +
      '</section>' +
      '<footer class="page-foot">' +
        '<div class="palette-strip" aria-hidden="true">' +
          '<i style="background:var(--bg)"></i><i style="background:var(--surface2)"></i><i style="background:var(--line)"></i>' +
          '<i style="background:var(--text)"></i><i style="background:var(--muted)"></i><i style="background:var(--accent)"></i>' +
          '<i style="background:var(--accent2)"></i><i style="background:var(--accent3)"></i>' +
        '</div>' +
        '<p class="credit">Interface Design Jury, NIFT Chennai</p>' +
      '</footer>' +
    '</section>';
  }

  function renderQuests(root) {
    var s = PM.game.state();
    var done = 0;
    var items = PM.config.quests.map(function (q) {
      var ok = !!q.check(s);
      if (ok) done++;
      return '<div class="quest-item' + (ok ? ' is-done' : '') + '">' +
        '<span class="quest-box" aria-hidden="true">' + (ok ? '×' : '') + '</span>' +
        '<span class="quest-label">' + q.label + '</span>' +
      '</div>';
    }).join('');
    var list = root.querySelector('#quest-list');
    if (list) list.innerHTML = items;
    var count = root.querySelector('#quest-count');
    if (count) count.textContent = done + '/' + PM.config.quests.length;
    var bar = root.querySelector('#quest-bar .progress-fill');
    if (bar) bar.style.width = (done / PM.config.quests.length * 100) + '%';
  }

  function attachParallax(root) {
    if (PM.ui.reducedMotion() || !window.matchMedia('(pointer: fine)').matches) return function () {};
    var hero = root.querySelector('.hero');
    var stamps = Array.prototype.slice.call(root.querySelectorAll('.float-stamp'));
    if (!hero) return function () {};
    function move(e) {
      var r = hero.getBoundingClientRect();
      var nx = (e.clientX - r.left) / r.width - .5;
      var ny = (e.clientY - r.top) / r.height - .5;
      stamps.forEach(function (s, i) {
        var depth = (i % 2 ? 1 : -1) * (12 + i * 7);
        s.style.setProperty('--px', (nx * depth).toFixed(1) + 'px');
        s.style.setProperty('--py', (ny * depth * .7).toFixed(1) + 'px');
      });
    }
    hero.addEventListener('pointermove', move, { passive: true });
    return function () { hero.removeEventListener('pointermove', move); };
  }

  function updateRankChip() {
    var chip = document.getElementById('rank-chip');
    if (!chip) return;
    var s = PM.game.state(), r = PM.game.rank(), next = PM.game.nextRank();
    chip.querySelector('.rank-chip-name').textContent = r.name;
    var xp = chip.querySelector('.rank-chip-xp');
    PM.ui.countUp(xp, s.xp, function (v) {
      return Math.round(v) + ' XP' + (next ? ' / ' + next.min : ' · MAX');
    });
    chip.querySelector('.progress-fill').style.width = (PM.game.progress() * 100) + '%';
    chip.setAttribute('aria-label', 'Rank ' + r.name + ', ' + s.xp + ' experience points' + (next ? ', next rank at ' + next.min : ''));
  }

  function positionIndicator() {
    ['nav-desktop', 'nav-mobile'].forEach(function (id) {
      var nav = document.getElementById(id);
      var ind = nav && nav.querySelector('.nav-indicator');
      var active = nav && nav.querySelector('[aria-current="page"]');
      if (!ind) return;
      if (!active) { ind.style.opacity = '0'; return; }
      ind.style.opacity = '1';
      ind.style.setProperty('--nav-x', active.offsetLeft + 'px');
      ind.style.setProperty('--nav-w', active.offsetWidth + 'px');
      ind.style.setProperty('--nav-h', active.offsetHeight + 'px');
    });
  }

  function buildShell() {
    document.getElementById('brand-name').textContent = PM.config.name;
    document.title = PM.config.name + ' — Stamp your world';
    var desk = document.getElementById('nav-desktop');
    var mob = document.getElementById('nav-mobile');
    if (desk) desk.appendChild(PM.ui.h('span', { class: 'nav-indicator', 'aria-hidden': 'true' }));
    if (mob) mob.appendChild(PM.ui.h('span', { class: 'nav-indicator', 'aria-hidden': 'true' }));
    PM.config.nav.forEach(function (n) {
      var content = n.icon + '<span>' + n.label + '</span>';
      desk.appendChild(PM.ui.h('a', { class: 'nav-link', href: n.hash, 'data-route': n.id, 'data-sound': 'nav', html: content }));
      mob.appendChild(PM.ui.h('a', { class: 'tab', href: n.hash, 'data-route': n.id, 'data-sound': 'nav', html: content }));
    });
    document.getElementById('settings-btn').addEventListener('click', function () { PM.ui.settings(); });
    document.getElementById('rank-chip').addEventListener('click', function () { PM.router.go('/passport'); });
    ['pm:xp', 'pm:rankup', 'pm:reset'].forEach(function (evt) { document.addEventListener(evt, updateRankChip); });
    document.addEventListener('pm:route', function () { requestAnimationFrame(positionIndicator); });
    window.addEventListener('resize', positionIndicator);
    positionIndicator();
    updateRankChip();
  }

  function boot() {
    PM.ui.init();
    buildShell();
    PM.router.register('home', {
      mount: function (root) {
        root.innerHTML = homeMarkup();
        renderQuests(root);
        homeCleanup = attachParallax(root);
        document.addEventListener('pm:xp', homeXpHandler);
        document.addEventListener('pm:reset', homeXpHandler);
      },
      unmount: function () {
        if (homeCleanup) { homeCleanup(); homeCleanup = null; }
        document.removeEventListener('pm:xp', homeXpHandler);
        document.removeEventListener('pm:reset', homeXpHandler);
      }
    });
    PM.router.start();
  }
  function homeXpHandler() {
    var root = document.getElementById('screen');
    if (root) renderQuests(root);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
