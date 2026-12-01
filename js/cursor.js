(function () {
  var PM = window.PM = window.PM || {};
  var el = null, enabled = false, raf = 0;
  var tx = -100, ty = -100, cx = -100, cy = -100;
  var imprints = [];
  function finePointer() {
    return window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  }
  function style() {
    var s = PM.game.state().settings;
    return s.cursorStyle || 'stamp';
  }
  function variant() {
    var st = style();
    if (st === 'native') return 'native';
    if (st !== 'stamp') return st;
    return PM.game.state().settings.theme === 'cute' ? 'cute' : 'stamp';
  }
  function allowed() {
    return finePointer() && !!PM.game.state().settings.cursor && style() !== 'native' && !PM.ui.reducedMotion();
  }
  function build() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'pm-cursor';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  function loop() {
    if (!enabled) return;
    cx += (tx - cx) * .22; cy += (ty - cy) * .22;
    el.style.setProperty('--cx', cx.toFixed(1) + 'px');
    el.style.setProperty('--cy', cy.toFixed(1) + 'px');
    raf = requestAnimationFrame(loop);
  }
  function enable() {
    if (enabled || !allowed()) return;
    build(); enabled = true;
    el.dataset.style = variant();
    document.body.dataset.cursorStyle = variant();
    document.body.classList.add('has-pm-cursor');
    el.style.display = '';
    loop();
  }
  function disable() {
    if (!enabled) return;
    enabled = false;
    document.body.classList.remove('has-pm-cursor');
    if (el) el.style.display = 'none';
    cancelAnimationFrame(raf);
  }
  function update() {
    var v = variant();
    if (el) el.dataset.style = v;
    document.body.dataset.cursorStyle = v;
    if (allowed()) enable(); else disable();
  }
  function leaveImprint(x, y) {
    var node = document.createElement('span');
    node.className = 'ink-imprint';
    node.style.left = x + 'px'; node.style.top = y + 'px';
    node.style.setProperty('--rot', (Math.random() * 18 - 9).toFixed(1) + 'deg');
    document.body.appendChild(node);
    imprints.push(node);
    while (imprints.length > 12) {
      var old = imprints.shift();
      if (old.parentNode) old.parentNode.removeChild(old);
    }
    window.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
      var i = imprints.indexOf(node); if (i !== -1) imprints.splice(i, 1);
    }, 900);
  }
  function init() {
    document.addEventListener('pointermove', function (e) {
      if (!enabled) return;
      tx = e.clientX; ty = e.clientY;
      var t = e.target;
      var interactive = t && t.closest && t.closest('a,button,[role="button"],.chip,.tab,.nav-link,.btn,label.toggle,.rank-chip');
      var native = t && t.closest && t.closest('input,textarea,select');
      el.classList.toggle('over', !!interactive && !native);
      el.classList.toggle('native', !!native);
    }, { passive: true });
    document.addEventListener('pointerdown', function (e) {
      if (!enabled) return;
      el.classList.add('smash');
      if (e.pointerType !== 'touch') { cx = e.clientX; cy = e.clientY; }
    });
    document.addEventListener('pointerup', function () { if (el) el.classList.remove('smash'); });
    document.addEventListener('click', function (e) {
      if (!enabled) return;
      var t = e.target;
      if (t && t.closest && t.closest('input,textarea,select')) return;
      leaveImprint(e.clientX, e.clientY);
    });
    document.addEventListener('pointerleave', function () { if (el) el.style.opacity = '0'; });
    document.addEventListener('pointerenter', function () { if (el) el.style.opacity = ''; });
    document.addEventListener('pm:settings', update);
    document.addEventListener('visibilitychange', function () { if (document.hidden) disable(); else update(); });
    update();
  }
  PM.cursor = { init: init, update: update, enable: enable, disable: disable };
  init();
})();
