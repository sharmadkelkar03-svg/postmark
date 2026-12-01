(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var BUILTIN_ID = /^[a-z0-9-]{1,32}$/;
  var SHIP_ICONS = [
    { id: 'ship', glyph: '⛵', label: 'Sailboat' },
    { id: 'plane', glyph: '✈️', label: 'Aeroplane' },
    { id: 'train', glyph: '🚆', label: 'Train' },
    { id: 'van', glyph: '🚐', label: 'Van' },
    { id: 'mail', glyph: '✉️', label: 'Envelope' }
  ];
  var routeSeq = 0;

  function sound(name) { if (PM.sound) PM.sound.play(name); }
  function reduced() { return !!(PM.ui && PM.ui.reducedMotion()); }
  function settings() { return (PM.game && PM.game.state().settings) || {}; }
  function fromDefault() { return settings().senderName || (PM.cargo && PM.cargo.state().from) || ''; }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function sealedToday() {
    var s = PM.game && PM.game.state();
    if (!s) return false;
    return s.daysSealed.indexOf(todayKey()) !== -1 || s.lastDay === todayKey();
  }
  function uid(prefix) {
    return (prefix || 'pm') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }
  function kb(chars) { return (Number(chars) || 0) / 1024; }
  function sizeText(chars) { return kb(chars).toFixed(1) + ' KB'; }
  function paperName(id) {
    var want = String(id || '') === 'original' ? '' : String(id || '');
    var list = PM.decor && PM.decor.paperList ? PM.decor.paperList() : [];
    for (var i = 0; i < list.length; i++) if ((list[i].id || '') === want) return list[i].name;
    return id ? String(id) : 'Original';
  }
  function safePaper(id) {
    var value = String(id || '');
    if (!value || value === 'original') return '';
    var list = PM.decor && PM.decor.paperList ? PM.decor.paperList() : [];
    for (var i = 0; i < list.length; i++) if (list[i].id === value) return value;
    return '';
  }
  function sail() {
    if (D && typeof D.sail === 'function') return D.sail();
    if (D && D.world && typeof D.world.sailShip === 'function') return D.world.sailShip();
    return false;
  }

  // --- export dock ---------------------------------------------------------
  function shipChooser(selected, onChange) {
    var wrap = h('div', { class: 'dock-ship-chooser', role: 'group', 'aria-label': 'Choose a ship icon' });
    SHIP_ICONS.forEach(function (item) {
      var btn = h('button', {
        type: 'button', class: 'dock-ship-choice', 'data-ship': item.id,
        'aria-label': item.label + ' ship icon', 'aria-pressed': String(selected === item.id),
        text: item.glyph,
        onclick: function () {
          selected = item.id;
          Array.prototype.forEach.call(wrap.children, function (b) { b.setAttribute('aria-pressed', 'false'); });
          this.setAttribute('aria-pressed', 'true');
          sound('click');
          if (onChange) onChange(item);
        }
      });
      wrap.appendChild(btn);
    });
    return wrap;
  }

  function exportDialog() {
    if (!PM.share) { PM.ui.toast('Sharing is unavailable.', { type: 'warn' }); return Promise.resolve(false); }
    var toInput = h('input', {
      type: 'text', class: 'j-field', maxlength: '80', placeholder: 'Someone special (optional)',
      'aria-label': 'To whom is this parcel going?', 'data-autofocus': ''
    });
    var fromInput = h('input', {
      type: 'text', class: 'j-field', maxlength: '80', placeholder: 'Your name',
      'aria-label': 'Your name on the parcel', value: fromDefault()
    });
    var noteInput = h('textarea', {
      class: 'dock-note j-field', maxlength: '280', rows: '5',
      placeholder: 'A postcard note…', 'aria-label': 'Postcard message, up to 280 characters'
    });
    noteInput.value = PM.cargo && PM.cargo.state().note || '';
    var noteCount = h('span', { class: 'mono dock-note-count', text: noteInput.value.length + ' / 280' });
    var selectedShip = SHIP_ICONS[0];
    var shipPreview = h('span', { class: 'dock-ship-preview', 'aria-hidden': 'true', text: selectedShip.glyph });
    var shipScene = h('div', { class: 'dock-ship-scene', 'aria-hidden': 'true' },
      h('span', { class: 'dock-ship-wave' }), shipPreview);
    var meterFill = h('span', { class: 'progress-fill' });
    var meter = h('div', { class: 'dock-link-meter' },
      h('div', { class: 'depot-cap-head' },
        h('span', { class: 'eyebrow', text: 'LINK SIZE' }),
        h('strong', { class: 'mono dock-link-size', text: '0.0 KB / 6 KB' })),
      h('span', { class: 'progress segmented', role: 'progressbar', 'aria-label': 'Share link size',
        'aria-valuemin': '0', 'aria-valuemax': String(PM.share.BUDGET), 'aria-valuenow': '0' }, meterFill));
    var tooBig = h('ul', { class: 'dock-too-big' });
    var status = h('p', { class: 'mono dock-build-status', text: 'PACKING THE PARCEL…' });
    var fileInfo = h('p', { class: 'mono dock-file-info', text: 'Parcel file: not measured yet' });
    var latest = null, timer = 0, seq = 0, shippedDone = false;

    noteInput.addEventListener('input', function () {
      noteCount.textContent = this.value.length + ' / 280';
      if (PM.cargo) PM.cargo.setNote(this.value);
      scheduleRefresh();
    });
    function saveFrom() {
      var value = fromInput.value.trim().slice(0, 80);
      if (PM.game) PM.game.setSetting('senderName', value);
      if (PM.cargo) PM.cargo.setFrom(value);
      scheduleRefresh();
    }
    fromInput.addEventListener('change', saveFrom);
    toInput.addEventListener('input', scheduleRefresh);

    var body = h('div', { class: 'depot-dialog-body dock-export-body' },
      h('p', { class: 'hand', text: '↳ send the light link to a friend, or the full parcel file' }),
      shipScene,
      PM.cargo ? PM.cargo.capacityBar() : null,
      h('div', { class: 'dock-address-grid' },
        h('label', { class: 'dock-field' }, h('span', { class: 'eyebrow', text: 'TO' }), toInput),
        h('label', { class: 'dock-field' }, h('span', { class: 'eyebrow', text: 'FROM · SAVED' }), fromInput)),
      h('div', { class: 'dock-note-wrap' },
        h('div', { class: 'depot-cap-head' }, h('label', { class: 'eyebrow', for: 'dock-note', text: 'POSTCARD MESSAGE' }), noteCount),
        noteInput,
        h('button', {
          type: 'button', class: 'btn dock-emoji-btn', text: '☺ EMOJI',
          'aria-label': 'Insert emoji in the postcard message',
          onclick: function () {
            var anchor = this;
            PM.panels.emoji({
              anchor: anchor, returnFocus: noteInput,
              onPick: function (glyph) {
                if (PM.panels.insertAtCaret(noteInput, glyph)) {
                  noteCount.textContent = noteInput.value.length + ' / 280';
                  if (PM.cargo) PM.cargo.setNote(noteInput.value);
                  scheduleRefresh();
                }
              }
            });
          }
        })),
      h('div', { class: 'dock-field' },
        h('span', { class: 'eyebrow', text: 'SHIP ICON' }),
        shipChooser(selectedShip.id, function (item) {
          selectedShip = item;
          shipPreview.textContent = item.glyph;
          shipScene.classList.remove('is-sailing');
          void shipScene.offsetWidth;
          shipScene.classList.add('is-sailing');
        })),
      meter, status, tooBig, fileInfo,
      h('p', { class: 'dock-privacy', text:
        'Share links contain the stamps, pages and notes you send. Anyone with the link can read them.' }),
      PM.depot.dialogs ? PM.depot.dialogs.manifest() : null);

    function scheduleRefresh() {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(refresh, 220);
    }
    function refresh() {
      timer = 0;
      var token = ++seq;
      if (!PM.cargo) return;
      status.textContent = 'PACKING THE PARCEL…';
      PM.cargo.manifest().then(function (manifest) {
        return PM.share.buildLight(manifest, {
          from: fromInput.value.trim() || manifest.from,
          to: toInput.value.trim(),
          note: noteInput.value.slice(0, 280),
          shipIcon: selectedShip.id
        });
      }).then(function (result) {
        if (token !== seq) return;
        latest = result;
        var pct = Math.min(100, result.characters / PM.share.BUDGET * 100);
        meterFill.style.width = pct + '%';
        meter.querySelector('.progress').setAttribute('aria-valuenow', String(result.characters));
        meter.querySelector('.dock-link-size').textContent = sizeText(result.characters) + ' / 6 KB';
        meter.classList.toggle('is-over', result.characters > PM.share.BUDGET);
        tooBig.innerHTML = '';
        (result.tooBig || []).forEach(function (label) {
          tooBig.appendChild(h('li', { text: label + ' was too big for a link, send the parcel file instead' }));
        });
        status.textContent = result.tooBig.length
          ? 'Some pieces were left out of the link. The parcel file keeps everything.'
          : 'Ready · ' + result.payload.stamps.length + ' stamps, ' + result.payload.pages.length + ' pages, ' +
            result.payload.stickers.length + ' stickers, ' + result.payload.papers.length + ' papers';
        var bytes = new Blob([JSON.stringify(result.full, null, 2)], { type: 'application/json' }).size;
        fileInfo.textContent = 'Parcel file: ' + sizeText(bytes) + (bytes > 20 * 1024 * 1024 ? ' · over 20 MB — this file may be slow to send' : '');
        fileInfo.classList.toggle('is-warn', bytes > 20 * 1024 * 1024);
      }).catch(function (err) {
        if (token !== seq) return;
        latest = null;
        status.textContent = (err && err.message) || 'This parcel could not be packed.';
      });
    }

    function message() {
      var p = latest && latest.payload || {};
      var lines = [];
      if (p.from) lines.push('From ' + p.from + ':');
      if (p.to) lines.push('To ' + p.to + ':');
      if (p.note) lines.push(p.note);
      lines.push(latest ? latest.link : '');
      return lines.filter(Boolean).join('\n');
    }
    function celebrateShip() {
      if (shippedDone) return;
      shippedDone = true;
      sail();
      shipScene.classList.remove('is-sailing');
      void shipScene.offsetWidth;
      shipScene.classList.add('is-sailing');
      if (PM.game) {
        var result = PM.game.award('export');
        if (sealedToday()) {
          var extra = PM.game.award('dispatchComplete');
          if (extra && extra.gained) result.gained += extra.gained;
        }
        if (result.gained) PM.ui.toast('+' + result.gained + ' XP · dispatched!', { type: 'good' });
      }
      sound('chime');
    }
    function copyLink() {
      if (!latest) { PM.ui.toast('The link is still packing.', { type: 'warn' }); return; }
      var link = latest.link;
      function done(ok) {
        if (!ok) { PM.ui.toast('Copy failed. Use SHARE… instead.', { type: 'warn' }); return; }
        celebrateShip();
        PM.ui.toast('Share link copied · ' + sizeText(latest.characters) + ' / 6 KB.', { type: 'good' });
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { done(true); }).catch(function () { done(legacyCopy(link)); });
      } else done(legacyCopy(link));
    }
    function legacyCopy(text) {
      try {
        var area = h('textarea', { style: { position: 'fixed', top: '-1000px', opacity: '0' } });
        area.value = text;
        document.body.appendChild(area);
        area.select();
        var ok = document.execCommand('copy');
        area.parentNode.removeChild(area);
        return ok;
      } catch (e) { return false; }
    }
    function whatsapp() {
      if (!latest) { PM.ui.toast('The link is still packing.', { type: 'warn' }); return; }
      var url = 'https://wa.me/?text=' + encodeURIComponent(message());
      var win = window.open(url, '_blank', 'noopener,noreferrer');
      if (!win) { PM.ui.toast('Allow pop-ups to open WhatsApp.', { type: 'warn' }); return; }
      celebrateShip();
    }
    function nativeShare() {
      if (!latest) { PM.ui.toast('The link is still packing.', { type: 'warn' }); return; }
      if (!navigator.share) { copyLink(); return; }
      navigator.share({
        title: 'POSTMARK parcel',
        text: message().replace(/\n?https?:\/\/\S+$/, ''),
        url: latest.link
      }).then(function () {
        celebrateShip();
      }).catch(function (err) {
        if (err && (err.name === 'AbortError' || err.name === 'NotFoundError')) return;
        PM.ui.toast('Sharing failed. Copy the link instead.', { type: 'warn' });
      });
    }
    function download() {
      if (!latest) { PM.ui.toast('The parcel is still packing.', { type: 'warn' }); return; }
      try {
        var info = PM.share.downloadParcel(latest.full, latest.payload.from);
        celebrateShip();
        PM.ui.toast(info.warning
          ? 'Large parcel saved (' + sizeText(info.bytes) + '). It may take a moment to send.'
          : 'Parcel file saved · ' + info.name, { type: info.warning ? 'warn' : 'good' });
      } catch (e) {
        PM.ui.toast('The parcel file could not be saved.', { type: 'warn' });
      }
    }

    return PM.ui.dialog({
      title: '<EXPORT_DOCK>_', className: 'dlg-wide dock-export-dlg', body: body,
      actions: [{ label: 'Close', kind: 'ghost', value: false }],
      onOpen: function (panel) {
        var actions = panel.querySelector('.dlg-actions');
        if (!actions) return;
        var closeBtn = actions.querySelector('.btn');
        var buttons = [
          h('button', { type: 'button', class: 'btn dock-action', text: 'COPY SHARE LINK', onclick: copyLink }),
          h('button', { type: 'button', class: 'btn dock-action', text: 'SEND ON WHATSAPP', onclick: whatsapp }),
          h('button', { type: 'button', class: 'btn dock-action', text: 'SHARE…', onclick: nativeShare }),
          h('button', { type: 'button', class: 'btn btn-primary dock-action', text: 'DOWNLOAD PARCEL FILE', onclick: download })
        ];
        buttons.forEach(function (b) { actions.insertBefore(b, closeBtn); });
        refresh();
      }
    }).then(function (value) {
      if (timer) window.clearTimeout(timer);
      seq++;
      return !!value || shippedDone;
    });
  }

  // --- receiving -----------------------------------------------------------
  function preview(payload) {
    var from = String(payload.from || 'Someone');
    var note = String(payload.note || '');
    var cards = h('div', { class: 'dock-preview-grid' });
    var counts = h('p', { class: 'mono dock-preview-counts', text:
      payload.stamps.length + ' stamps · ' + payload.pages.length + ' pages · ' +
      payload.stickers.length + ' stickers · ' + payload.papers.length + ' papers' });
    (payload.stamps || []).forEach(function (s) {
      var art = s.thumb || s.png || s.source;
      cards.appendChild(h('div', { class: 'dock-preview-card' },
        art ? PM.share.safeImageNode(art, 'dock-preview-img', s.title || 'Received stamp') : h('span', { class: 'dock-preview-fallback', text: '✦' }),
        h('strong', { text: s.title || 'Untitled stamp' }),
        h('small', { class: 'mono', text: (s.rarity || 'common') + ' / ' + (s.tag || 'field') })));
    });
    (payload.stickers || []).forEach(function (ref) {
      cards.appendChild(h('div', { class: 'dock-preview-card dock-preview-sticker' },
        PM.share.stickerNode(ref, 'dock-preview-sticker-art'),
        h('strong', { text: 'Sticker' })));
    });
    (payload.pages || []).forEach(function (p) {
      cards.appendChild(h('div', { class: 'dock-preview-card dock-preview-page' },
        h('span', { class: 'dock-page-mark', 'aria-hidden': 'true', text: '✎' }),
        h('strong', { text: p.title || 'Untitled page' }),
        h('small', { class: 'mono', text: (p.date || '') + ' · ' + paperName(p.paper) })));
    });
    (payload.papers || []).forEach(function (id) {
      cards.appendChild(h('div', { class: 'dock-preview-card dock-preview-paper' },
        h('span', { class: 'dock-paper-mark', 'aria-hidden': 'true' }),
        h('strong', { text: paperName(id) })));
    });

    var van = h('div', { class: 'dock-van', 'aria-hidden': 'true' },
      h('span', { class: 'dock-van-body' }), h('span', { class: 'dock-van-wheel dock-van-wheel-a' }),
      h('span', { class: 'dock-van-wheel dock-van-wheel-b' }));
    var postcard = h('div', { class: 'dock-postcard' },
      h('span', { class: 'dock-postcard-stamp', 'aria-hidden': 'true', text: '✉' }),
      h('p', { class: 'dock-postcard-line hand', text: 'From ' + from + ': ' + note }));
    var body = h('div', { class: 'depot-dialog-body dock-preview-body' },
      h('div', { class: 'dock-delivery' }, h('div', { class: 'dock-road' }), van, postcard),
      counts, cards);

    return PM.ui.dialog({
      title: '<PARCEL_ARRIVED>_', className: 'dlg-wide dock-preview-dlg', body: body,
      actions: [
        { label: 'DISCARD', value: false },
        { label: 'UNLOAD INTO MY ALBUM', kind: 'primary', value: true }
      ],
      onOpen: function (panel) {
        var btn = panel.querySelector('.dlg-actions .btn-primary');
        if (btn) btn.focus();
        sound('door');
      }
    });
  }

  function unload(payload) {
    var from = String(payload.from || 'Someone');
    var jobs = [];
    var counts = { stamps: 0, pages: 0, stickers: 0, papers: (payload.papers || []).length };

    (payload.stamps || []).forEach(function (s) {
      var source = s.png || s.source || s.thumb;
      jobs.push(PM.share.dataUriToBlob(source).then(function (blob) {
        var rec = {
          id: uid('stamp'), createdAt: Date.now(),
          png: blob || null, thumb: blob || null, src: blob || null,
          settings: s.settings || {},
          meta: {
            title: s.title || 'Received stamp', place: s.place || '',
            tag: s.tag || 'field', rarity: s.rarity || 'common', note: s.note || '',
            code: 'PM-R' + uid('').slice(-5).toUpperCase(),
            received: true, from: from
          },
          demo: false, received: true
        };
        return PM.db.putStamp(rec).then(function () { counts.stamps++; }).catch(function () {});
      }));
    });

    if ((payload.pages || []).length) {
      var book = {
        id: uid('book'), title: 'From ' + from, cover: '', texture: 'kraft',
        accent: '#C23A08', accentInk: '#F2EFE6', createdAt: Date.now(),
        pages: payload.pages.map(function (p) {
          return {
            id: uid('pg'), date: p.date || '', title: p.title || 'Untitled entry',
            text: p.text || '', mood: p.mood || '', weather: p.weather || '',
            items: [], bg: safePaper(p.paper), enteredAt: Date.now()
          };
        })
      };
      jobs.push(PM.db.putBook(book).then(function () { counts.pages = book.pages.length; }).catch(function () {}));
    }

    (payload.stickers || []).forEach(function (ref) {
      var value = String(ref || '');
      if (BUILTIN_ID.test(value)) { counts.stickers++; return; }
      if (!PM.share.safeImage(value)) return;
      jobs.push(PM.share.dataUriToBlob(value).then(function (blob) {
        if (!blob) return;
        var rec = {
          id: uid('stk'), name: ('From ' + from + ' sticker').slice(0, 40),
          type: blob.type || 'image/png', blob: blob, createdAt: Date.now()
        };
        return PM.db.putSticker(rec).then(function () { counts.stickers++; }).catch(function () {});
      }));
    });

    return Promise.all(jobs).then(function () {
      var award = PM.game ? PM.game.award('receive') : null;
      try { document.dispatchEvent(new CustomEvent('pm:demo', { detail: { received: counts } })); } catch (e) { /* old browser */ }
      PM.ui.toast('Unloaded · ' + counts.stamps + ' stamps, ' + counts.pages + ' pages, ' +
        counts.stickers + ' stickers, ' + counts.papers + ' papers' +
        (award && award.gained ? ' · +' + award.gained + ' XP' : '') + '.', { type: 'good' });
      sound('pop');
      return counts;
    });
  }

  function importDialog() {
    if (!PM.share) { PM.ui.toast('Sharing is unavailable.', { type: 'warn' }); return Promise.resolve(false); }
    var chosen = null, confirmBtn = null;
    var status = h('p', { class: 'mono dock-import-status', text: 'Drop a .postmark.json file here, choose one, or paste a share link.' });
    var linkInput = h('input', {
      type: 'url', class: 'j-field', placeholder: 'Paste a POSTMARK share link',
      'aria-label': 'Paste a POSTMARK share link'
    });
    var privacy = h('p', { class: 'dock-privacy', text:
      'This link only opens for others once the site is hosted. Host the folder (for example Netlify Drop) and paste the public URL in Settings.' });
    var drop = h('div', {
      class: 'dock-drop panel', role: 'button', tabindex: '0',
      'aria-label': 'Drop a parcel file or press Enter to choose one',
      onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); chooseFile(); } },
      onclick: function (e) { if (e.target === drop || e.target.classList.contains('dock-drop-art')) chooseFile(); },
      ondragover: function (e) { e.preventDefault(); drop.classList.add('is-over'); },
      ondragleave: function () { drop.classList.remove('is-over'); },
      ondrop: function (e) {
        e.preventDefault(); drop.classList.remove('is-over');
        var file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) read(file);
      }
    },
      h('span', { class: 'dock-drop-art', 'aria-hidden': 'true', text: '⇩' }),
      h('strong', { text: 'DROP PARCEL FILE' }),
      h('small', { class: 'mono', text: '.postmark.json · full quality' }));

    function accept(payload, label) {
      chosen = payload;
      status.textContent = label + ' · ' + payload.stamps.length + ' stamps, ' + payload.pages.length + ' pages ready.';
      if (confirmBtn) confirmBtn.disabled = false;
    }
    function read(file) {
      status.textContent = 'Reading ' + (file.name || 'parcel') + '…';
      PM.share.readFile(file).then(function (payload) {
        accept(payload, file.name || 'Parcel file');
      }).catch(function (err) {
        status.textContent = (err && err.message) || 'That file could not be read.';
        sound('error');
      });
    }
    function chooseFile() {
      PM.share.pickFile().then(function (file) { if (file) read(file); });
    }
    function openLink() {
      var value = linkInput.value.trim();
      if (!value) { status.textContent = 'Paste a link first.'; return; }
      status.textContent = 'Reading link…';
      PM.share.payloadFromLink(value).then(function (payload) {
        accept(payload, 'Shared link');
      }).catch(function (err) {
        status.textContent = (err && err.message) || 'This link could not be read.';
        sound('error');
      });
    }

    var body = h('div', { class: 'depot-dialog-body dock-import-body' },
      h('p', { class: 'hand', text: '↳ a parcel from across the bridge' }),
      drop,
      h('div', { class: 'dock-import-file' },
        h('button', { type: 'button', class: 'btn', text: 'CHOOSE PARCEL FILE', onclick: chooseFile }), status),
      h('div', { class: 'dock-field' },
        h('span', { class: 'eyebrow', text: 'OR USE A SHARE LINK' }),
        h('div', { class: 'dock-link-row' }, linkInput,
          h('button', { type: 'button', class: 'btn btn-primary', text: 'OPEN LINK', onclick: openLink }))),
      privacy);

    return PM.ui.dialog({
      title: '<RECEIVING_DOCK>_', className: 'dlg-wide dock-import-dlg', body: body,
      actions: [
        { label: 'Cancel', value: false },
        { label: 'OPEN PARCEL', kind: 'primary', value: true, disabled: true }
      ],
      onOpen: function (panel) {
        confirmBtn = panel.querySelector('.dlg-actions .btn-primary');
        if (confirmBtn) confirmBtn.disabled = !chosen;
      }
    }).then(function (ok) {
      if (!ok || !chosen) return false;
      var payload = chosen;
      chosen = null;
      return preview(payload).then(function (keep) {
        if (!keep) return false;
        return unload(payload).then(function () { return true; });
      });
    });
  }

  function errorPage(root, err) {
    if (!root) return;
    root.innerHTML = '';
    root.appendChild(h('section', { class: 'page dock-error' },
      h('span', { class: 'bracket-label', text: '<RECEIVING_DOCK>_' }),
      h('h1', { text: 'PARCEL NOT DELIVERED' }),
      h('p', { class: 'hand', text: '↳ the address on this link could not be read' }),
      h('p', { class: 'mono', text: (err && err.message) || 'This link could not be read.' }),
      h('div', { class: 'dock-error-actions' },
        h('button', { type: 'button', class: 'btn', text: 'Choose a parcel file', onclick: function () { importDialog(); } }),
        h('a', { class: 'btn btn-primary', href: '#/', text: 'Back home' }))));
  }

  var token = 0;
  PM.router.register('receive', {
    mount: function (root) {
      var mine = ++token;
      root.innerHTML = '<section class="page dock-receive"><span class="bracket-label">&lt;RECEIVING_DOCK&gt;_</span>' +
        '<h1 data-main-heading tabindex="-1">RECEIVING PARCEL…</h1></section>';
      PM.share.payloadFromHash().then(function (payload) {
        if (mine !== token) return;
        return preview(payload).then(function (keep) {
          if (mine !== token) return;
          if (!keep) { PM.router.go('/'); return; }
          return unload(payload).then(function () { PM.router.go('/album'); });
        });
      }).catch(function (err) {
        if (mine !== token) return;
        errorPage(root, err);
      });
    },
    unmount: function () { token++; }
  });

  PM.dock = {
    export: exportDialog,
    importDialog: importDialog,
    preview: function (payload) { return preview(PM.share.sanitize(payload)); },
    unload: unload,
    sail: sail,
    message: function (payload, link) {
      var lines = [];
      if (payload.from) lines.push('From ' + payload.from + ':');
      if (payload.to) lines.push('To ' + payload.to + ':');
      if (payload.note) lines.push(payload.note);
      if (link) lines.push(link);
      return lines.join('\n');
    }
  };
})();
