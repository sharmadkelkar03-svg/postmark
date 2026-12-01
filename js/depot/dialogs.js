(function () {
  var PM = window.PM = window.PM || {};
  var D = PM.depot = PM.depot || {};
  var h = function () { return PM.ui.h.apply(PM.ui, arguments); };
  var RARITY = ['common', 'uncommon', 'rare', 'epic', 'mythic'];
  var RARITY_LABEL = {
    common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', mythic: 'Mythic'
  };
  var GEM = { common: '#A9A596', uncommon: '#5CE1E6', rare: '#C6FF3D', epic: '#FF5B1F', mythic: '#B7A6FF' };

  function reduced() { return PM.ui.reducedMotion(); }
  function labelDef(id) {
    var list = PM.config.badges || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function gem(rarity) {
    var id = RARITY.indexOf(String(rarity || 'common')) === -1 ? 'common' : String(rarity);
    return h('span', {
      class: 'rarity-gem', 'data-rarity': id,
      style: { '--gem': GEM[id] }, title: RARITY_LABEL[id],
      'aria-label': RARITY_LABEL[id] + ' rarity', role: 'img'
    });
  }
  function check(labelText, checked, onchange, extra) {
    var input = h('input', { type: 'checkbox', checked: !!checked, onchange: function () { onchange(this.checked); } });
    var node = h('label', { class: 'depot-check' + (extra ? ' ' + extra : '') }, input,
      h('span', { class: 'depot-check-box', 'aria-hidden': 'true' }),
      h('span', { class: 'depot-check-label', text: labelText }));
    node.querySelector('input')._pmInput = input;
    return node;
  }
  function isChecked(node) { var input = node && node.querySelector('input'); return !!(input && input.checked); }
  function cratePop(panel) {
    if (!panel || reduced()) return;
    for (var i = 0; i < 8; i++) {
      var crate = h('span', {
        class: 'crate-pop', 'aria-hidden': 'true', text: '▣',
        style: { '--i': String(i), '--dx': ((i % 4) - 1.5) * 46 + 'px', '--dy': -40 - Math.floor(i / 4) * 38 + 'px' }
      });
      panel.appendChild(crate);
      (function (node) { window.setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 900); })(crate);
    }
  }
  function countLine(text) { return h('p', { class: 'depot-pick-count mono', text: text }); }
  function empty(text) { return h('div', { class: 'depot-pick-empty panel' }, h('p', { class: 'hand', text: '↳ nothing to load yet' }), h('p', { text: text })); }

  function makePicker(kind, opts) {
    opts = opts || {};
    var live = true, listeners = [], selection = [], loaded = false;
    var host = h('div', { class: 'depot-picker' });
    var status = countLine('0 selected');
    var api = {
      kind: kind, node: host, status: status,
      selection: function () { return selection.slice(); },
      destroy: function () { live = false; listeners.forEach(function (off) { off(); }); },
      refresh: function () {}, apply: function () { return true; }
    };
    function syncCount(text) { status.textContent = text || (selection.length + ' selected'); }
    function onChange(fn) { listeners.push(fn); }
    function element(tag, cls, text) { return h(tag, { class: cls, text: text }); }

    if (kind === 'stamps') {
      var search = '', tag = 'all', stamps = [], cards = [];
      var searchInput = h('input', {
        type: 'search', class: 'j-field', placeholder: 'Search by stamp title',
        'aria-label': 'Search stamps by title', oninput: function () { search = this.value.toLowerCase(); filter(); }
      });
      var tagRow = h('div', { class: 'chip-row', role: 'group', 'aria-label': 'Select all stamps by tag' });
      var grid = h('div', { class: 'depot-pick-grid' });
      function filter() {
        var shown = 0;
        cards.forEach(function (card) {
          var s = card._stamp, title = String((s.meta && s.meta.title) || 'Untitled').toLowerCase();
          var cardTag = String((s.meta && s.meta.tag) || 'field').toLowerCase();
          card.hidden = (tag !== 'all' && cardTag !== tag) || (search && title.indexOf(search) === -1);
          if (!card.hidden) shown++;
        });
        syncCount(selection.length + ' selected · ' + shown + ' shown');
      }
      function toggle(id, on) {
        var i = selection.indexOf(id);
        if (on && i === -1) selection.push(id);
        else if (!on && i !== -1) selection.splice(i, 1);
        if (opts.immediate) doApply(); else filter();
        onChange();
      }
      function selectTag(value) {
        tag = value;
        Array.prototype.forEach.call(tagRow.children, function (b) { b.setAttribute('aria-pressed', String(b.dataset.tag === value)); });
        cards.forEach(function (card) {
          if (card.hidden) return;
          var input = card.querySelector('input');
          if (input) { input.checked = true; }
          if (selection.indexOf(card._stamp.id) === -1) selection.push(card._stamp.id);
        });
        if (opts.immediate) doApply(); else filter();
        if (PM.sound) PM.sound.play('click');
        onChange();
      }
      function doApply() {
        var ok = PM.cargo.setStamps(selection);
        if (ok && PM.sound) PM.sound.play('pop');
        return ok;
      }
      api.apply = doApply;
      api.refresh = function () { selection = PM.cargo.state().stamps.slice(); cards.forEach(function (c) {
        var input = c.querySelector('input'); if (input) input.checked = selection.indexOf(c._stamp.id) !== -1;
      }); filter(); };
      host.appendChild(h('div', { class: 'depot-pick-tools' }, searchInput, tagRow));
      host.appendChild(grid);
      PM.db.allStamps().then(function (all) {
        if (!live) return;
        stamps = (all || []).filter(Boolean).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
        selection = PM.cargo.state().stamps.slice();
        var tags = [];
        stamps.forEach(function (s) {
          var t = String((s.meta && s.meta.tag) || 'field').toLowerCase();
          if (tags.indexOf(t) === -1) tags.push(t);
        });
        [['all', 'ALL']].concat(tags.map(function (t) { return [t, t.toUpperCase()]; })).forEach(function (pair) {
          tagRow.appendChild(h('button', {
            type: 'button', class: 'chip', 'data-tag': pair[0],
            'aria-pressed': String(pair[0] === 'all'), text: 'TAG: ' + pair[1],
            onclick: function () { selectTag(pair[0]); }
          }));
        });
        if (!stamps.length) { host.appendChild(empty('Seal a stamp in the Studio first.')); loaded = true; return; }
        stamps.forEach(function (s) {
          var id = s.id, m = s.meta || {};
          var card = h('div', { class: 'depot-pick-card' });
          card._stamp = s;
          var src = s.thumb || s.png || s.src;
          if (src && typeof Blob !== 'undefined' && src instanceof Blob) {
            var img = h('img', { class: 'depot-pick-thumb', alt: '', loading: 'lazy' });
            try { img.src = URL.createObjectURL(src); } catch (e) { /* no preview */ }
            card.appendChild(h('span', { class: 'depot-pick-art' }, img));
          } else {
            card.appendChild(h('span', { class: 'depot-pick-art depot-pick-art-fallback', text: '✦' }));
          }
          card.appendChild(check(String(m.title || 'Untitled stamp'), selection.indexOf(id) !== -1, function (on) { toggle(id, on); }, 'depot-check-card'));
          card.appendChild(h('span', { class: 'depot-pick-meta' },
            h('span', { class: 'mono', text: String(m.tag || 'field') }),
            gem(m.rarity)));
          cards.push(card); grid.appendChild(card);
        });
        filter(); loaded = true;
      }).catch(function () {
        if (live) { host.appendChild(empty('The album could not be read.')); loaded = true; }
      });
    } else if (kind === 'books') {
      var books = [], bookCards = [];
      function togglePage(bookId, pageId, on) {
        var entry = null;
        selection.forEach(function (e) { if (e.bookId === bookId) entry = e; });
        if (!entry) { entry = { bookId: bookId, pageIds: [] }; selection.push(entry); }
        var i = entry.pageIds.indexOf(pageId);
        if (on && i === -1) entry.pageIds.push(pageId);
        else if (!on && i !== -1) entry.pageIds.splice(i, 1);
        selection = selection.filter(function (e) { return e.pageIds.length; });
        syncCount();
        if (opts.immediate) doApply();
        onChange();
      }
      function toggleBook(bookId, on) {
        var book = null;
        books.forEach(function (b) { if (b.id === bookId) book = b; });
        var pages = (book && book.pages || []).map(function (p) { return p.id; });
        var entry = null;
        selection.forEach(function (e) { if (e.bookId === bookId) entry = e; });
        if (!entry) { entry = { bookId: bookId, pageIds: [] }; selection.push(entry); }
        entry.pageIds = on ? pages.slice() : [];
        selection = selection.filter(function (e) { return e.pageIds.length; });
        syncCount();
        Array.prototype.forEach.call(bookCards, function (card) {
          if (card._bookId !== bookId) return;
          card.querySelectorAll('.depot-pick-page input').forEach(function (input) { input.checked = on; });
        });
        if (opts.immediate) doApply();
        onChange();
      }
      function doApply() {
        var ok = PM.cargo.setBooks(selection);
        if (ok && PM.sound) PM.sound.play('pop');
        return ok;
      }
      api.apply = doApply;
      api.refresh = function () {
        selection = PM.cargo.state().books.map(function (b) { return { bookId: b.bookId, pageIds: b.pageIds.slice() }; });
        bookCards.forEach(function (card) {
          var entry = null;
          selection.forEach(function (e) { if (e.bookId === card._bookId) entry = e; });
          var whole = card.querySelector('.depot-check-book input');
          if (whole) whole.checked = !!entry && entry.pageIds.length === card._pages.length;
          card.querySelectorAll('.depot-pick-page input').forEach(function (input) {
            input.checked = !!entry && entry.pageIds.indexOf(input.dataset.page) !== -1;
          });
        });
        syncCount();
      };
      PM.db.allBooks().then(function (all) {
        if (!live) return;
        books = (all || []).filter(Boolean);
        selection = PM.cargo.state().books.map(function (b) { return { bookId: b.bookId, pageIds: b.pageIds.slice() }; });
        if (!books.length) { host.appendChild(empty('Bind a book in the Journal first.')); loaded = true; return; }
        books.forEach(function (book) {
          var card = h('article', { class: 'depot-book-card panel' });
          card._bookId = book.id; card._pages = book.pages || [];
          var pages = h('div', { class: 'depot-pick-pages', hidden: true });
          var expand = h('button', {
            type: 'button', class: 'btn depot-expand', 'aria-expanded': 'false',
            text: 'SHOW ' + card._pages.length + ' PAGES',
            onclick: function () {
              var open = pages.hasAttribute('hidden');
              if (open) pages.removeAttribute('hidden'); else pages.setAttribute('hidden', '');
              this.setAttribute('aria-expanded', String(open));
              this.textContent = (open ? 'HIDE ' : 'SHOW ') + card._pages.length + ' PAGES';
              if (PM.sound) PM.sound.play('flip');
            }
          });
          card.appendChild(h('div', { class: 'depot-book-head' },
            check(String(book.title || 'Untitled book'), false, function (on) { toggleBook(book.id, on); }, 'depot-check-book'), expand));
          card._pages.forEach(function (page) {
            var input = h('input', {
              type: 'checkbox', 'data-page': page.id,
              onchange: function () { togglePage(book.id, page.id, this.checked); }
            });
            pages.appendChild(h('label', { class: 'depot-pick-page' }, input,
              h('span', { text: String(page.title || page.date || 'Untitled page') }),
              h('small', { class: 'mono', text: String(page.date || '') })));
          });
          card.appendChild(pages);
          bookCards.push(card); host.appendChild(card);
        });
        api.refresh(); loaded = true;
      }).catch(function () { if (live) { host.appendChild(empty('The journal shelf could not be read.')); loaded = true; } });
    } else if (kind === 'stickers') {
      var refs = [];
      function toggle(ref, on) {
        var i = selection.indexOf(ref);
        if (on && i === -1) selection.push(ref);
        else if (!on && i !== -1) selection.splice(i, 1);
        syncCount();
        if (opts.immediate) doApply();
        onChange();
      }
      function doApply() {
        var ok = PM.cargo.setStickers(selection);
        if (ok && PM.sound) PM.sound.play('pop');
        return ok;
      }
      api.apply = doApply;
      api.refresh = function () {
        selection = PM.cargo.state().stickers.slice();
        Array.prototype.forEach.call(host.querySelectorAll('.depot-pick-card'), function (card) {
          var input = card.querySelector('input');
          if (input) input.checked = selection.indexOf(card._ref) !== -1;
        });
        syncCount();
      };
      var promise = PM.stickers && PM.stickers.list ? PM.stickers.list() : Promise.resolve([]);
      promise.then(function (items) {
        if (!live) return;
        refs = items || [];
        selection = PM.cargo.state().stickers.slice();
        if (!refs.length) { host.appendChild(empty('No stickers are available yet.')); loaded = true; return; }
        var grid = h('div', { class: 'depot-pick-grid' });
        refs.forEach(function (item) {
          var card = h('div', { class: 'depot-pick-card' }); card._ref = item.src;
          card.appendChild(h('span', { class: 'depot-pick-art depot-sticker-art' }, PM.stickers.node(item.src)));
          card.appendChild(check(String(item.name || 'Sticker'), selection.indexOf(item.src) !== -1, function (on) { toggle(item.src, on); }, 'depot-check-card'));
          grid.appendChild(card);
        });
        host.appendChild(grid); api.refresh(); loaded = true;
      }).catch(function () { if (live) { host.appendChild(empty('The sticker shelf could not be read.')); loaded = true; } });
    } else if (kind === 'papers') {
      var papers = [];
      function toggle(id, on) {
        var i = selection.indexOf(id);
        if (on && i === -1) selection.push(id);
        else if (!on && i !== -1) selection.splice(i, 1);
        syncCount();
        if (opts.immediate) doApply();
        onChange();
      }
      function doApply() {
        var ok = PM.cargo.setPapers(selection);
        if (ok && PM.sound) PM.sound.play('pop');
        return ok;
      }
      api.apply = doApply;
      api.refresh = function () {
        selection = PM.cargo.state().papers.slice();
        Array.prototype.forEach.call(host.querySelectorAll('.depot-pick-card'), function (card) {
          var input = card.querySelector('input');
          if (input) input.checked = selection.indexOf(card._paper) !== -1;
        });
        syncCount();
      };
      papers = (PM.decor && PM.decor.paperList ? PM.decor.paperList() : []).map(function (p) {
        return { id: p.id || 'original', name: p.name, css: p.css };
      });
      if (!papers.length) { host.appendChild(empty('Journal paper styles are unavailable.')); loaded = true; }
      else {
        var grid = h('div', { class: 'depot-pick-grid' });
        papers.forEach(function (paper) {
          var card = h('div', { class: 'depot-pick-card' }); card._paper = paper.id;
          var swatch = h('span', { class: 'depot-paper-swatch', 'aria-hidden': 'true', style: { background: paper.css } });
          card.appendChild(h('span', { class: 'depot-pick-art' }, swatch));
          card.appendChild(check(paper.name, PM.cargo.state().papers.indexOf(paper.id) !== -1, function (on) { toggle(paper.id, on); }, 'depot-check-card'));
          grid.appendChild(card);
        });
        host.appendChild(grid); api.refresh(); loaded = true;
      }
    }
    return api;
  }

  function manifestView() {
    var host = h('div', { class: 'depot-manifest' });
    var off = null;
    function render() {
      window.requestAnimationFrame(function () {
        if (!host.parentNode) {
          if (off) { off(); off = null; }
          return;
        }
        PM.cargo.manifest().then(function (m) {
        host.innerHTML = '';
        host.appendChild(PM.cargo.capacityBar());
        if (!m.used) { host.appendChild(empty('The van is empty. Load something from a building.')); return; }
        if (m.stamps.length) {
          host.appendChild(h('h3', { class: 'depot-manifest-title', text: 'STAMPS · ' + m.stamps.length }));
          var stamps = h('div', { class: 'depot-manifest-list' });
          m.stamps.forEach(function (s) {
            var title = String((s.meta && s.meta.title) || 'Untitled stamp');
            stamps.appendChild(h('div', { class: 'depot-manifest-row' },
              h('span', { text: title }),
              h('button', {
                type: 'button', class: 'btn btn-icon depot-remove', 'aria-label': 'Remove ' + title,
                text: '×', onclick: function () { PM.cargo.removeStamp(s.id); }
              })));
          });
          host.appendChild(stamps);
        }
        var pageTotal = 0;
        m.books.forEach(function (item) {
          var book = item.book || {}, pages = book.pages || [];
          pageTotal += item.pageIds.length;
          host.appendChild(h('h3', { class: 'depot-manifest-title', text: 'JOURNAL · ' + String(book.title || 'Untitled') }));
          var list = h('div', { class: 'depot-manifest-list' });
          item.pageIds.forEach(function (id) {
            var page = null;
            pages.forEach(function (p) { if (p.id === id) page = p; });
            list.appendChild(h('div', { class: 'depot-manifest-row' },
              h('span', { text: String(page && page.title || page && page.date || 'Journal page') }),
              h('button', {
                type: 'button', class: 'btn btn-icon depot-remove', 'aria-label': 'Remove journal page',
                text: '×', onclick: function () { PM.cargo.removeBook(book.id, id); }
              })));
          });
          host.appendChild(list);
        });
        if (m.stickers.length) {
          host.appendChild(h('h3', { class: 'depot-manifest-title', text: 'STICKERS · ' + m.stickers.length + ' (3 PER CRATE)' }));
          var sList = h('div', { class: 'depot-manifest-list' });
          m.stickers.forEach(function (ref) {
            sList.appendChild(h('div', { class: 'depot-manifest-row' },
              h('span', { text: PM.stickers && PM.stickers.nameOf ? PM.stickers.nameOf(ref) : 'Sticker' }),
              h('button', {
                type: 'button', class: 'btn btn-icon depot-remove', 'aria-label': 'Remove sticker',
                text: '×', onclick: function () { PM.cargo.removeSticker(ref); }
              })));
          });
          host.appendChild(sList);
        }
        if (m.papers.length) {
          host.appendChild(h('h3', { class: 'depot-manifest-title', text: 'PAPER STOCKS · ' + m.papers.length }));
          var pList = h('div', { class: 'depot-manifest-list' });
          m.papers.forEach(function (id) {
            var name = id;
            if (PM.decor && PM.decor.paperList) PM.decor.paperList().forEach(function (p) {
              if ((p.id || 'original') === id) name = p.name;
            });
            pList.appendChild(h('div', { class: 'depot-manifest-row' },
              h('span', { text: name }),
              h('button', {
                type: 'button', class: 'btn btn-icon depot-remove', 'aria-label': 'Remove paper ' + name,
                text: '×', onclick: function () { PM.cargo.removePaper(id); }
              })));
          });
          host.appendChild(pList);
        }
        }).catch(function () { host.textContent = 'The manifest could not be read.'; });
      });
    }
    host.destroy = function () { if (off) off(); };
    off = PM.cargo.onChange(function () {
      if (!host.parentNode) {
        if (off) { off(); off = null; }
        return;
      }
      window.requestAnimationFrame(render);
    });
    render();
    return host;
  }

  var sheet = null, sheetState = null;

  function hostFor(opts) {
    if (opts && opts.host) return opts.host;
    return document.querySelector('.depot-panel-host') || document.body;
  }
  function closeSheet(value) {
    if (!sheetState) return Promise.resolve(value);
    var s = sheetState, node = s.node, scrim = s.scrim;
    sheetState = null; sheet = null;
    node.classList.remove('is-open');
    if (scrim) scrim.classList.remove('is-open');
    var delay = reduced() ? 0 : 220;
    window.setTimeout(function () {
      if (node.parentNode) node.parentNode.removeChild(node);
      if (scrim && scrim.parentNode) scrim.parentNode.removeChild(scrim);
    }, delay);
    if (s.onClose) s.onClose();
    if (s.resolve) s.resolve(value);
    return Promise.resolve(value);
  }
  function showSheet(opts) {
    opts = opts || {};
    if (sheetState) closeSheet(null);
    var host = hostFor(opts);
    var actions = opts.actions || [{ label: 'DONE', kind: 'primary', value: true }];
    var actionRow = h('div', { class: 'depot-sheet-actions' });
    var scrim = h('div', { class: 'depot-sheet-scrim', 'aria-hidden': 'true' });
    var panel = h('div', { class: 'depot-sheet', role: 'dialog', 'aria-label': String(opts.title || 'Depot panel').replace(/[<>]/g, '') },
      h('div', { class: 'depot-sheet-head' },
        h('span', { class: 'bracket-label', text: opts.title || '<DEPOT>_' }),
        h('button', { type: 'button', class: 'btn btn-icon depot-sheet-close', text: '×', 'aria-label': 'Close panel', onclick: function () { closeSheet(opts.dismissValue == null ? false : opts.dismissValue); } })),
      h('div', { class: 'depot-sheet-body' }, opts.body || null),
      actionRow
    );
    host.appendChild(scrim); host.appendChild(panel);
    actions.forEach(function (a) {
      var btn = h('button', {
        type: 'button', class: 'btn' + (a.kind ? ' btn-' + a.kind : ''), text: a.label,
        onclick: function () {
          var keep = a.onclick && a.onclick() === false;
          if (!keep) closeSheet(a.value);
        }
      });
      actionRow.appendChild(btn);
    });
    sheetState = { node: panel, scrim: scrim, onClose: opts.onClose, resolve: null };
    sheet = panel;
    if (opts.onOpen) opts.onOpen(panel);
    window.requestAnimationFrame(function () {
      panel.classList.add('is-open'); scrim.classList.add('is-open');
    });
    return new Promise(function (resolve) { sheetState.resolve = resolve; });
  }
  function dispatchText() {
    var s = PM.game.state(), today = new Date();
    var k = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    var sealed = s.daysSealed.indexOf(k) !== -1 || s.lastDay === k;
    return sealed ? 'TODAY’S SEAL: READY · ship it at the yard loading bay' : 'TODAY’S SEAL: OPEN · seal a stamp first';
  }

  function pickerKind(id) {
    if (id === 'stamp_depot' || id === 'sorting_hall') return 'stamps';
    if (id === 'journal_house' || id === 'post_office') return 'books';
    if (id === 'sticker_shop' || id === 'market' || id === 'cafe') return 'stickers';
    if (id === 'paper_mill' || id === 'warehouse' || id === 'fuel_station') return 'papers';
    return null;
  }
  function openPicker(id, opts) {
    opts = opts || {};
    var names = {
      stamps: 'SORTING HALL', books: 'POST OFFICE HQ', stickers: 'MARKET STALL ROW', papers: 'WAREHOUSE',
      stamp_depot: 'STAMP DEPOT', journal_house: 'JOURNAL HOUSE', sticker_shop: 'STICKER SHOP', paper_mill: 'PAPER MILL'
    };
    var kind = pickerKind(id);
    if (!kind) return openInfo(id, opts);
    var picker = makePicker(kind);
    var panelRef = null;
    var body = h('div', { class: 'depot-dialog-body' },
      PM.cargo.capacityBar(), picker.status, picker.node);
    var loadBtn = h('button', {
      type: 'button', class: 'btn btn-primary', 'data-sound': 'pop', text: 'LOAD INTO VAN',
      onclick: function () {
        if (picker.apply()) {
          cratePop(panelRef);
          PM.ui.toast('Loaded into the van · ' + PM.cargo.used() + '/' + PM.cargo.capacity() + ' crates.', { type: 'good' });
        }
      }
    });
    return showSheet({
      host: opts.host, title: '<' + (opts.title || names[kind]) + '>_', body: body,
      actions: [{ label: 'Back to the van', kind: 'primary', value: true }],
      onOpen: function (panel) {
        panelRef = panel;
        var row = panel.querySelector('.depot-sheet-actions');
        if (row) row.insertBefore(loadBtn, row.firstChild);
      },
      onClose: function () { picker.destroy(); }
    });
  }
  function openInfo(id, opts) {
    opts = opts || {};
    var shipping = id === 'shipyard' || id === 'ship_load' || id === 'receiving_dock';
    var titles = {
      shipyard: '<SHIPYARD>_', ship_load: '<SHIP CARGO>_', receiving_dock: '<RECEIVING DOCK>_',
      post_office: '<POST OFFICE HQ>_', clock_tower: '<CLOCK TOWER>_', cottage: '<COTTAGE>_',
      cottage_row: '<COTTAGE ROW>_', lighthouse: '<LIGHTHOUSE>_'
    };
    var title = opts.title ? '<' + String(opts.title).replace(/[<>]/g, '') + '>_' : (titles[id] || '<BUILDING>_');
    var body = h('div', { class: 'depot-dialog-body' });
    body.appendChild(h('p', { class: 'hand', text: shipping
      ? '↳ park on the glowing loading bay and press E to ship the cargo'
      : '↳ a quiet stop on the postal run' }));
    if (shipping) body.appendChild(h('p', { class: 'mono depot-dispatch-status', text: 'Shipping is live · follow the guide arrow to the loading bay.' }));
    else if (id === 'post_office') body.appendChild(h('p', { class: 'mono depot-dispatch-status', text: dispatchText() }));
    if (PM.cargo) body.appendChild(manifestView());
    return showSheet({
      host: opts.host, title: title, body: body,
      actions: [{ label: 'Back to the van', kind: 'primary', value: true }]
    });
  }

  function skip(opts) {
    opts = opts || {};
    var tabs = [
      { id: 'stamps', label: 'STAMPS', kind: 'stamps' },
      { id: 'books', label: 'JOURNAL', kind: 'books' },
      { id: 'stickers', label: 'STICKERS', kind: 'stickers' },
      { id: 'papers', label: 'PAPER', kind: 'papers' }
    ];
    var tabRow = h('div', { class: 'depot-skip-tabs', role: 'tablist', 'aria-label': 'Loading panels' });
    var panelHost = h('div', { class: 'depot-skip-panels' });
    var pickers = {}, active = null, panelRef = null;
    function show(id) {
      if (active && pickers[active]) pickers[active].apply();
      active = id;
      Array.prototype.forEach.call(tabRow.children, function (b) {
        var on = b.dataset.tab === id;
        b.setAttribute('aria-pressed', String(on));
        b.setAttribute('aria-selected', String(on));
      });
      panelHost.innerHTML = '';
      if (!pickers[id]) pickers[id] = makePicker(tabs.filter(function (t) { return t.id === id; })[0].kind, { immediate: false });
      var picker = pickers[id];
      panelHost.appendChild(h('div', { class: 'depot-skip-panel', role: 'tabpanel' }, picker.node));
      picker.refresh();
    }
    tabs.forEach(function (t) {
      tabRow.appendChild(h('button', {
        type: 'button', class: 'chip', 'data-tab': t.id, role: 'tab',
        'aria-pressed': 'false', 'aria-selected': 'false', text: t.label,
        onclick: function () { show(t.id); if (PM.sound) PM.sound.play('click'); }
      }));
    });
    var body = h('div', { class: 'depot-dialog-body depot-skip-body' },
      h('p', { class: 'hand', text: '↳ no driving needed — tick items, load the van, then keep exploring' }),
      h('p', { class: 'mono depot-dispatch-status', text: 'Load the van, then drive to the shipyard loading bay and press E to ship.' }),
      PM.cargo.capacityBar(), tabRow, panelHost, manifestView());
    function applyActive() {
      if (!active || !pickers[active]) return true;
      var ok = pickers[active].apply();
      if (ok && panelRef) cratePop(panelRef);
      return ok;
    }
    return showSheet({
      host: opts.host, title: '<LOAD THE VAN>_', dismissValue: false, body: body,
      actions: [
        { label: 'CLOSE', value: false },
        { label: 'LOAD ACTIVE', onclick: function () { applyActive(); return false; } },
        { label: 'DONE', kind: 'primary', value: true, onclick: function () { if (!applyActive()) return false; } }
      ],
      onOpen: function (panel) { panelRef = panel; if (!active) show(tabs[0].id); },
      onClose: function () { Object.keys(pickers).forEach(function (k) { pickers[k].destroy(); }); }
    });
  }

  D.dialogs = {
    open: function (id, opts) {
      if (id === 'shipyard' || id === 'ship_load' || id === 'receiving_dock') return openInfo(id, opts);
      return openPicker(id, opts);
    },
    skip: skip,
    close: function () { return closeSheet(false); },
    isOpen: function () { return !!sheetState; },
    manifest: manifestView
  };
})();
