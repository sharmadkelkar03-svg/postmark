(function () {
  var PM = window.PM = window.PM || {};
  var routes = {}, current = null, currentName = '', currentParams = {}, seq = 0, started = false;
  function wait(ms) { return new Promise(function (r) { window.setTimeout(r, ms); }); }
  function parseHash() {
    var raw = (window.location.hash || '').replace(/^#\/?/, '');
    var bits = raw.split('?');
    var path = bits[0] || '';
    var parts = path.split('/').filter(Boolean);
    var params = {};
    (bits[1] || '').split('&').forEach(function (pair) {
      if (!pair) return;
      var kv = pair.split('=');
      try { params[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || ''); } catch (e) { /* ignore bad hash */ }
    });
    if (parts[1]) params.id = parts[1];
    return { name: parts[0] || 'home', params: params };
  }
  function updateNav(name) {
    document.querySelectorAll('[data-route]').forEach(function (el) {
      if (el.getAttribute('data-route') === name) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }
  function emit(name, detail) {
    try { document.dispatchEvent(new CustomEvent(name, { detail: detail })); }
    catch (e) { /* old browser */ }
  }
  function stagger(root) {
    if (PM.ui.reducedMotion()) return;
    var kids = root.children;
    for (var i = 0; i < kids.length && i < 12; i++) kids[i].style.setProperty('--i', String(i));
  }
  function render() {
    var token = ++seq;
    var parsed = parseHash();
    var route = routes[parsed.name] || routes.home;
    if (!route) return Promise.resolve();
    if (current && typeof current.unmount === 'function') {
      try { current.unmount(); } catch (e) { /* keep navigating */ }
    }
    // A route that owned the shared WebGL renderer is gone; free it before
    // the next route decides whether it needs a fresh context.
    if (PM.gl && PM.gl.disposeIfIdle) {
      try { PM.gl.disposeIfIdle(); } catch (e) { /* keep navigating */ }
    }
    var reduced = PM.ui.reducedMotion();
    var wipe = document.getElementById('px-wipe');
    if (!reduced && wipe) { wipe.classList.remove('is-active'); void wipe.offsetWidth; wipe.classList.add('is-active'); }
    return wait(reduced ? 0 : 125).then(function () {
      if (token !== seq) return;
      var screen = document.getElementById('screen');
      screen.innerHTML = '';
      screen.scrollTop = 0;
      try { route.mount(screen, parsed.params); } catch (e) {
        screen.innerHTML = '<section class="page"><h1>Route error</h1><p class="mono">This view could not be drawn.</p></section>';
      }
      current = route; currentName = parsed.name; currentParams = parsed.params;
      updateNav(parsed.name);
      stagger(screen);
      emit('pm:route', { name: parsed.name, params: parsed.params });
      var heading = screen.querySelector('h1, h2, [data-main-heading]');
      if (heading) {
        if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
      if (!reduced && wipe) return wait(125).then(function () {
        if (token === seq) wipe.classList.remove('is-active');
      });
    });
  }
  function start() {
    if (started) return;
    started = true;
    window.addEventListener('hashchange', render);
    if (!window.location.hash) window.location.replace('#/');
    render();
  }
  PM.router = {
    register: function (name, route) { routes[name] = route; return route; },
    start: start,
    go: function (path) { if (window.location.hash === '#' + path) render(); else window.location.hash = path; },
    render: render,
    parseHash: parseHash,
    current: function () { return { name: currentName, params: currentParams, route: current }; }
  };
})();
