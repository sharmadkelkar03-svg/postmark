(function () {
  var PM = window.PM = window.PM || {};
  var name = 'POSTMARK';
  function icon(d, cls) {
    return '<svg class="' + (cls || 'pixel-icon') + '" viewBox="0 0 20 20" aria-hidden="true" shape-rendering="crispEdges">' + d + '</svg>';
  }
  var p = function (d) { return '<path d="' + d + '" fill="currentColor"/>'; };
  var icons = {
    home: icon(p('M2 9h2V7h2V5h3v2h2V5h3v2h2v2h2v9h-6v-5H8v5H2zM9 11h2v2H9z')),
    studio: icon(p('M4 2h12v2h1v9h-1v3h-3v2H7v-2H4v-3H3V4h1zM7 6h6v6H7z')),
    album: icon(p('M2 3h16v14H2zM4 5v3h5V5zM11 5v3h5V5zM4 10v3h5v-3zM11 10v3h5v-3z')),
    journal: icon(p('M3 3h13v14H5v-2H3zM5 5v10h1V5zM8 6h6v1H8zM8 9h6v1H8zM8 12h4v1H8zM16 5h2v12h-2z')),
    passport: icon(p('M4 2h11v2h2v14H4zM6 5h5v2H6zM6 9h9v1H6zM6 12h9v1H6zM13 4h1v2h-1z')),
    settings: icon(p('M8 1h4v2h2v2h2v4h-2v2h-2v2h-4v-2H6v-2H4V7h2V5h2zM8 7h4v4H8z')),
    snap: icon(p('M2 5h4l2-2h4l2 2h4v11H2zM10 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8z')),
    camera: icon(p('M2 5h4l2-2h4l2 2h4v11H2zM4 7v7h12V7h-2l-1-1h-6L6 7zM10 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM10 9h1v1h1v1h-1v1h-1v-1H9v-1h1z')),
    collect: icon(p('M3 3h14v3H3zM2 7h16v10H2zM8 10h4v4H8z')),
    badge: icon(p('M7 1h6v3h2l1 3-3 2-1 6-3 2-3-2-1-6-3-2 1-3h2z')),
    rank: icon(p('M2 14h4V9h3v5h2V5h3v9h4v3H2z')),
    note: icon(p('M3 2h14v16l-4-3-3 3-3-3-4 3zM6 5h8v1H6zM6 8h8v1H6z')),
    eye: icon(p('M1 10s3-5 9-5 9 5 9 5-3 5-9 5S1 10 1 10zM8 8h4v4H8z')),
    editor: icon(p('M2 15h3v2H2zM7 10h3v7H7zM12 4h3v13h-3zM17 12h1v5h-1z') + p('M2 17l1-3 9-9 3 3-9 9zM13 3l4 4-2 2-4-4z')),
    depot: icon(p('M2 6h11v8H2zM13 9h3l2 3v2h-5zM4 15h2v2H4zM12 15h2v2h-2z'))
  };
  var nav = [
    { id: 'home', label: 'Home', hash: '#/', icon: icons.home },
    { id: 'studio', label: 'Studio', hash: '#/studio', icon: icons.studio },
    { id: 'editor', label: 'Editor', hash: '#/editor', icon: icons.editor },
    { id: 'camera', label: 'Camera', hash: '#/camera', icon: icons.camera },
    { id: 'album', label: 'Album', hash: '#/album', icon: icons.album },
    { id: 'journal', label: 'Journal', hash: '#/journal', icon: icons.journal },
    { id: 'passport', label: 'Passport', hash: '#/passport', icon: icons.passport }
  ];
  var ranks = [
    { id: 'mail-clerk', name: 'Mail Clerk', min: 0, unlock: 'Basic tools, Kraft / Terminal Green / Cute Pastel journal covers.' },
    { id: 'courier', name: 'Courier', min: 100, unlock: 'Extra border cuts and the Leather journal cover.' },
    { id: 'sorter', name: 'Sorter', min: 300, unlock: 'Rare paper stocks, foil inks and the Linen journal cover.' },
    { id: 'cartographer', name: 'Cartographer', min: 700, unlock: 'Map overlays, location notes and the Blueprint journal cover.' },
    { id: 'postmaster', name: 'Postmaster', min: 1400, unlock: 'The master press seal and archive shelf.' }
  ];
  var journalCovers = [
    { id: 'kraft', name: 'Kraft', minRank: 0 },
    { id: 'terminal', name: 'Terminal Green', minRank: 0 },
    { id: 'pastel', name: 'Cute Pastel', minRank: 0 },
    { id: 'leather', name: 'Leather', minRank: 100 },
    { id: 'linen', name: 'Linen', minRank: 300 },
    { id: 'blueprint', name: 'Blueprint', minRank: 700 }
  ];
  // Stage 6A: the room shelf uses its own book types. Existing books are mapped
  // to the closest type so old data keeps working after the upgrade.
  var roomBookTypes = [
    { id: 'leather-bound', name: 'LEATHER-BOUND', texture: 'leather', pages: 120, minRank: 100, lockName: 'COURIER' },
    { id: 'pocket-notebook', name: 'POCKET NOTEBOOK', texture: 'kraft', pages: 48, minRank: 0 },
    { id: 'classic-hardcover', name: 'CLASSIC HARDCOVER A5', texture: 'linen', pages: 96, minRank: 0 },
    { id: 'spiral-sketchbook', name: 'SPIRAL SKETCHBOOK', texture: 'blueprint', pages: 64, minRank: 0 },
    { id: 'pastel-diary', name: 'PASTEL DIARY', texture: 'pastel', pages: 80, minRank: 300, lockName: 'SORTER' },
    { id: 'terminal-log', name: 'TERMINAL LOG', texture: 'terminal', pages: 72, minRank: 700, lockName: 'CARTOGRAPHER' }
  ];
  // Stage 6B: mood icons double as the small tags on journal pages and exports.
  // Paper / ink pairs are hand-tuned to stay above 4.5:1 contrast on every theme.
  var roomMoods = [
    { id: 'sunny', name: 'SUNNY COUNTRYSIDE', minRank: 0, particle: 'dust', outside: 'country', icon: '☀', paper: '#FFF8E1', ink: '#2A2412' },
    { id: 'dusk', name: 'GOLDEN DUSK', minRank: 0, particle: 'dust', outside: 'country', icon: '◐', paper: '#FFF1DC', ink: '#332313' },
    { id: 'rain', name: 'RAINY EVENING', minRank: 0, particle: 'rain', outside: 'country', icon: '☂', paper: '#E8F0F3', ink: '#14242B' },
    { id: 'hail', name: 'HAILSTORM', minRank: 300, particle: 'hail', outside: 'storm', icon: '❄', paper: '#E6EEF2', ink: '#13212A' },
    { id: 'city', name: 'CITY NIGHT SKYLINE', minRank: 0, particle: 'stars', outside: 'city', icon: '☾', paper: '#E9EBF4', ink: '#171B2E' },
    { id: 'candle', name: 'CANDLELIGHT', minRank: 0, particle: 'dust', outside: 'dark', icon: '✦', paper: '#F7EBD5', ink: '#2E2013' },
    { id: 'beach', name: 'BEACH MORNING', minRank: 700, particle: 'spray', outside: 'beach', icon: '≈', paper: '#FFF9E4', ink: '#1C2A20' }
  ];
  var weatherIcons = {
    CLEAR: '☀', SUN: '☀', RAIN: '☂', FOG: '≋', WIND: '≈',
    SNOW: '❄', OVERCAST: '☁', STORM: '⚡'
  };
  // Rank-ups refresh the room's rug weave and lamp shade. Cosmetic only.
  var rankCosmetics = [
    { id: 'mail-clerk', rug: '#9E5B45', lamp: '#C6FF3D', glow: '#FFD98A' },
    { id: 'courier', rug: '#3E6485', lamp: '#8ED8FF', glow: '#D7ECFF' },
    { id: 'sorter', rug: '#4E7548', lamp: '#D8E58C', glow: '#FFF0B8' },
    { id: 'cartographer', rug: '#6C5490', lamp: '#D7B6FF', glow: '#F2E2FF' },
    { id: 'postmaster', rug: '#A87925', lamp: '#FFD36B', glow: '#FFF3C8' }
  ];
  var borders = [
    { id: 'classic', name: 'Classic' },
    { id: 'perforate', name: 'Perforate' },
    { id: 'meter', name: 'Postage meter' },
    { id: 'ticket', name: 'Ticket stub' },
    { id: 'film', name: 'Film strip' },
    { id: 'stitch', name: 'Stitched thread' },
    { id: 'washi', name: 'Washi tape' },
    { id: 'zigzag', name: 'Zigzag' },
    { id: 'double', name: 'Double cut' },
    { id: 'guilloche', name: 'Guilloche' },
    { id: 'neon', name: 'Neon rule' }
  ];
  var parts = [
    { id: 'ink', name: 'Ink' }, { id: 'frame', name: 'Frame' }, { id: 'caption', name: 'Caption' },
    { id: 'postmark', name: 'Postmark' }, { id: 'foil', name: 'Foil' }, { id: 'grain', name: 'Grain' }
  ];
  var badges = [
    { id: 'first_dispatch', name: 'First Dispatch', hint: 'Seal your first stamp.', icon: icons.studio },
    { id: 'perf_master', name: 'Perf Master', hint: 'Use every border type.', icon: icons.collect },
    { id: 'night_owl', name: 'Night Owl', hint: 'Seal a stamp after 22:00.', icon: icons.eye },
    { id: 'early_bird', name: 'Early Bird', hint: 'Seal a stamp before 07:00.', icon: icons.rank },
    { id: 'streak3', name: '3-Day Streak', hint: 'Seal on three days in a row.', icon: icons.collect },
    { id: 'streak7', name: '7-Day Streak', hint: 'Seal on seven days in a row.', icon: icons.collect },
    { id: 'collector10', name: 'Collector 10', hint: 'Hold ten stamps in your album.', icon: icons.album },
    { id: 'collector25', name: 'Collector 25', hint: 'Hold twenty-five stamps in your album.', icon: icons.album },
    { id: 'set_complete', name: 'Set Complete', hint: 'Finish a full stamp set.', icon: icons.collect },
    { id: 'rare_find', name: 'Rare Find', hint: 'Seal a rare or better stamp.', icon: icons.badge },
    { id: 'mythic_find', name: 'Mythic Find', hint: 'Seal a mythic stamp.', icon: icons.badge },
    { id: 'postmaster', name: 'Postmaster', hint: 'Reach the highest rank.', icon: icons.rank },
    { id: 'loupe_inspector', name: 'Loupe Inspector', hint: 'Inspect a stamp up close.', icon: icons.eye },
    { id: 'pen_pal', name: 'Pen Pal', hint: 'Write notes on five stamps.', icon: icons.note },
    { id: 'shutterbug', name: 'Shutterbug', hint: 'Take your first camera capture.', icon: icons.camera },
    { id: 'sticker_fan', name: 'Sticker Fan', hint: 'Place your first sticker on a postcard.', icon: icons.collect },
    { id: 'diarist', name: 'Diarist', hint: 'Seal your first journal entry.', icon: icons.journal },
    { id: 'chronicler', name: 'Chronicler', hint: 'Seal ten journal entries.', icon: icons.journal },
    { id: 'decorator', name: 'Decorator', hint: 'Place twenty decorations across your pages.', icon: icons.collect },
    { id: 'collage_artist', name: 'Collage Artist', hint: 'Put eight or more items on one page.', icon: icons.editor },
    { id: 'bookbinder', name: 'Bookbinder', hint: 'Bind a booklet — or fill five journal pages.', icon: icons.journal },
    { id: 'bridge_cross', name: 'Bridge Crosser', hint: 'Drive across the depot bridge.', icon: icons.depot },
    { id: 'dockworker', name: 'Dockworker', hint: 'Export your first parcel from the dock.', icon: icons.depot },
    { id: 'postmaster_general', name: 'Postmaster General', hint: 'Export five parcels.', icon: icons.badge },
    { id: 'good_neighbour', name: 'Good Neighbour', hint: 'Unload your first received parcel.', icon: icons.collect },
    { id: 'weather_writer', name: 'Weather Writer', hint: 'Write an entry in five different room moods.', icon: icons.journal },
    { id: 'storm_chaser', name: 'Storm Chaser', hint: 'Write an entry during the hailstorm.', icon: icons.editor },
    { id: 'night_owl_writer', name: 'Night Owl Writer', hint: 'Write by city night or candlelight.', icon: icons.eye },
    { id: 'cozy_corner', name: 'Cozy Corner', hint: 'Write a candlelit entry.', icon: icons.note }
  ];
  var quests = [
    { id: 'firstSeal', label: 'Seal your first stamp', check: function (s) { return s.counters.sealed >= 1; } },
    { id: 'borders3', label: 'Try 3 different borders', check: function (s) { return s.tried.borders.length >= 3; } },
    { id: 'note1', label: 'Write a note on a stamp', check: function (s) { return s.counters.notes >= 1; } }
  ];
  var prompts = [
    'Stamp something blue you pass today', 'Find a shape hiding in a fence', 'Seal the nearest door number',
    'Stamp a shadow before it moves', 'Collect something round', 'Stamp a warm colour on cold concrete',
    'Find a pattern in a pavement crack', 'Stamp the first letter you see twice', 'Make a stamp from a window reflection',
    'Stamp something smaller than your thumb', 'Find two matching colours outdoors', 'Stamp a texture, not a thing',
    'Seal a sign you usually ignore', 'Stamp a straight line that isn’t', 'Collect a corner of your route',
    'Stamp the colour of your morning', 'Find a tiny machine and stamp it', 'Stamp something that hums',
    'Make a stamp from a leaf or a leaf-like shape', 'Stamp the furthest thing you can see', 'Find a number in nature',
    'Stamp an old thing next to a new thing', 'Stamp the loudest colour nearby', 'Collect a silhouette',
    'Stamp something with a story attached', 'Find a repeating mark and keep it', 'Stamp a quiet surface',
    'Make a stamp from a reflection in metal', 'Stamp your hands at work', 'Close your eyes, then stamp what you remember'
  ];
  var themes = [
    { id: 'midnight', label: 'Midnight', bg: '#0E0F12', surface: '#16181D', accent: '#FF5B1F' },
    { id: 'phosphor', label: 'Phosphor', bg: '#070D08', surface: '#0D1710', accent: '#6BFF8A' },
    { id: 'paper', label: 'Paper', bg: '#F2EFE6', surface: '#FBF9F3', accent: '#C23A08' },
    { id: 'vintage', label: 'Vintage', bg: '#0B0B0B', surface: '#151515', accent: '#F4F1EA' },
    { id: 'cute', label: 'Cute', bg: '#FFF3EE', surface: '#FFFFFF', accent: '#FF8FB8' }
  ];
  var cursorStyles = [
    { id: 'stamp', label: 'Stamp' }, { id: 'ink', label: 'Ink dot' },
    { id: 'crosshair', label: 'Crosshair' }, { id: 'native', label: 'Native' }
  ];
  var densities = [{ id: 'chunky', label: 'Chunky' }, { id: 'fine', label: 'Fine' }];
  var depotQualities = [{ id: 'low', label: 'Low' }, { id: 'high', label: 'High' }];
  var roomQualities = [{ id: 'low', label: 'Low' }, { id: 'balanced', label: 'Balanced' }, { id: 'high', label: 'High' }];
  var pixelModes = [{ id: 'chunky', label: 'Chunky' }, { id: 'medium', label: 'Medium' }, { id: 'fine', label: 'Fine' }];
  var depotDensities = [{ id: 'open', label: 'Open' }, { id: 'balanced', label: 'Balanced' }];
  PM.config = {
    name: name,
    version: '1.0.0',
    storageKey: 'pm_state_v1',
    nav: nav,
    icons: icons,
    ranks: ranks,
    journalCovers: journalCovers,
    roomBookTypes: roomBookTypes,
    roomMoods: roomMoods,
    weatherIcons: weatherIcons,
    rankCosmetics: rankCosmetics,
    // Reserved for user-supplied poster paths shown as extra room posters.
    // No assets ship with the app; add paths at runtime if desired.
    roomArt: [],
    stickerFiles: [],
    borders: borders,
    parts: parts,
    badges: badges,
    quests: quests,
    prompts: prompts,
    themes: themes,
    cursorStyles: cursorStyles,
    densities: densities,
    depotQualities: depotQualities,
    roomQualities: roomQualities,
    pixelModes: pixelModes,
    depotDensities: depotDensities,
    rarityBonus: { common: 0, uncommon: 5, rare: 15, epic: 30, mythic: 60 }
  };
})();
