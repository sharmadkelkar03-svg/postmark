(function () {
  var PM = window.PM = window.PM || {};
  var stream = null, raf = 0, lastDraw = 0, mounted = false, facing = 'environment';
  var video = null, preview = null, rootEl = null, statusEl = null;
  var currentPreset = 'mono-dither';
  var capturing = false;

  function stopStream() {
    if (stream) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      stream = null;
    }
  }

  function canCamera() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  function isFileProtocol() {
    return location.protocol === 'file:';
  }

  function pickDefaultPreset() {
    var unlocked = PM.stamp.unlockedPresets(PM.game.state().xp);
    return unlocked.length ? unlocked[0].id : PM.stamp.presets[0].id;
  }

  function currentSettings() {
    var s = PM.stamp.settingsFor(currentPreset);
    s.facing = facing;
    return s;
  }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg || '';
  }

  function renderPresetStrip() {
    var strip = rootEl.querySelector('#cam-presets');
    if (!strip) return;
    var xp = PM.game.state().xp;
    strip.innerHTML = '';
    PM.stamp.presets.forEach(function (p) {
      var unlocked = PM.stamp.isUnlocked(p, xp);
      var btn = PM.ui.h('button', {
        type: 'button',
        class: 'cam-preset' + (p.id === currentPreset ? ' is-active' : '') + (!unlocked ? ' is-locked' : ''),
        'data-preset': p.id,
        'aria-pressed': String(p.id === currentPreset),
        'aria-label': p.name + (!unlocked ? ' (locked)' : ''),
        title: unlocked ? p.name : p.name + ' — unlock at ' + p.minRank + ' XP',
        onclick: function () {
          if (!PM.stamp.isUnlocked(p, PM.game.state().xp)) {
            PM.ui.toast(p.name + ' unlocks at ' + p.minRank + ' XP.', { type: 'warn' });
            return;
          }
          currentPreset = p.id;
          syncPresets();
        }
      },
        PM.ui.h('span', { class: 'cam-preset-swatch', 'aria-hidden': 'true' }),
        PM.ui.h('span', { class: 'cam-preset-name', text: p.name }),
        !unlocked ? PM.ui.h('span', { class: 'cam-preset-lock', 'aria-hidden': 'true', text: 'LOCK' }) : null
      );
      // paint swatch
      var sw = btn.querySelector('.cam-preset-swatch');
      if (sw) {
        sw.style.background = 'linear-gradient(135deg,' + p.colors[0] + ' 50%,' + p.colors[1] + ' 50%)';
      }
      strip.appendChild(btn);
    });
  }

  function syncPresets() {
    var strip = rootEl && rootEl.querySelector('#cam-presets');
    if (!strip) return;
    strip.querySelectorAll('.cam-preset').forEach(function (btn) {
      var active = btn.getAttribute('data-preset') === currentPreset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
      if (active) btn.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: PM.ui.reducedMotion() ? 'auto' : 'smooth' });
    });
  }

  function movePreset(dir) {
    var xp = PM.game.state().xp;
    var unlocked = PM.stamp.presets.filter(function (p) { return PM.stamp.isUnlocked(p, xp); });
    if (!unlocked.length) return;
    var idx = 0;
    for (var i = 0; i < unlocked.length; i++) if (unlocked[i].id === currentPreset) { idx = i; break; }
    idx = (idx + dir + unlocked.length) % unlocked.length;
    currentPreset = unlocked[idx].id;
    syncPresets();
  }

  function drawLoop(ts) {
    if (!mounted) return;
    raf = requestAnimationFrame(drawLoop);
    if (document.hidden) return;
    if (!video || !preview || !stream) return;
    if (video.readyState < 2) return;
    if (ts - lastDraw < 66) return; // ~15fps
    lastDraw = ts;
    var size = 320;
    PM.stamp.render(preview, video, { preset: currentPreset, width: size, height: size, pad: 18 });
  }

  function startCamera() {
    if (!canCamera()) { showFallback('Camera API is not available in this browser.'); return; }
    setStatus('Requesting camera…');
    stopStream();
    var constraints = { video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false };
    navigator.mediaDevices.getUserMedia(constraints).then(function (s) {
      if (!mounted) { s.getTracks().forEach(function (t) { t.stop(); }); return; }
      stream = s;
      video.srcObject = s;
      return video.play().catch(function () {});
    }).then(function () {
      if (!mounted) return;
      setStatus('');
      var wrap = rootEl.querySelector('#cam-viewfinder-wrap');
      if (wrap) wrap.classList.remove('is-fallback');
      var fb = rootEl.querySelector('#cam-fallback');
      if (fb) fb.hidden = true;
      var live = rootEl.querySelector('#cam-live');
      if (live) live.hidden = false;
    }).catch(function (err) {
      if (!mounted) return;
      var name = err && err.name || '';
      var msg = 'Camera unavailable.';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') msg = 'Camera permission was denied.';
      else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') msg = 'No camera was found on this device.';
      else if (name === 'NotReadableError' || name === 'TrackStartError') msg = 'Camera is in use by another app.';
      else if (isFileProtocol()) msg = 'Browsers often block camera access from file:// pages.';
      showFallback(msg);
    });
  }

  function showFallback(reason) {
    stopStream();
    var live = rootEl.querySelector('#cam-live');
    if (live) live.hidden = true;
    var fb = rootEl.querySelector('#cam-fallback');
    if (fb) {
      fb.hidden = false;
      var reasonEl = fb.querySelector('#cam-fallback-reason');
      if (reasonEl) reasonEl.textContent = reason || 'Camera unavailable.';
      var fileNote = fb.querySelector('#cam-file-note');
      if (fileNote) fileNote.hidden = !isFileProtocol();
    }
    var wrap = rootEl.querySelector('#cam-viewfinder-wrap');
    if (wrap) wrap.classList.add('is-fallback');
    setStatus('');
  }

  function handleUpload(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        var ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0);
        handoffToStudio(c);
      };
      img.onerror = function () { PM.ui.toast('Could not load that image.', { type: 'warn' }); };
      img.src = String(e.target.result || '');
    };
    reader.onerror = function () { PM.ui.toast('Could not read that file.', { type: 'warn' }); };
    reader.readAsDataURL(file);
  }

  function handoffToStudio(sourceCanvas) {
    PM.handoff = { canvas: sourceCanvas, settings: currentSettings(), ts: Date.now() };
    PM.game.award('capture');
    PM.router.go('/studio');
  }

  function doCapture() {
    if (capturing) return;
    if (!stream || !video || video.readyState < 2) {
      PM.ui.toast('Camera is not ready yet.', { type: 'warn' });
      return;
    }
    capturing = true;
    var shutter = rootEl.querySelector('#cam-shutter');
    if (shutter) shutter.classList.add('is-pressing');
    // white flash
    var flash = rootEl.querySelector('#cam-flash');
    if (flash) {
      flash.classList.remove('is-flashing');
      void flash.offsetWidth;
      flash.classList.add('is-flashing');
    }

    window.setTimeout(function () {
      try {
        var vw = video.videoWidth || 1280;
        var vh = video.videoHeight || 1280;
        var full = document.createElement('canvas');
        full.width = vw;
        full.height = vh;
        var ctx = full.getContext('2d');
        ctx.drawImage(video, 0, 0, vw, vh);
        handoffToStudio(full);
      } catch (e) {
        PM.ui.toast('Capture failed. Try again.', { type: 'warn' });
        capturing = false;
        if (shutter) shutter.classList.remove('is-pressing');
      }
    }, PM.ui.reducedMotion() ? 0 : 120);
  }

  function onVis() {
    if (!mounted) return;
    // loop checks document.hidden; no extra work needed, but we can reset timing
    if (!document.hidden) lastDraw = 0;
  }

  function onKey(e) {
    if (!mounted) return;
    var tag = (e.target && e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); movePreset(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); movePreset(1); }
  }

  PM.router.register('camera', {
    mount: function (root) {
      mounted = true;
      capturing = false;
      lastDraw = 0;
      rootEl = root;
      if (!PM.stamp.isUnlocked(PM.stamp.presetById(currentPreset), PM.game.state().xp)) {
        currentPreset = pickDefaultPreset();
      }
      var prompt = PM.game.dailyPrompt();
      root.innerHTML =
        '<section class="page cam-page">' +
          '<div class="cam-head">' +
            '<div>' +
              '<span class="bracket-label">&lt;CAMERA&gt;_</span>' +
              '<h1 data-main-heading>CAMERA</h1>' +
            '</div>' +
            '<p class="hand cam-head-note">↳ live stamp preview</p>' +
          '</div>' +
          '<div class="cam-shell panel">' +
            '<div class="cam-viewfinder-wrap" id="cam-viewfinder-wrap">' +
              '<div class="cam-prompt chip" id="cam-prompt"><span class="cam-prompt-dot" aria-hidden="true"></span><span class="cam-prompt-text"></span></div>' +
              '<div class="cam-live" id="cam-live">' +
                '<div class="cam-preview-frame">' +
                  '<canvas id="cam-preview" class="cam-preview" width="320" height="320" aria-label="Live stamp preview"></canvas>' +
                  '<div class="cam-flash" id="cam-flash" aria-hidden="true"></div>' +
                '</div>' +
                '<div class="cam-live-controls">' +
                  '<button type="button" class="btn btn-ghost cam-flip" id="cam-flip" data-sound="flip" aria-label="Flip camera">Flip</button>' +
                  '<span class="cam-status mono" id="cam-status" aria-live="polite"></span>' +
                '</div>' +
              '</div>' +
              '<div class="cam-fallback" id="cam-fallback" hidden>' +
                '<div class="cam-fallback-card">' +
                  '<span class="bracket-label">&lt;NO_CAMERA&gt;_</span>' +
                  '<h2>Camera unavailable</h2>' +
                  '<p id="cam-fallback-reason" class="cam-fallback-reason"></p>' +
                  '<p id="cam-file-note" class="cam-file-note" hidden>Browsers often block camera access on file:// pages. For the live viewfinder, open this site from a local server. You can still upload a photo below.</p>' +
                  '<label class="btn btn-primary cam-upload-btn" for="cam-upload">Upload a photo instead</label>' +
                  '<input id="cam-upload" class="screen-reader-only" type="file" accept="image/*" capture="environment">' +
                  '<p class="hand cam-fallback-hand">↳ a photo from your roll works just as well</p>' +
                '</div>' +
              '</div>' +
            '</div>' +
            '<div class="cam-filter-block">' +
              '<div class="cam-filter-head"><span class="eyebrow">Filters</span><span class="cam-filter-hint mono">swipe / arrows</span></div>' +
              '<div class="cam-presets" id="cam-presets" role="listbox" aria-label="Stamp filter presets" tabindex="0"></div>' +
            '</div>' +
            '<div class="cam-shutter-row">' +
              '<button type="button" class="cam-shutter" id="cam-shutter" data-sound="shutter" aria-label="Take photo">' +
                '<span class="cam-shutter-ring" aria-hidden="true"></span>' +
                '<span class="cam-shutter-core" aria-hidden="true"></span>' +
              '</button>' +
              '<p class="hand cam-shutter-note">↳ press to seal</p>' +
            '</div>' +
          '</div>' +
        '</section>';

      var promptText = root.querySelector('.cam-prompt-text');
      if (promptText) promptText.textContent = prompt;
      preview = root.querySelector('#cam-preview');
      statusEl = root.querySelector('#cam-status');
      video = document.createElement('video');
      video.setAttribute('playsinline', '');
      video.setAttribute('autoplay', '');
      video.muted = true;

      renderPresetStrip();
      syncPresets();

      root.querySelector('#cam-shutter').addEventListener('click', doCapture);
      root.querySelector('#cam-flip').addEventListener('click', function () {
        facing = facing === 'environment' ? 'user' : 'environment';
        startCamera();
      });
      root.querySelector('#cam-upload').addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) handleUpload(f);
        e.target.value = '';
      });
      var presetStrip = root.querySelector('#cam-presets');
      presetStrip.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); movePreset(-1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); movePreset(1); }
      });
      var touchX = 0, touchY = 0;
      presetStrip.addEventListener('touchstart', function (e) {
        var t = e.touches && e.touches[0]; if (!t) return;
        touchX = t.clientX; touchY = t.clientY;
      }, { passive: true });
      presetStrip.addEventListener('touchend', function (e) {
        var t = e.changedTouches && e.changedTouches[0]; if (!t) return;
        var dx = t.clientX - touchX, dy = t.clientY - touchY;
        if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          movePreset(dx < 0 ? 1 : -1);
        }
      }, { passive: true });

      document.addEventListener('visibilitychange', onVis);
      document.addEventListener('keydown', onKey);

      if (isFileProtocol()) {
        // Try anyway? Some browsers allow; but be graceful. We'll try and also show note on failure.
        // Proactively warn but still attempt.
      }
      startCamera();
      raf = requestAnimationFrame(drawLoop);
    },
    unmount: function () {
      mounted = false;
      cancelAnimationFrame(raf);
      raf = 0;
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      stopStream();
      if (video) { try { video.pause(); } catch (e) {} video.srcObject = null; }
      video = null; preview = null; rootEl = null; statusEl = null;
      capturing = false;
    }
  });
})();