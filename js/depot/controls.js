(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };

  function create(opts) {
    opts = opts || {};
    var keys = {}, actions = {}, enabled = true;
    var touch = { x: 0, y: 0, active: false, pointer: null, drift: false };
    var inputOut = { throttle: 0, steer: 0, handbrake: false };
    var base = null, knob = null, touchButtons = [];
    var wheelHandler = null, pinchDown = null, pinchMove = null, pinchUp = null;

    function active() { return enabled && (!opts.isActive || opts.isActive()); }
    function typing(el) {
      return !!(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable));
    }
    function fire(name) { actions[name] = true; if (opts.onAction) opts.onAction(name); }
    function onKeyDown(e) {
      if (!active() || typing(e.target)) return;
      var k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) !== -1) e.preventDefault();
      keys[k] = true;
      if (k === 'e' || k === 'enter') fire('interact');
      if (k === 'h') fire('horn');
      if (k === 'm' && !e.repeat) fire('mute');
      if (k === 'escape' && !e.repeat) fire('exit');
      if ((k === '?' || (k === '/' && e.shiftKey)) && !e.repeat) fire('help');
    }
    function onKeyUp(e) { keys[e.key.toLowerCase()] = false; }
    function onBlur() {
      keys = {};
      touch.x = 0; touch.y = 0; touch.active = false; touch.drift = false;
      if (knob) knob.style.setProperty('--jx', '0px');
      if (knob) knob.style.setProperty('--jy', '0px');
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    var host = opts.touchRoot || document.body;
    if (host && host.appendChild) {
      base = h('div', { class: 'depot-joystick', 'aria-label': 'Drive joystick', role: 'group' },
        h('span', { class: 'depot-joystick-cross', 'aria-hidden': 'true' }),
        knob = h('span', { class: 'depot-joystick-knob', 'aria-hidden': 'true' })
      );
      host.appendChild(base);
      function move(e) {
        if (!touch.active || (touch.pointer !== null && e.pointerId !== touch.pointer)) return;
        var r = base.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        var max = r.width * 0.36, len = Math.sqrt(dx * dx + dy * dy);
        if (len > max) { dx = dx / len * max; dy = dy / len * max; }
        touch.x = dx / max; touch.y = dy / max;
        knob.style.setProperty('--jx', dx.toFixed(1) + 'px');
        knob.style.setProperty('--jy', dy.toFixed(1) + 'px');
        if (e.cancelable) e.preventDefault();
      }
      base.addEventListener('pointerdown', function (e) {
        if (!active()) return;
        touch.active = true; touch.pointer = e.pointerId;
        try { base.setPointerCapture(e.pointerId); } catch (err) {}
        move(e);
      });
      base.addEventListener('pointermove', move);
      function end(e) {
        if (touch.pointer !== null && e.pointerId !== touch.pointer) return;
        touch.active = false; touch.pointer = null; touch.x = 0; touch.y = 0;
        knob.style.setProperty('--jx', '0px'); knob.style.setProperty('--jy', '0px');
      }
      base.addEventListener('pointerup', end);
      base.addEventListener('pointercancel', end);
      base.addEventListener('lostpointercapture', end);

      var act = h('button', {
        type: 'button', class: 'depot-touch-btn is-act', text: 'ACT',
        'aria-label': 'Enter building',
        onclick: function () { if (active()) fire('interact'); }
      });
      var horn = h('button', {
        type: 'button', class: 'depot-touch-btn is-horn', text: 'HORN',
        'aria-label': 'Sound the horn',
        onclick: function () { if (active()) fire('horn'); }
      });
      var drift = h('button', {
        type: 'button', class: 'depot-touch-btn is-drift', text: 'DRIFT',
        'aria-label': 'Hold to handbrake drift'
      });
      function driftOn(e) {
        if (!active()) return;
        touch.drift = true;
        try { drift.setPointerCapture(e.pointerId); } catch (err) {}
        if (e.cancelable) e.preventDefault();
      }
      function driftOff() { touch.drift = false; }
      drift.addEventListener('pointerdown', driftOn);
      drift.addEventListener('pointerup', driftOff);
      drift.addEventListener('pointercancel', driftOff);
      drift.addEventListener('lostpointercapture', driftOff);
      touchButtons.push(act, horn, drift);
      host.appendChild(act); host.appendChild(horn); host.appendChild(drift);
    }
    var pinchStart = null;
    if (opts.onWheel && opts.wheelTarget) {
      wheelHandler = function (e) {
        if (!active()) return;
        e.preventDefault();
        opts.onWheel(e.deltaY > 0 ? 3 : -3);
      };
      opts.wheelTarget.addEventListener('wheel', wheelHandler, { passive: false });
    }

    if (opts.wheelTarget && window.PointerEvent) {
      pinchDown = function (e) {
        if (!active() || e.pointerType === 'mouse') return;
        if (!pinchStart) pinchStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
      };
      pinchMove = function (e) {
        if (!pinchStart || !active() || e.pointerId !== pinchStart.id) return;
        var dy = e.clientY - pinchStart.y;
        if (Math.abs(dy) > 18 && opts.onWheel) { opts.onWheel(dy > 0 ? 2 : -2); pinchStart.y = e.clientY; }
      };
      pinchUp = function () { pinchStart = null; };
      opts.wheelTarget.addEventListener('pointerdown', pinchDown);
      opts.wheelTarget.addEventListener('pointermove', pinchMove);
      opts.wheelTarget.addEventListener('pointerup', pinchUp);
      opts.wheelTarget.addEventListener('pointercancel', pinchUp);
    }

    function getInput() {
      var up = keys.w || keys.arrowup, down = keys.s || keys.arrowdown;
      var left = keys.a || keys.arrowleft, right = keys.d || keys.arrowright;
      var throttle = (up ? 1 : 0) - (down ? 1 : 0);
      var steer = (right ? 1 : 0) - (left ? 1 : 0);
      if (touch.active) { throttle = -touch.y; steer = touch.x; }
      inputOut.throttle = throttle; inputOut.steer = steer;
      inputOut.handbrake = !!keys[' '] || !!touch.drift;
      return inputOut;
    }
    function consume(name) { var v = !!actions[name]; actions[name] = false; return v; }
    function destroy() {
      onBlur();
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (wheelHandler && opts.wheelTarget) opts.wheelTarget.removeEventListener('wheel', wheelHandler);
      if (pinchDown && opts.wheelTarget) opts.wheelTarget.removeEventListener('pointerdown', pinchDown);
      if (pinchMove && opts.wheelTarget) opts.wheelTarget.removeEventListener('pointermove', pinchMove);
      if (pinchUp && opts.wheelTarget) {
        opts.wheelTarget.removeEventListener('pointerup', pinchUp);
        opts.wheelTarget.removeEventListener('pointercancel', pinchUp);
      }
      if (base && base.parentNode) base.parentNode.removeChild(base);
      touchButtons.forEach(function (btn) { if (btn && btn.parentNode) btn.parentNode.removeChild(btn); });
      touchButtons = [];
    }
    return {
      getInput: getInput, consume: consume, fire: fire, destroy: destroy,
      setEnabled: function (v) { enabled = !!v; if (!v) onBlur(); },
      isEnabled: function () { return enabled; }
    };
  }
  D.controls = { create: create };
})();
