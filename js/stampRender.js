(function () {
  var PM = window.PM = window.PM || {};

  function combo(o) {
    var out = {
      preset: 'mono-dither', border: 'perforate', paper: 'album', treatment: 'none', overlay: 'none',
      size: 'classic', text: '', place: '',
      shape: 'rect', type: 'postage', perforation: 'round', ink: 'black', background: 'tan',
      texture: 'none', textureScale: 50, textureOpacity: 18, print: 'none',
      city: '', country: '', date: '', denomination: '', font: 'mono', wear: 12, rotation: 0
    };
    Object.keys(o || {}).forEach(function (k) { out[k] = o[k]; });
    return out;
  }
  var presets = [
    { id: 'mono-dither', name: 'Mono Dither', minRank: 0, weight: 1, colors: ['#16181D', '#EDE7D6'], combo: combo({ preset: 'mono-dither' }) },
    { id: 'halftone', name: 'Halftone', minRank: 100, weight: 2, colors: ['#16181D', '#F2EFE6'], combo: combo({ preset: 'halftone', border: 'double' }) },
    { id: 'duotone-orange', name: 'Duotone Orange', minRank: 300, weight: 3, colors: ['#2A1208', '#FF7A3D'], combo: combo({ preset: 'duotone-orange', border: 'classic' }) },
    { id: 'sepia', name: 'Sepia', minRank: 0, weight: 1, colors: ['#3B2414', '#E8D3A8'], combo: combo({ preset: 'sepia', paper: 'tea' }) },
    { id: 'engraving', name: 'Engraving', minRank: 700, weight: 4, colors: ['#1A1712', '#EFE6D0'], combo: combo({ preset: 'engraving', border: 'double', paper: 'rag', treatment: 'linocut' }) },
    { id: 'pixel-mosaic', name: 'Pixel mosaic', minRank: 1400, weight: 6, colors: ['#16181D', '#C6FF3D'], combo: combo({ preset: 'pixel-mosaic', border: 'neon', paper: 'archive' }) },
    { id: 'airmail', name: 'Airmail', minRank: 0, weight: 2, colors: ['#C2185B', '#F6EBD8'], combo: combo({ preset: 'sepia', border: 'classic', paper: 'tea', overlay: 'paravion', text: 'AIR MAIL' }) },
    { id: 'field-notes', name: 'Field Notes', minRank: 0, weight: 1, colors: ['#2E3A32', '#E9E4D5'], combo: combo({ preset: 'mono-dither', border: 'ticket', paper: 'recycled', overlay: 'fold' }) },
    { id: 'cute-sticker', name: 'Cute Sticker', minRank: 0, weight: 2, colors: ['#3B2A40', '#FFE9E4'], combo: combo({ preset: 'duotone-orange', border: 'washi', paper: 'album', size: 'mini', text: 'SO CUTE' }) },
    { id: 'night-market', name: 'Night Market', minRank: 100, weight: 3, colors: ['#FF5B1F', '#16181D'], combo: combo({ preset: 'duotone-orange', border: 'neon', paper: 'album', treatment: 'riso', overlay: 'smudge' }) },
    { id: 'monsoon', name: 'Monsoon', minRank: 100, weight: 3, colors: ['#123C69', '#E8F3F7'], combo: combo({ preset: 'mono-dither', border: 'perforate', paper: 'blueprint', treatment: 'cyanotype', overlay: 'water' }) },
    { id: 'local-train', name: 'Local Train', minRank: 100, weight: 2, colors: ['#3B2414', '#EDE7D6'], combo: combo({ preset: 'halftone', border: 'meter', paper: 'rag' }) },
    { id: 'filter-coffee', name: 'Filter Coffee', minRank: 100, weight: 2, colors: ['#5B3A1E', '#E8D3A8'], combo: combo({ preset: 'sepia', border: 'classic', paper: 'tea', overlay: 'water' }) },
    { id: 'marina-sunrise', name: 'Marina Sunrise', minRank: 300, weight: 3, colors: ['#FF7A3D', '#FFF3EE'], combo: combo({ preset: 'duotone-orange', border: 'film', paper: 'album', treatment: 'riso' }) },
    { id: 'kolam-morning', name: 'Kolam Morning', minRank: 300, weight: 3, colors: ['#8C3B2E', '#FFFDF6'], combo: combo({ preset: 'halftone', border: 'stitch', paper: 'recycled', text: 'KOLAM' }) },
    { id: 'blueprint', name: 'Blueprint', minRank: 300, weight: 3, colors: ['#FFFFFF', '#123C69'], combo: combo({ preset: 'mono-dither', border: 'double', paper: 'blueprint', treatment: 'cyanotype' }) },
    { id: 'newsprint', name: 'Newsprint', minRank: 300, weight: 4, colors: ['#252525', '#D9D5CC'], combo: combo({ preset: 'halftone', border: 'zigzag', paper: 'recycled', treatment: 'thermal' }) },
    { id: 'thread-and-needle', name: 'Thread & Needle', minRank: 300, weight: 4, colors: ['#3B2A40', '#F2EFE6'], combo: combo({ preset: 'engraving', border: 'stitch', paper: 'tea', overlay: 'fold', text: 'THREAD' }) },
    { id: 'cyanotype-day', name: 'Cyanotype Day', minRank: 700, weight: 5, colors: ['#FFFFFF', '#0B3C6B'], combo: combo({ preset: 'mono-dither', border: 'perforate', paper: 'blueprint', treatment: 'cyanotype' }) },
    { id: 'riso-zine', name: 'Riso Zine', minRank: 700, weight: 5, colors: ['#FF5B1F', '#5CE1E6'], combo: combo({ preset: 'pixel-mosaic', border: 'film', paper: 'album', treatment: 'riso', overlay: 'paravion' }) },
    { id: 'gold-commemorative', name: 'Gold Commemorative', minRank: 700, weight: 6, colors: ['#7A5208', '#FFF3C4'], combo: combo({ preset: 'engraving', border: 'double', paper: 'tea', size: 'large', text: 'COMMEMORATIVE', colour: '#7A5208', colour2: '#FFF3C4' }) },
    { id: 'dead-pixel', name: 'Dead Pixel', minRank: 700, weight: 6, colors: ['#101012', '#C6FF3D'], combo: combo({ preset: 'pixel-mosaic', border: 'guilloche', paper: 'archive', treatment: 'linocut' }) }
  ];

  var BORDERS = [
    { id: 'classic', name: 'Classic', minRank: 0, weight: 1 },
    { id: 'perforate', name: 'Perforate', minRank: 0, weight: 1 },
    { id: 'meter', name: 'Postage meter', minRank: 0, weight: 2 },
    { id: 'ticket', name: 'Ticket stub', minRank: 100, weight: 2 },
    { id: 'double', name: 'Double cut', minRank: 100, weight: 2 },
    { id: 'zigzag', name: 'Zigzag', minRank: 300, weight: 3 },
    { id: 'film', name: 'Film strip', minRank: 300, weight: 3 },
    { id: 'stitch', name: 'Stitched thread', minRank: 300, weight: 4 },
    { id: 'washi', name: 'Washi tape', minRank: 100, weight: 2 },
    { id: 'neon', name: 'Neon rule', minRank: 700, weight: 4 },
    { id: 'guilloche', name: 'Guilloche', minRank: 700, weight: 5 }
  ];
  var SHAPES = [
    { id: 'portrait', name: 'Portrait', minRank: 0, weight: 0 },
    { id: 'square', name: 'Square', minRank: 0, weight: 0 },
    { id: 'landscape', name: 'Landscape', minRank: 0, weight: 0 },
    { id: 'strip', name: 'Strip', minRank: 100, weight: 1 },
    { id: 'mini', name: 'Mini', minRank: 0, weight: 0 },
    { id: 'large-postage', name: 'Large postage', minRank: 100, weight: 1 },
    { id: 'round', name: 'Round', minRank: 300, weight: 2 },
    { id: 'scallop-round', name: 'Scalloped round', minRank: 300, weight: 2 },
    { id: 'oval', name: 'Oval', minRank: 300, weight: 2 },
    { id: 'rounded-square', name: 'Rounded square', minRank: 100, weight: 1 },
    { id: 'triangle', name: 'Triangle', minRank: 700, weight: 3 },
    { id: 'diamond', name: 'Diamond', minRank: 700, weight: 3 },
    { id: 'octagon', name: 'Octagon', minRank: 700, weight: 3 },
    { id: 'badge', name: 'Badge', minRank: 1400, weight: 4 }
  ];
  var TYPES = [
    { id: 'postage', name: 'Perforated postage stamp', minRank: 0, weight: 1 },
    { id: 'postmark', name: 'Circular postmark', minRank: 100, weight: 2 },
    { id: 'visa', name: 'Distressed travel visa stamp', minRank: 300, weight: 3 },
    { id: 'seal', name: 'Seal / label', minRank: 700, weight: 3 }
  ];
  var PERFORATIONS = [
    { id: 'round', name: 'Classic round', minRank: 0, weight: 1 },
    { id: 'scallop', name: 'Scallop', minRank: 100, weight: 1 },
    { id: 'serrated', name: 'Serrated', minRank: 300, weight: 2 },
    { id: 'roulette', name: 'Rouletted dashes', minRank: 300, weight: 2 },
    { id: 'none', name: 'None', minRank: 0, weight: 0 }
  ];
  var INKS = [
    { id: 'red', name: 'Red', minRank: 0, weight: 0, color: '#B3261E' },
    { id: 'blue', name: 'Blue', minRank: 0, weight: 0, color: '#1A4E8A' },
    { id: 'green', name: 'Green', minRank: 100, weight: 1, color: '#2F6B3A' },
    { id: 'black', name: 'Black', minRank: 0, weight: 0, color: '#1A1A1A' },
    { id: 'grey', name: 'Grey', minRank: 100, weight: 1, color: '#656565' },
    { id: 'brown', name: 'Brown', minRank: 300, weight: 1, color: '#6B4020' }
  ];
  var BACKGROUNDS = [
    { id: 'tan', name: 'Tan', minRank: 0, weight: 0, color: '#E8D8BC' },
    { id: 'navy', name: 'Navy', minRank: 100, weight: 1, color: '#1E3557' },
    { id: 'red', name: 'Red', minRank: 300, weight: 2, color: '#8C2B2B' },
    { id: 'teal', name: 'Teal', minRank: 700, weight: 2, color: '#1E5C5A' }
  ];
  var TEXTURES = [
    { id: 'none', name: 'None', minRank: 0, weight: 0 },
    { id: 'wove', name: 'Wove', minRank: 0, weight: 1 },
    { id: 'laid', name: 'Laid', minRank: 100, weight: 1 },
    { id: 'granite', name: 'Granite', minRank: 100, weight: 2 },
    { id: 'quadrille', name: 'Quadrille', minRank: 300, weight: 2 },
    { id: 'oblong-quadrille', name: 'Oblong quadrille', minRank: 300, weight: 2 },
    { id: 'laid-batonne', name: 'Laid bâtonné', minRank: 700, weight: 3 }
  ];
  var PRINTS = [
    { id: 'none', name: 'None', minRank: 0, weight: 0 },
    { id: 'guilloche', name: 'Guilloche', minRank: 100, weight: 2 },
    { id: 'halftone', name: 'Halftone', minRank: 100, weight: 2 },
    { id: 'grunge', name: 'Grunge', minRank: 300, weight: 3 },
    { id: 'wavy-cancel', name: 'Wavy cancellation', minRank: 300, weight: 3 }
  ];
  var TREATMENTS = [
    { id: 'none', name: 'Straight ink', minRank: 0, weight: 0 },
    { id: 'riso', name: 'Risograph', minRank: 100, weight: 3 },
    { id: 'thermal', name: 'Thermal receipt', minRank: 100, weight: 2 },
    { id: 'linocut', name: 'Linocut', minRank: 300, weight: 4 },
    { id: 'cyanotype', name: 'Cyanotype', minRank: 700, weight: 5 }
  ];
  var PAPERS = [
    { id: 'album', name: 'Album stock', minRank: 0, weight: 1 },
    { id: 'rag', name: 'Rag paper', minRank: 100, weight: 1 },
    { id: 'tea', name: 'Tea-stained', minRank: 100, weight: 2 },
    { id: 'recycled', name: 'Recycled fleck', minRank: 300, weight: 3 },
    { id: 'blueprint', name: 'Blueprint grid', minRank: 300, weight: 3 },
    { id: 'map', name: 'Map stock', minRank: 700, weight: 4 },
    { id: 'archive', name: 'Archive sheet', minRank: 1400, weight: 5 }
  ];
  var OVERLAYS = [
    { id: 'none', name: 'None', minRank: 0, weight: 0 },
    { id: 'fold', name: 'Fold creases', minRank: 0, weight: 1 },
    { id: 'water', name: 'Water ring', minRank: 100, weight: 2 },
    { id: 'smudge', name: 'Ink smudge', minRank: 300, weight: 3 },
    { id: 'paravion', name: 'PAR AVION stripe', minRank: 300, weight: 3 }
  ];
  var SIZES = [
    { id: 'mini', name: 'Mini', minRank: 0, weight: 0 },
    { id: 'classic', name: 'Classic', minRank: 0, weight: 0 },
    { id: 'large', name: 'Large', minRank: 100, weight: 1 }
  ];
  var TEXTS = [
    { id: 'plain', name: 'No caption', minRank: 0, weight: 0 },
    { id: 'caption', name: 'Caption', minRank: 0, weight: 1 },
    { id: 'place', name: 'Place + caption', minRank: 300, weight: 2 }
  ];

  function presetById(id) {
    for (var i = 0; i < presets.length; i++) if (presets[i].id === id) return presets[i];
    return presets[0];
  }
  function inList(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function isUnlocked(preset, xp) {
    if (xp === undefined && PM.game) xp = PM.game.state().xp;
    return (xp || 0) >= (preset.minRank || 0);
  }
  function unlockedPresets(xp) {
    return presets.filter(function (p) { return isUnlocked(p, xp); });
  }
  function settingsFor(id) {
    var p = presetById(id), out = combo(p.combo);
    out.preset = p.id;
    if (p.colors) { out.colour = p.colors[0]; out.colour2 = p.colors[1]; }
    if (p.colours) { out.colour = p.colours[0]; out.colour2 = p.colours[1]; }
    return out;
  }
  function weightOf(list, id) {
    var item = inList(list, id);
    return item ? (item.weight || 0) : 0;
  }
  function buildCode(settings) {
    settings = settings || {};
    var parts = [
      settings.preset || 'mono-dither', settings.shape || 'rect', settings.type || 'postage',
      settings.perforation || 'round', settings.ink || 'black', settings.background || 'tan',
      settings.texture || 'none', settings.print || 'none', settings.border || 'perforate',
      settings.paper || 'album', settings.treatment || 'none', settings.overlay || 'none',
      settings.size || 'classic', settings.font || 'mono',
      Math.round(Number(settings.wear) || 0), Math.round(Number(settings.rotation) || 0)
    ];
    return parts.join('|');
  }
  function rarityFor(settings) {
    settings = settings || {};
    var p = presetById(settings.preset || 'mono-dither');
    var score = (p.weight || 1) +
      weightOf(BORDERS, settings.border || 'perforate') +
      weightOf(PAPERS, settings.paper || 'album') +
      weightOf(TREATMENTS, settings.treatment || 'none') +
      weightOf(OVERLAYS, settings.overlay || 'none') +
      weightOf(SIZES, settings.size || 'classic') +
      weightOf(SHAPES, settings.shape || 'portrait') +
      weightOf(TYPES, settings.type || 'postage') +
      weightOf(PERFORATIONS, settings.perforation || 'round') +
      weightOf(INKS, settings.ink || 'black') +
      weightOf(BACKGROUNDS, settings.background || 'tan') +
      weightOf(TEXTURES, settings.texture || 'none') +
      weightOf(PRINTS, settings.print || 'none');
    if (settings.text) score += 1;
    if (settings.denomination) score += 1;
    if (score >= 28) return 'mythic';
    if (score >= 20) return 'epic';
    if (score >= 13) return 'rare';
    if (score >= 7) return 'uncommon';
    return 'common';
  }
  function presetThumb(preset, source, size) {
    var c = document.createElement('canvas');
    size = size || 64;
    c.width = size; c.height = size;
    render(c, source, settingsFor(preset.id), size, Math.max(3, Math.round(size * 0.06)));
    return c;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h[0]+h[0]+h[1]+h[1]+h[2]+h[2];
    var n = parseInt(h, 16);
    if (isNaN(n)) n = 0;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function luminance(r, g, b) { return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
  function bayer4(x, y) {
    var m = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    return m[(y & 3) * 4 + (x & 3)] / 16;
  }

  function applyPreset(imageData, presetId, colours) {
    var d = imageData.data, w = imageData.width, h = imageData.height;
    var p = presetById(presetId);
    var cols = (colours && colours.length >= 2) ? colours : p.colors;
    var dark = hexToRgb(cols[0]), light = hexToRgb(cols[1]);
    var i, x, y, r, g, b, lum, t, outR, outG, outB, idx;

    if (presetId === 'mono-dither') {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        idx = (y * w + x) * 4;
        lum = luminance(d[idx], d[idx+1], d[idx+2]);
        t = lum + (bayer4(x, y) - 0.5) * 0.35 > 0.5 ? 1 : 0;
        d[idx] = dark.r + (light.r - dark.r) * t;
        d[idx+1] = dark.g + (light.g - dark.g) * t;
        d[idx+2] = dark.b + (light.b - dark.b) * t;
        d[idx+3] = 255;
      }
      return imageData;
    }
    if (presetId === 'halftone') {
      var cell = Math.max(4, Math.round(w / 64));
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        idx = (y * w + x) * 4;
        lum = luminance(d[idx], d[idx+1], d[idx+2]);
        var cx = (x % cell) - cell / 2, cy = (y % cell) - cell / 2;
        var dist = Math.sqrt(cx * cx + cy * cy) / (cell * 0.72);
        var dot = dist < (1 - lum) ? 0 : 1;
        if (dist > (1 - lum) - 0.15 && dist < (1 - lum) + 0.15) dot = clamp((dist - (1 - lum) + 0.15) / 0.3, 0, 1);
        d[idx] = dark.r + (light.r - dark.r) * dot;
        d[idx+1] = dark.g + (light.g - dark.g) * dot;
        d[idx+2] = dark.b + (light.b - dark.b) * dot;
        d[idx+3] = 255;
      }
      return imageData;
    }
    if (presetId === 'duotone-orange') {
      for (i = 0; i < d.length; i += 4) {
        lum = clamp((luminance(d[i], d[i+1], d[i+2]) - 0.5) * 1.15 + 0.5, 0, 1);
        d[i] = dark.r + (light.r - dark.r) * lum;
        d[i+1] = dark.g + (light.g - dark.g) * lum;
        d[i+2] = dark.b + (light.b - dark.b) * lum;
        d[i+3] = 255;
      }
      return imageData;
    }
    if (presetId === 'sepia') {
      for (i = 0; i < d.length; i += 4) {
        r = d[i]; g = d[i+1]; b = d[i+2];
        lum = luminance(r, g, b);
        var sr = clamp(lum * 255 * 1.05 + 30, 0, 255);
        var sg = clamp(lum * 255 * 0.88 + 18, 0, 255);
        var sb = clamp(lum * 255 * 0.68 + 8, 0, 255);
        d[i] = clamp(dark.r + (sr - dark.r * 0.2) * lum * 0.9 + (light.r - 255) * 0.05, 0, 255);
        d[i+1] = clamp(dark.g + (sg - dark.g * 0.2) * lum * 0.9, 0, 255);
        d[i+2] = clamp(dark.b + (sb - dark.b * 0.2) * lum * 0.9, 0, 255);
        d[i+3] = 255;
      }
      return imageData;
    }
    if (presetId === 'engraving') {
      var src = new Uint8ClampedArray(d);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        idx = (y * w + x) * 4;
        lum = luminance(src[idx], src[idx+1], src[idx+2]);
        var edge = 0;
        if (x < w - 1 && y < h - 1) {
          var idxR = idx + 4, idxD = idx + w * 4;
          edge = clamp((Math.abs(lum - luminance(src[idxR], src[idxR+1], src[idxR+2])) +
            Math.abs(lum - luminance(src[idxD], src[idxD+1], src[idxD+2]))) * 2.5, 0, 1);
        }
        var line = ((x + y) % 4 < 2) ? 0.88 : 1;
        var line2 = ((x - y + 1000) % 7 < 1) ? 0.82 : 1;
        var tone = clamp(lum * line * (lum < 0.45 ? line2 : 1) - edge * 0.45, 0, 1);
        t = tone > 0.52 ? 1 : tone > 0.18 ? (tone - 0.18) / 0.34 : 0;
        d[idx] = dark.r + (light.r - dark.r) * t;
        d[idx+1] = dark.g + (light.g - dark.g) * t;
        d[idx+2] = dark.b + (light.b - dark.b) * t;
        d[idx+3] = 255;
      }
      return imageData;
    }
    if (presetId === 'pixel-mosaic') {
      var block = Math.max(3, Math.round(w / 48));
      for (y = 0; y < h; y += block) for (x = 0; x < w; x += block) {
        var sumR = 0, sumG = 0, sumB = 0, count = 0, yy, xx, j;
        for (yy = y; yy < y + block && yy < h; yy++) for (xx = x; xx < x + block && xx < w; xx++) {
          j = (yy * w + xx) * 4;
          sumR += d[j]; sumG += d[j+1]; sumB += d[j+2]; count++;
        }
        lum = luminance(sumR / count, sumG / count, sumB / count);
        var q = Math.round(lum * 4) / 4;
        outR = dark.r + (light.r - dark.r) * q;
        outG = dark.g + (light.g - dark.g) * q;
        outB = dark.b + (light.b - dark.b) * q;
        for (yy = y; yy < y + block && yy < h; yy++) for (xx = x; xx < x + block && xx < w; xx++) {
          j = (yy * w + xx) * 4;
          var gap = (xx === x || yy === y) ? 0.85 : 1;
          d[j] = outR * gap; d[j+1] = outG * gap; d[j+2] = outB * gap; d[j+3] = 255;
        }
      }
      return imageData;
    }
    for (i = 0; i < d.length; i += 4) {
      lum = luminance(d[i], d[i+1], d[i+2]);
      d[i] = d[i+1] = d[i+2] = Math.round(lum * 255);
    }
    return imageData;
  }

  function applyTreatment(imageData, treatmentId, colours) {
    if (!treatmentId || treatmentId === 'none') return imageData;
    var d = imageData.data, w = imageData.width, h = imageData.height;
    var dark = hexToRgb((colours && colours[0]) || '#1A1712');
    var light = hexToRgb((colours && colours[1]) || '#EFE6D0');
    var x, y, idx, lum, t, src, band, fade;
    if (treatmentId === 'riso') {
      src = new Uint8ClampedArray(d);
      var inkA = hexToRgb('#F25C54'), inkB = hexToRgb('#2D5F8B');
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        idx = (y * w + x) * 4;
        var ox = Math.min(w - 1, x + Math.max(2, Math.round(w / 120)));
        var oy = Math.max(0, y - Math.max(1, Math.round(h / 200)));
        var shift = luminance(src[(oy * w + ox) * 4], src[(oy * w + ox) * 4 + 1], src[(oy * w + ox) * 4 + 2]);
        t = shift + (bayer4(x, y) - 0.5) * 0.6 > 0.48 ? 1 : 0;
        var grain = bayer4(x + 1, y + 2) * 22 - 11;
        d[idx] = clamp((t ? light.r : inkA.r) + grain, 0, 255);
        d[idx+1] = clamp((t ? light.g : inkB.g) + grain, 0, 255);
        d[idx+2] = clamp((t ? inkB.b : inkA.b) + grain, 0, 255);
        d[idx+3] = 255;
      }
      return imageData;
    }
    if (treatmentId === 'cyanotype') {
      var cyDark = hexToRgb('#0B3C6B'), cyLight = hexToRgb('#F6FBFF');
      for (idx = 0; idx < d.length; idx += 4) {
        lum = luminance(d[idx], d[idx+1], d[idx+2]);
        lum = clamp((lum - 0.42) * 1.35 + 0.42, 0, 1);
        d[idx] = cyDark.r + (cyLight.r - cyDark.r) * lum;
        d[idx+1] = cyDark.g + (cyLight.g - cyDark.g) * lum;
        d[idx+2] = cyDark.b + (cyLight.b - cyDark.b) * lum;
        d[idx+3] = 255;
      }
      return imageData;
    }
    if (treatmentId === 'thermal') {
      for (y = 0; y < h; y++) {
        band = Math.round(y / Math.max(3, h / 44)) % 3;
        fade = 1 - (y / h) * 0.32;
        for (x = 0; x < w; x++) {
          idx = (y * w + x) * 4;
          lum = Math.round(luminance(d[idx], d[idx+1], d[idx+2]) * 6) / 6 * fade;
          if (band === 1 && y % 11 < 2) lum *= 0.72;
          var grey = clamp(Math.round(lum * 255), 0, 255);
          d[idx] = d[idx+1] = d[idx+2] = grey; d[idx+3] = 255;
        }
      }
      return imageData;
    }
    if (treatmentId === 'linocut') {
      src = new Uint8ClampedArray(d);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        idx = (y * w + x) * 4;
        lum = luminance(src[idx], src[idx+1], src[idx+2]);
        t = lum > 0.5 ? 1 : 0;
        if (t && (x + y * 2) % 9 < 2 && lum < 0.78) t = 0.55;
        d[idx] = dark.r + (light.r - dark.r) * t;
        d[idx+1] = dark.g + (light.g - dark.g) * t;
        d[idx+2] = dark.b + (light.b - dark.b) * t;
        d[idx+3] = 255;
      }
    }
    return imageData;
  }

  function drawPerforatedEdge(ctx, w, h, pad, paper) {
    ctx.save();
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(pad - 0.5, pad - 0.5, w - pad * 2 + 1, h - pad * 2 + 1);
    var r = Math.max(2, Math.round(pad * 0.22)), step = r * 3.2, x, y;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    function hole(cx, cy) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
    for (x = pad; x <= w - pad; x += step) { hole(x, pad * 0.45); hole(x, h - pad * 0.45); }
    for (y = pad + step; y <= h - pad - step; y += step) { hole(pad * 0.45, y); hole(w - pad * 0.45, y); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.setLineDash([3, 3]);
    ctx.strokeRect(pad + 4, pad + 4, w - pad * 2 - 8, h - pad * 2 - 8);
    ctx.setLineDash([]);
    ctx.restore();
  }

  function paperFill(ctx, w, h, paperId, paperColor) {
    var i, x, y;
    if (paperId === 'tea') {
      var g = ctx.createRadialGradient(w * .35, h * .4, w * .05, w * .5, h * .5, w * .8);
      g.addColorStop(0, '#F4E6B8'); g.addColorStop(1, '#C9A56B');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = .12; ctx.fillStyle = '#7A4A12';
      for (i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.arc((i * 137 % w), (i * 211 % h), w * (.06 + i * .012), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (paperId === 'blueprint') {
      ctx.fillStyle = '#123C69'; ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = .3; ctx.strokeStyle = '#EAF4FF'; ctx.lineWidth = 1;
      for (i = 0; i <= w; i += Math.max(8, Math.round(w / 24))) {
        ctx.beginPath(); ctx.moveTo(i + .5, 0); ctx.lineTo(i + .5, h); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i + .5); ctx.lineTo(w, i + .5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (paperId === 'recycled') {
      ctx.fillStyle = '#DFDDD2'; ctx.fillRect(0, 0, w, h);
      for (i = 0; i < Math.round(w * 1.6); i++) {
        x = (i * 97) % w; y = (i * 53) % h;
        ctx.fillStyle = i % 3 ? 'rgba(60,55,45,.22)' : 'rgba(255,255,255,.6)';
        ctx.fillRect(x, y, i % 4 === 0 ? 3 : 2, 2);
      }
    } else {
      ctx.fillStyle = paperColor || '#EDE7D6'; ctx.fillRect(0, 0, w, h);
      if (paperId === 'rag' || paperId === 'map' || paperId === 'archive') {
        ctx.globalAlpha = .1; ctx.strokeStyle = '#16181D'; ctx.lineWidth = 1;
        for (i = 0; i < 18; i++) {
          y = (i * 71) % h;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + (i % 3)); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
  }

  var texCache = {};
  function inkColor(id) { var it = inList(INKS, id); return it ? it.color : '#1A1A1A'; }
  function bgColor(id) { var it = inList(BACKGROUNDS, id); return it ? it.color : '#E8D8BC'; }
  function contrastInk(bg) {
    var rgb = hexToRgb(bg); var L = luminance(rgb.r, rgb.g, rgb.b);
    return L > 0.52 ? 'rgba(20,20,20,.82)' : 'rgba(245,240,230,.88)';
  }
  function shapeMetrics(shape, w, h) {
    shape = shape || 'portrait';
    var m = { x: 0, y: 0, w: w, h: h, r: Math.min(w, h) * 0.08 };
    if (shape === 'square') { var s = Math.min(w, h); m = { x: (w - s) / 2, y: (h - s) / 2, w: s, h: s, r: s * 0.08 }; }
    else if (shape === 'landscape') { m.h = h * 0.78; m.y = (h - m.h) / 2; }
    else if (shape === 'portrait') { m.w = w * 0.78; m.x = (w - m.w) / 2; }
    else if (shape === 'strip') { m.h = h * 0.42; m.y = (h - m.h) / 2; m.r = m.h * 0.08; }
    else if (shape === 'mini') { m.w = w * 0.62; m.h = h * 0.62; m.x = (w - m.w) / 2; m.y = (h - m.h) / 2; }
    else if (shape === 'large-postage') { m.w = w * 0.94; m.h = h * 0.94; m.x = (w - m.w) / 2; m.y = (h - m.h) / 2; }
    else if (shape === 'rounded-square') { var s2 = Math.min(w, h) * 0.92; m = { x: (w - s2) / 2, y: (h - s2) / 2, w: s2, h: s2, r: s2 * 0.16 }; }
    else if (shape === 'round' || shape === 'scallop-round') { var d = Math.min(w, h) * 0.92; m = { x: (w - d) / 2, y: (h - d) / 2, w: d, h: d, r: d / 2 }; }
    else if (shape === 'oval') { m.w = w * 0.9; m.h = h * 0.68; m.x = (w - m.w) / 2; m.y = (h - m.h) / 2; m.r = m.h / 2; }
    else if (shape === 'badge') { m.w = w * 0.86; m.h = h * 0.86; m.x = (w - m.w) / 2; m.y = (h - m.h) / 2; }
    return m;
  }
  function traceShape(ctx, shape, w, h, inset) {
    inset = inset || 0;
    var m = shapeMetrics(shape, w, h);
    var x = m.x + inset, y = m.y + inset, sw = m.w - inset * 2, sh = m.h - inset * 2;
    var r = Math.max(0, Math.min(m.r, sw / 2, sh / 2));
    ctx.beginPath();
    if (shape === 'round' || shape === 'oval') {
      ctx.ellipse(x + sw / 2, y + sh / 2, sw / 2, sh / 2, 0, 0, Math.PI * 2);
    } else if (shape === 'scallop-round') {
      var cx = x + sw / 2, cy = y + sh / 2, rad = sw / 2, scallops = 24;
      for (var i = 0; i < scallops; i++) {
        var a0 = (i / scallops) * Math.PI * 2, a1 = ((i + 1) / scallops) * Math.PI * 2, am = (a0 + a1) / 2;
        var orr = rad, irr = rad - Math.max(4, rad * 0.08);
        var p1x = cx + Math.cos(a0) * orr, p1y = cy + Math.sin(a0) * orr;
        var p2x = cx + Math.cos(am) * irr, p2y = cy + Math.sin(am) * irr;
        var p3x = cx + Math.cos(a1) * orr, p3y = cy + Math.sin(a1) * orr;
        if (i === 0) ctx.moveTo(p1x, p1y);
        ctx.quadraticCurveTo(p2x, p2y, p3x, p3y);
      }
      ctx.closePath();
    } else if (shape === 'triangle') {
      ctx.moveTo(x + sw / 2, y); ctx.lineTo(x + sw, y + sh); ctx.lineTo(x, y + sh); ctx.closePath();
    } else if (shape === 'diamond') {
      ctx.moveTo(x + sw / 2, y); ctx.lineTo(x + sw, y + sh / 2); ctx.lineTo(x + sw / 2, y + sh); ctx.lineTo(x, y + sh / 2); ctx.closePath();
    } else if (shape === 'octagon') {
      var c = Math.min(sw, sh) * 0.29;
      ctx.moveTo(x + c, y); ctx.lineTo(x + sw - c, y); ctx.lineTo(x + sw, y + c); ctx.lineTo(x + sw, y + sh - c);
      ctx.lineTo(x + sw - c, y + sh); ctx.lineTo(x + c, y + sh); ctx.lineTo(x, y + sh - c); ctx.lineTo(x, y + c); ctx.closePath();
    } else if (shape === 'badge') {
      ctx.moveTo(x + r, y); ctx.lineTo(x + sw - r, y); ctx.quadraticCurveTo(x + sw, y, x + sw, y + r);
      ctx.lineTo(x + sw, y + sh - r * 1.8); ctx.lineTo(x + sw / 2, y + sh); ctx.lineTo(x, y + sh - r * 1.8);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    } else {
      ctx.moveTo(x + r, y); ctx.arcTo(x + sw, y, x + sw, y + sh, r); ctx.arcTo(x + sw, y + sh, x, y + sh, r);
      ctx.arcTo(x, y + sh, x, y, r); ctx.arcTo(x, y, x + sw, y, r); ctx.closePath();
    }
  }
  function drawPerforation(ctx, w, h, shape, perf, color) {
    perf = perf || 'round';
    if (perf === 'none') return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    traceShape(ctx, shape, w, h, 0);
    var path = new Path2D();
    // approximate by walking bounds; easier to stroke dashes/scallops using clip
    ctx.restore();
    ctx.save();
    traceShape(ctx, shape, w, h, 0);
    ctx.clip();
    ctx.globalCompositeOperation = 'destination-out';
    var m = shapeMetrics(shape, w, h);
    var step = Math.max(10, Math.min(w, h) * 0.055);
    var r = step * 0.22;
    function punch(px, py) {
      ctx.beginPath();
      if (perf === 'round') ctx.arc(px, py, r, 0, Math.PI * 2);
      else if (perf === 'scallop') { ctx.arc(px, py, r * 1.2, 0, Math.PI * 2); }
      else if (perf === 'serrated') { ctx.moveTo(px, py - r); ctx.lineTo(px + r, py); ctx.lineTo(px, py + r); ctx.lineTo(px - r, py); ctx.closePath(); }
      else if (perf === 'roulette') { ctx.rect(px - r * 1.4, py - r * 0.45, r * 2.8, r * 0.9); }
      else ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (var x = m.x + step / 2; x < m.x + m.w; x += step) { punch(x, m.y + 2); punch(x, m.y + m.h - 2); }
    for (var y = m.y + step / 2; y < m.y + m.h; y += step) { punch(m.x + 2, y); punch(m.x + m.w - 2, y); }
    ctx.restore();
  }
  function textureCanvas(id, scale) {
    id = id || 'none';
    if (id === 'none') return null;
    var size = clamp(Math.round(32 + (Number(scale) || 50) * 0.9), 24, 128);
    var key = id + ':' + size;
    if (texCache[key]) return texCache[key];
    var c = document.createElement('canvas'); c.width = size; c.height = size;
    var x = c.getContext('2d');
    x.clearRect(0, 0, size, size);
    if (id === 'wove') {
      x.fillStyle = 'rgba(255,255,255,.035)'; x.fillRect(0, 0, size, size);
      for (var i = 0; i < 220; i++) { x.fillStyle = 'rgba(0,0,0,' + (0.01 + Math.random() * 0.03) + ')'; x.fillRect(Math.random() * size, Math.random() * size, 1, 1); }
    } else if (id === 'laid') {
      x.strokeStyle = 'rgba(0,0,0,.08)'; x.lineWidth = 1;
      for (var y = 0; y < size; y += 6) { x.beginPath(); x.moveTo(0, y + .5); x.lineTo(size, y + .5); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,.05)';
      for (var y2 = 3; y2 < size; y2 += 24) { x.beginPath(); x.moveTo(0, y2 + .5); x.lineTo(size, y2 + .5); x.stroke(); }
    } else if (id === 'granite') {
      for (var g = 0; g < 500; g++) { var a = 0.015 + Math.random() * 0.05; x.fillStyle = Math.random() > .5 ? 'rgba(0,0,0,' + a + ')' : 'rgba(255,255,255,' + a + ')'; x.fillRect(Math.random() * size, Math.random() * size, 1, 1); }
    } else if (id === 'quadrille') {
      x.strokeStyle = 'rgba(0,0,0,.08)';
      for (var q = 0; q <= size; q += 12) { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, size); x.stroke(); x.beginPath(); x.moveTo(0, q); x.lineTo(size, q); x.stroke(); }
    } else if (id === 'oblong-quadrille') {
      x.strokeStyle = 'rgba(0,0,0,.08)';
      for (var ox = 0; ox <= size; ox += 16) { x.beginPath(); x.moveTo(ox, 0); x.lineTo(ox, size); x.stroke(); }
      for (var oy = 0; oy <= size; oy += 10) { x.beginPath(); x.moveTo(0, oy); x.lineTo(size, oy); x.stroke(); }
    } else if (id === 'laid-batonne') {
      x.strokeStyle = 'rgba(0,0,0,.07)';
      for (var ly = 0; ly < size; ly += 6) { x.beginPath(); x.moveTo(0, ly); x.lineTo(size, ly); x.stroke(); }
      x.strokeStyle = 'rgba(0,0,0,.12)';
      for (var lx = 0; lx <= size; lx += 18) { x.beginPath(); x.moveTo(lx, 0); x.lineTo(lx, size); x.stroke(); }
      for (var ly2 = 0; ly2 <= size; ly2 += 18) { x.beginPath(); x.moveTo(0, ly2); x.lineTo(size, ly2); x.stroke(); }
    }
    texCache[key] = c;
    return c;
  }
  function drawTexture(ctx, w, h, id, scale, opacity) {
    var t = textureCanvas(id, scale);
    if (!t) return;
    ctx.save();
    ctx.globalAlpha = clamp((Number(opacity) || 0) / 100, 0, 0.8);
    ctx.fillStyle = ctx.createPattern(t, 'repeat');
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  function drawPrint(ctx, w, h, id, ink) {
    if (!id || id === 'none') return;
    ctx.save();
    ctx.strokeStyle = ink || 'rgba(0,0,0,.2)';
    ctx.fillStyle = ink || 'rgba(0,0,0,.2)';
    if (id === 'guilloche') {
      ctx.globalAlpha = 0.18; ctx.lineWidth = 1;
      for (var i = 0; i < 10; i++) {
        ctx.beginPath();
        for (var x = 0; x <= w; x += 4) {
          var y = h * 0.15 + i * (h * 0.08) + Math.sin((x / w) * Math.PI * 8 + i) * h * 0.05;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    } else if (id === 'halftone') {
      ctx.globalAlpha = 0.12;
      var step = 8;
      for (var y = 0; y < h; y += step) for (var x = 0; x < w; x += step) {
        var r = ((x + y) % 16 === 0) ? 1.8 : 1;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    } else if (id === 'grunge') {
      ctx.globalAlpha = 0.12;
      for (var g = 0; g < 120; g++) { ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 18 + 2, 1); }
    } else if (id === 'wavy-cancel') {
      ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(2, w * 0.01);
      for (var k = 0; k < 5; k++) {
        ctx.beginPath();
        var base = h * (0.28 + k * 0.11);
        for (var x = -10; x <= w + 10; x += 8) {
          var y = base + Math.sin((x / w) * Math.PI * 6) * h * 0.03;
          if (x === -10) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  function drawType(ctx, w, h, opts, ink) {
    var type = opts.type || 'postage';
    var date = opts.date || (function(){var d=new Date(),p=function(n){return n<10?'0'+n:String(n);};return p(d.getDate())+'|'+p(d.getMonth()+1)+'|'+String(d.getFullYear()).slice(-2);})();
    var city = String(opts.city || '').toUpperCase().slice(0, 20);
    var country = String(opts.country || '').toUpperCase().slice(0, 20);
    var denom = String(opts.denomination || '').toUpperCase().slice(0, 10);
    var font = opts.font === 'serif' ? 'Georgia, serif' : opts.font === 'display' ? '"Bebas Neue", sans-serif' : '"IBM Plex Mono", monospace';
    ctx.save();
    ctx.fillStyle = ink; ctx.strokeStyle = ink;
    if (type === 'postmark') {
      ctx.globalAlpha = 0.84; ctx.lineWidth = Math.max(2, w * 0.012);
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = Math.max(1, w * 0.006);
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.22, 0, Math.PI * 2); ctx.stroke();
      ctx.font = '700 ' + Math.max(10, Math.round(w * 0.04)) + 'px ' + font;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(city || 'POSTMARK', w * 0.5, h * 0.42);
      ctx.font = '600 ' + Math.max(9, Math.round(w * 0.032)) + 'px ' + font;
      ctx.fillText(country || date, w * 0.5, h * 0.5);
      ctx.fillText(date, w * 0.5, h * 0.58);
      ctx.globalAlpha = 0.45; ctx.lineWidth = Math.max(2, w * 0.01);
      for (var i = 0; i < 4; i++) {
        var y = h * (0.36 + i * 0.09);
        ctx.beginPath(); ctx.moveTo(w * 0.62, y);
        for (var x = w * 0.62; x <= w * 0.92; x += 8) ctx.lineTo(x, y + Math.sin((x / w) * 30) * 3);
        ctx.stroke();
      }
    } else if (type === 'visa') {
      ctx.globalAlpha = 0.8; ctx.lineWidth = Math.max(2, w * 0.01);
      ctx.strokeRect(w * 0.12, h * 0.2, w * 0.76, h * 0.6);
      ctx.font = '700 ' + Math.max(12, Math.round(w * 0.055)) + 'px ' + font;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('VISA', w * 0.5, h * 0.38);
      ctx.font = '600 ' + Math.max(9, Math.round(w * 0.03)) + 'px ' + font;
      ctx.fillText(city || country || 'ENTRY', w * 0.5, h * 0.52);
      ctx.fillText(date, w * 0.5, h * 0.64);
      ctx.globalAlpha = 0.22;
      for (var d = 0; d < 90; d++) ctx.fillRect(w * 0.12 + Math.random() * w * 0.76, h * 0.2 + Math.random() * h * 0.6, Math.random() * 12 + 2, 1);
    } else if (type === 'seal') {
      ctx.globalAlpha = 0.85; ctx.lineWidth = Math.max(2, w * 0.011);
      ctx.beginPath(); ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, 0, Math.PI * 2); ctx.stroke();
      ctx.font = '700 ' + Math.max(10, Math.round(w * 0.036)) + 'px ' + font;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(denom || 'OFFICIAL', w * 0.5, h * 0.46);
      ctx.fillText(city || country || date, w * 0.5, h * 0.58);
    } else {
      if (denom) {
        ctx.globalAlpha = 0.9;
        ctx.font = '700 ' + Math.max(10, Math.round(w * 0.045)) + 'px ' + font;
        ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
        ctx.fillText(denom, w * 0.88, h * 0.88);
      }
    }
    ctx.restore();
  }
  function applyWear(ctx, w, h, wear) {
    wear = clamp(Number(wear) || 0, 0, 100);
    if (!wear) return;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = wear / 180;
    for (var i = 0; i < wear * 2; i++) {
      ctx.fillStyle = 'rgba(0,0,0,' + (0.08 + Math.random() * 0.18) + ')';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 8 + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPaper(ctx, w, h, pad, opts) {
    var border = opts.border || 'perforate', paperId = opts.paper || 'album';
    var shape = opts.shape || 'portrait';
    var perf = opts.perforation || (border === 'perforate' ? 'round' : 'none');
    var paper = opts.paperColor || bgColor(opts.background) || '#EDE7D6';
    var step, x, y, i;
    ctx.save();
    traceShape(ctx, shape, w, h, 0);
    ctx.clip();
    paperFill(ctx, w, h, paperId, paper);
    drawTexture(ctx, w, h, opts.texture, opts.textureScale, opts.textureOpacity);
    drawPrint(ctx, w, h, opts.print, contrastInk(paper));
    var line = contrastInk(paper);
    var inset = Math.max(3, pad * 0.35);
    ctx.save();
    traceShape(ctx, shape, w, h, inset);
    ctx.strokeStyle = line; ctx.lineWidth = Math.max(1.5, w * .005);
    if (border === 'double') { ctx.stroke(); traceShape(ctx, shape, w, h, inset + pad * 0.35); ctx.stroke(); }
    else if (border === 'neon') { ctx.strokeStyle = '#C6FF3D'; ctx.shadowColor = '#C6FF3D'; ctx.shadowBlur = 8; ctx.stroke(); }
    else if (border === 'stitch') { ctx.setLineDash([Math.max(5, w * .018), Math.max(4, w * .014)]); ctx.stroke(); }
    else if (border === 'guilloche') { ctx.globalAlpha = .45; ctx.stroke(); }
    else if (border === 'zigzag') { ctx.setLineDash([6, 4]); ctx.stroke(); }
    else if (border === 'film' || border === 'ticket' || border === 'meter' || border === 'classic' || border === 'washi' || border === 'perforate') { ctx.stroke(); }
    else { ctx.stroke(); }
    ctx.restore();
    if (border === 'film' || border === 'ticket') {
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
      step = h / 12;
      for (y = step * .75; y < h; y += step) {
        ctx.fillRect(w * .035, y - step * .22, w * .045, step * .44);
        ctx.fillRect(w * .92, y - step * .22, w * .045, step * .44);
      }
      if (border === 'ticket') {
        [[w / 2, 0], [w / 2, h], [0, h / 2], [w, h / 2]].forEach(function (pt) {
          ctx.beginPath(); ctx.arc(pt[0], pt[1], w * .055, 0, Math.PI * 2); ctx.fill();
        });
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (border === 'washi') {
      ctx.globalAlpha = .45; ctx.fillStyle = '#F6A6C0';
      ctx.save(); ctx.translate(w * .2, pad * .25); ctx.rotate(-.32); ctx.fillRect(-w * .16, -h * .035, w * .32, h * .07); ctx.restore();
      ctx.fillStyle = '#9AD8D2';
      ctx.save(); ctx.translate(w * .8, h - pad * .25); ctx.rotate(-.32); ctx.fillRect(-w * .16, -h * .035, w * .32, h * .07); ctx.restore();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    drawPerforation(ctx, w, h, shape, perf, paper);
  }

  function drawBorderTop(ctx, w, h, pad, border) {
    ctx.save();
    if (border === 'meter') {
      ctx.strokeStyle = 'rgba(20,20,20,.62)'; ctx.lineWidth = Math.max(3, w * .012);
      for (var i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(w * .54, h * (.2 + i * .18));
        ctx.lineTo(w * .95, h * (.12 + i * .18));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(20,20,20,.78)';
      ctx.font = '600 ' + Math.max(9, Math.round(w * .035)) + 'px "IBM Plex Mono", monospace';
      ctx.fillText('METER', w * .58, h * .12);
    } else if (border === 'ticket') {
      ctx.strokeStyle = 'rgba(20,20,20,.6)'; ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath(); ctx.moveTo(pad, h * .13); ctx.lineTo(pad, h * .87); ctx.stroke();
      ctx.setLineDash([]);
    } else if (border === 'stitch') {
      ctx.fillStyle = '#B8B8B8'; ctx.strokeStyle = '#2C2C2C'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(w - pad * .3, pad * .12); ctx.lineTo(w - pad * .9, pad * .55);
      ctx.lineTo(w - pad * .62, pad * .75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(w - pad * .33, pad * .08, Math.max(2, w * .008), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawOverlay(ctx, w, h, overlay) {
    if (!overlay || overlay === 'none') return;
    ctx.save();
    if (overlay === 'fold') {
      ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = 2;
      [0.34, 0.68].forEach(function (f) {
        ctx.beginPath(); ctx.moveTo(w * f, 0); ctx.lineTo(w * f, h); ctx.stroke();
      });
      ctx.strokeStyle = 'rgba(0,0,0,.18)';
      [0.345, 0.685].forEach(function (f) {
        ctx.beginPath(); ctx.moveTo(w * f, 0); ctx.lineTo(w * f, h); ctx.stroke();
      });
      ctx.beginPath(); ctx.moveTo(0, h * .5); ctx.lineTo(w, h * .5); ctx.stroke();
    } else if (overlay === 'water') {
      ctx.strokeStyle = 'rgba(30,70,90,.32)'; ctx.lineWidth = Math.max(2, w * .01);
      [w * .18, w * .26, w * .34].forEach(function (r) {
        ctx.beginPath(); ctx.arc(w * .74, h * .72, r, 0, Math.PI * 2); ctx.stroke();
      });
    } else if (overlay === 'smudge') {
      var g = ctx.createRadialGradient(w * .3, h * .68, 2, w * .3, h * .68, w * .2);
      g.addColorStop(0, 'rgba(20,18,16,.34)'); g.addColorStop(1, 'rgba(20,18,16,0)');
      ctx.fillStyle = g; ctx.fillRect(w * .08, h * .46, w * .45, h * .42);
    } else if (overlay === 'paravion') {
      ctx.translate(w * .16, h * .13); ctx.rotate(-.28);
      ctx.fillStyle = '#17324D';
      ctx.fillRect(-w * .22, -h * .045, w * .44, h * .09);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '600 ' + Math.max(10, Math.round(w * .045)) + 'px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PAR AVION', 0, 0);
      ctx.fillStyle = '#C2185B';
      ctx.fillRect(-w * .22, h * .045, w * .44, h * .012);
      ctx.fillStyle = '#5CE1E6';
      ctx.fillRect(-w * .22, h * .057, w * .44, h * .012);
    }
    ctx.restore();
  }

  function sizePad(size, w, shape) {
    if (shape === 'round' || shape === 'scallop-round' || shape === 'oval' || shape === 'badge') return Math.max(14, Math.round(w * .12));
    if (size === 'mini') return Math.max(12, Math.round(w * .09));
    if (size === 'large' || size === 'large-postage') return Math.max(8, Math.round(w * .045));
    return Math.max(10, Math.round(w * .055));
  }
  function shapeRatio(shape) {
    if (shape === 'portrait') return 0.78;
    if (shape === 'landscape') return 1.28;
    if (shape === 'strip') return 2.2;
    return 1;
  }

  function render(canvas, source, opts, width, forcedPad) {
    opts = opts || {};
    var st = opts.settings || {};
    var w = opts.width || width || canvas.width || 320;
    var shape = opts.shape || st.shape || 'portrait';
    var ratio = shapeRatio(shape);
    var h = opts.height || Math.round(w / (ratio < 1 ? ratio : 1) * (ratio > 1 ? 1 / ratio : 1));
    if (ratio === 1) h = opts.height || w;
    else if (ratio < 1) h = opts.height || Math.round(w / ratio);
    else h = opts.height || Math.round(w / ratio);
    h = Math.max(120, Math.min(h, w * 1.6));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return canvas;

    var presetId = opts.preset || st.preset || 'mono-dither';
    var p = presetById(presetId);
    var colours = (opts.colour && opts.colour2) ? [opts.colour, opts.colour2] :
      (st.colour && st.colour2) ? [st.colour, st.colour2] : null;
    var paperId = opts.paper || st.paper || 'album';
    var paperColor = bgColor(opts.background || st.background) || p.colors[1];
    if (!inList(BACKGROUNDS, opts.background || st.background) && (opts.paper || st.paper) && !inList(PAPERS, opts.paper || st.paper)) paperColor = opts.paper || st.paper;
    if (colours) paperColor = colours[1] || paperColor;
    var border = opts.border || st.border || 'perforate';
    var treatment = opts.treatment || st.treatment || 'none';
    var overlay = opts.overlay || st.overlay || 'none';
    var size = opts.size || st.size || 'classic';
    var perf = opts.perforation || st.perforation || (border === 'perforate' ? 'round' : 'none');
    var type = opts.type || st.type || 'postage';
    var ink = inkColor(opts.ink || st.ink || 'black');
    var texture = opts.texture || st.texture || 'none';
    var print = opts.print || st.print || 'none';
    var textureScale = opts.textureScale != null ? opts.textureScale : (st.textureScale != null ? st.textureScale : 50);
    var textureOpacity = opts.textureOpacity != null ? opts.textureOpacity : (st.textureOpacity != null ? st.textureOpacity : 18);
    var wear = opts.wear != null ? opts.wear : (st.wear != null ? st.wear : 12);
    var rot = ((opts.rotation != null ? opts.rotation : (st.rotation || 0)) * Math.PI) / 180;
    var pad = forcedPad != null ? forcedPad : (opts.pad != null ? opts.pad : sizePad(size, w, shape));

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rot);
    ctx.translate(-w / 2, -h / 2);

    drawPaper(ctx, w, h, pad, {
      border: border, paper: paperId, paperColor: paperColor, shape: shape, perforation: perf,
      background: opts.background || st.background, texture: texture, textureScale: textureScale,
      textureOpacity: textureOpacity, print: print
    });

    var iw = w - pad * 2, ih = h - pad * 2;
    if (iw > 0 && ih > 0) {
      ctx.save();
      traceShape(ctx, shape, w, h, pad * 0.55);
      ctx.clip();
      var off = render._off;
      if (!off) { off = document.createElement('canvas'); render._off = off; }
      if (off.width !== iw) off.width = iw;
      if (off.height !== ih) off.height = ih;
      var octx = off.getContext('2d', { willReadFrequently: true });
      octx.clearRect(0, 0, iw, ih);
      if (source) {
        var sw = source.videoWidth || source.naturalWidth || source.width || iw;
        var sh = source.videoHeight || source.naturalHeight || source.height || ih;
        if (sw > 0 && sh > 0) {
          var scale = Math.max(iw / sw, ih / sh);
          var dw = sw * scale, dh = sh * scale;
          octx.drawImage(source, (iw - dw) / 2, (ih - dh) / 2, dw, dh);
        }
      } else {
        octx.fillStyle = paperColor; octx.fillRect(0, 0, iw, ih);
      }
      try {
        var img = octx.getImageData(0, 0, iw, ih);
        applyPreset(img, presetId, colours);
        applyTreatment(img, treatment, colours);
        octx.putImageData(img, 0, 0);
      } catch (e) { /* tainted canvas */ }
      ctx.drawImage(off, pad, pad);
      ctx.restore();
    }

    drawBorderTop(ctx, w, h, pad, border);
    drawType(ctx, w, h, {
      type: type, date: opts.date || st.date || (function(){var d=new Date(),p=function(n){return n<10?'0'+n:String(n);};return p(d.getDate())+'|'+p(d.getMonth()+1)+'|'+String(d.getFullYear()).slice(-2);})(),
      city: opts.city || st.city || opts.place || st.place || '',
      country: opts.country || st.country || '',
      denomination: opts.denomination || st.denomination || '',
      font: opts.font || st.font || 'mono'
    }, ink);

    var caption = opts.text != null ? opts.text : st.text;
    if (caption) {
      ctx.save();
      var fs = Math.max(11, Math.round(w * .04));
      ctx.font = '600 ' + fs + 'px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var label = String(caption).toUpperCase().slice(0, 22);
      var tw = ctx.measureText(label).width + fs;
      ctx.fillStyle = 'rgba(10,10,10,.72)';
      ctx.fillRect((w - tw) / 2, h - pad - fs * 1.5, tw, fs * 1.6);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, w / 2, h - pad - fs * .7);
      ctx.restore();
    }
    drawOverlay(ctx, w, h, overlay);
    applyWear(ctx, w, h, wear);
    ctx.restore();
    return canvas;
  }

  var PART_GROUPS = [
    { type: 'Ink', items: presets.map(function (p) { return { id: p.id, name: p.name, minRank: p.minRank, weight: p.weight || 1 }; }) },
    { type: 'Shape', items: SHAPES },
    { type: 'Type', items: TYPES },
    { type: 'Perforation', items: PERFORATIONS },
    { type: 'Stamp Ink', items: INKS },
    { type: 'Background', items: BACKGROUNDS },
    { type: 'Texture', items: TEXTURES },
    { type: 'Print', items: PRINTS },
    { type: 'Border', items: BORDERS },
    { type: 'Paper', items: PAPERS },
    { type: 'Treatment', items: TREATMENTS },
    { type: 'Overlay', items: OVERLAYS },
    { type: 'Size', items: SIZES },
    { type: 'Text', items: TEXTS }
  ];
  var PARTS = [];
  PART_GROUPS.forEach(function (group) {
    group.items.forEach(function (item) {
      PARTS.push({ id: group.type.toLowerCase() + ':' + item.id, type: group.type, name: item.name, minRank: item.minRank || 0, weight: item.weight || 0 });
    });
  });

  PM.stamp = {
    presets: presets, PARTS: PARTS,
    borders: BORDERS, treatments: TREATMENTS, papers: PAPERS,
    overlays: OVERLAYS, sizes: SIZES, texts: TEXTS,
    shapes: SHAPES, types: TYPES, perforations: PERFORATIONS, inks: INKS, backgrounds: BACKGROUNDS,
    textures: TEXTURES, prints: PRINTS,
    presetById: presetById, isUnlocked: isUnlocked, unlockedPresets: unlockedPresets,
    settingsFor: settingsFor, rarityFor: rarityFor, buildCode: buildCode, presetThumb: presetThumb,
    applyPreset: applyPreset, render: render
  };
})();
