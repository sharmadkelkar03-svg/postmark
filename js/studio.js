(function () {
  var PM = window.PM = window.PM || {};
  var rootEl = null, sourceCanvas = null, currentPreset = 'mono-dither', current = null;
  var previewCanvas = null;

  function pickDefaultPreset() {
    var unlocked = PM.stamp.unlockedPresets(PM.game.state().xp);
    return unlocked.length ? unlocked[0].id : PM.stamp.presets[0].id;
  }

  function syncPresets() {
    var strip = rootEl && rootEl.querySelector('#studio-presets');
    if (!strip) return;
    strip.querySelectorAll('.cam-preset').forEach(function (btn) {
      var active = btn.getAttribute('data-preset') === currentPreset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function renderPresetStrip() {
    var strip = rootEl && rootEl.querySelector('#studio-presets');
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
            if (PM.sound) PM.sound.play('error');
            PM.ui.toast(p.name + ' unlocks at ' + p.minRank + ' XP.', { type: 'warn' });
            return;
          }
          currentPreset = p.id;
          current = PM.stamp.settingsFor(p.id);
          syncPresets();
          renderPreview();
        }
      });
      if (sourceCanvas) {
        btn.appendChild(PM.ui.h('span', { class: 'cam-preset-swatch', 'aria-hidden': 'true' },
          PM.stamp.presetThumb(p, sourceCanvas, 48)));
      } else {
        var sw = PM.ui.h('span', { class: 'cam-preset-swatch', 'aria-hidden': 'true' });
        sw.style.background = 'linear-gradient(135deg,' + p.colors[0] + ' 50%,' + p.colors[1] + ' 50%)';
        btn.appendChild(sw);
      }
      btn.appendChild(PM.ui.h('span', { class: 'cam-preset-name', text: p.name }));
      if (!unlocked) btn.appendChild(PM.ui.h('span', { class: 'cam-preset-lock', 'aria-hidden': 'true', text: 'LOCK' }));
      strip.appendChild(btn);
    });
  }

  function renderPreview() {
    if (!previewCanvas) return;
    var size = 520;
    if (sourceCanvas) {
      PM.stamp.render(previewCanvas, sourceCanvas, { settings: current || PM.stamp.settingsFor(currentPreset), width: size, height: size });
    } else {
      var ctx = previewCanvas.getContext('2d');
      previewCanvas.width = size; previewCanvas.height = size;
      ctx.clearRect(0, 0, size, size);
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--surface2').trim() || '#1E2128';
      ctx.fillRect(0, 0, size, size);
    }
  }

  function loadFromFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        c.getContext('2d').drawImage(img, 0, 0);
        sourceCanvas = c;
        current = current || PM.stamp.settingsFor(currentPreset);
        showEditor();
        renderPresetStrip();
        renderPreview();
      };
      img.onerror = function () { PM.ui.toast('Could not load that image.', { type: 'warn' }); };
      img.src = String(e.target.result || '');
    };
    reader.readAsDataURL(file);
  }

  function showEditor() {
    var empty = rootEl.querySelector('#studio-empty');
    var editor = rootEl.querySelector('#studio-editor');
    if (empty) empty.hidden = !!sourceCanvas;
    if (editor) editor.hidden = !sourceCanvas;
  }

  function canvasToBlob(canvas, type) {
    return new Promise(function (resolve) { canvas.toBlob(function (b) { resolve(b); }, type || 'image/png'); });
  }

  function saveStamp() {
    if (!sourceCanvas) { PM.ui.toast('No image to save yet.', { type: 'warn' }); return; }
    var settings = current || PM.stamp.settingsFor(currentPreset);
    var rarity = PM.stamp.rarityFor(settings);
    var out = document.createElement('canvas');
    PM.stamp.render(out, sourceCanvas, { settings: settings, width: 1080, height: 1080 });
    var thumb = document.createElement('canvas');
    PM.stamp.render(thumb, sourceCanvas, { settings: settings, width: 320, height: 320 });

    canvasToBlob(out, 'image/png').then(function (blob) {
      return canvasToBlob(thumb, 'image/png').then(function (thumbBlob) {
        var id = 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
        var stamp = {
          id: id,
          createdAt: Date.now(),
          png: blob,
          thumb: thumbBlob,
          src: blob,
          settings: Object.assign({ border: 'perforate' }, settings),
          meta: { title: 'Camera stamp', rarity: rarity, code: 'PM-' + Date.now().toString(36).toUpperCase().slice(-6) }
        };
        return PM.db.putStamp(stamp).then(function () {
          PM.game.award('seal', { rarity: rarity, border: settings.border, collectionCount: undefined });
          PM.ui.celebrate('seal', { gained: 20 });
          PM.ui.toast('Stamp saved to your album.', { type: 'good' });
          PM.game.award('tryPart', { type: 'border', id: settings.border });
          var link = rootEl && rootEl.querySelector('#studio-editor-link');
          if (link) { link.href = '#/editor?id=' + encodeURIComponent(id); link.hidden = false; }
          renderPresetStrip();
        });
      });
    }).catch(function () {
      if (PM.sound) PM.sound.play('error');
      PM.ui.toast('Could not save stamp.', { type: 'warn' });
    });
  }

  function downloadStamp() {
    if (!sourceCanvas) { PM.ui.toast('No image to download yet.', { type: 'warn' }); return; }
    var out = document.createElement('canvas');
    PM.stamp.render(out, sourceCanvas, { settings: current || PM.stamp.settingsFor(currentPreset), width: 1080, height: 1080 });
    out.toBlob(function (blob) {
      if (!blob) { PM.ui.toast('Download failed.', { type: 'warn' }); return; }
      var a = document.createElement('a');
      var url = URL.createObjectURL(blob);
      a.href = url; a.download = 'postmark-stamp.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      PM.game.award('downloadFirst');
    }, 'image/png');
  }

  PM.router.register('studio', {
    mount: function (root) {
      rootEl = root;
      sourceCanvas = null;
      var handoff = PM.handoff;
      if (handoff && handoff.canvas) {
        sourceCanvas = handoff.canvas;
        if (handoff.settings && handoff.settings.preset) currentPreset = handoff.settings.preset;
        current = handoff && handoff.settings && handoff.settings.preset ? Object.assign({}, handoff.settings) : PM.stamp.settingsFor(currentPreset);
        PM.handoff = null;
      }
      if (!PM.stamp.isUnlocked(PM.stamp.presetById(currentPreset), PM.game.state().xp)) {
        currentPreset = pickDefaultPreset();
        current = PM.stamp.settingsFor(currentPreset);
      }
      current = current || PM.stamp.settingsFor(currentPreset);

      root.innerHTML =
        '<section class="page studio-page">' +
          '<div class="studio-head">' +
            '<div>' +
              '<span class="bracket-label">&lt;STAMP_STUDIO&gt;_</span>' +
              '<h1 data-main-heading>STUDIO</h1>' +
            '</div>' +
            '<div class="studio-toolbar">' +
              '<a class="btn btn-ghost" href="#/camera" aria-label="Open camera">' + PM.config.icons.camera + '<span>Camera</span></a>' +
              '<label class="btn btn-ghost" for="studio-upload">' + PM.config.icons.snap + '<span>Upload</span></label>' +
              '<input id="studio-upload" class="screen-reader-only" type="file" accept="image/*">' +
            '</div>' +
          '</div>' +
          '<div id="studio-empty" class="empty-state"' + (sourceCanvas ? ' hidden' : '') + '>' +
            '<div class="empty-art stamp-frame"><img data-art-slot src="assets/illustrations/studio-desk.svg" data-art="studio-desk" alt="Illustration of a stamp desk" onerror="this.replaceWith(fallback(this))"></div>' +
            '<p>Capture a photo in Camera or upload one to start making a stamp.</p>' +
            '<p class="hand">↳ your press is ready</p>' +
            '<a class="btn btn-primary" href="#/camera">Open Camera</a>' +
          '</div>' +
          '<div id="studio-editor" class="studio-editor panel"' + (sourceCanvas ? '' : ' hidden') + '>' +
            '<div class="studio-preview-wrap">' +
              '<canvas id="studio-preview" class="studio-preview" width="520" height="520" aria-label="Stamp preview"></canvas>' +
            '</div>' +
            '<div class="cam-filter-block">' +
              '<div class="cam-filter-head"><span class="eyebrow">Presets</span><span class="cam-filter-hint mono">tap to apply · from your photo</span></div>' +
              '<div class="cam-presets" id="studio-presets" role="listbox" aria-label="Stamp presets" tabindex="0"></div>' +
            '</div>' +
            '<div class="studio-actions">' +
              '<button type="button" class="btn btn-primary" id="studio-save" data-sound="seal">Save to album</button>' +
              '<button type="button" class="btn btn-ghost" id="studio-download" data-sound="pop">Download PNG</button>' +
              '<a class="btn btn-ghost" id="studio-editor-link" href="#/editor" hidden>Open in Editor</a>' +
            '</div>' +
          '</div>' +
        '</section>';

      previewCanvas = root.querySelector('#studio-preview');
      renderPresetStrip();
      syncPresets();
      renderPreview();
      showEditor();

      root.querySelector('#studio-upload').addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) loadFromFile(f);
        e.target.value = '';
      });
      var saveBtn = root.querySelector('#studio-save');
      var dlBtn = root.querySelector('#studio-download');
      if (saveBtn) saveBtn.addEventListener('click', saveStamp);
      if (dlBtn) dlBtn.addEventListener('click', downloadStamp);
    },
    unmount: function () {
      rootEl = null; sourceCanvas = null; previewCanvas = null; current = null;
    }
  });
})();