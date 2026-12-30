/* Somme Toute — moteur de jeu (règles, plateaux, score, IA)
   Utilisable dans le navigateur (window.CC) et dans Node (module.exports). */
(function (root) {
  'use strict';

  // ---------- Plateaux ----------
  const BOARDS = {
    classique: { name: 'Classique', size: 15, shape: 'square', tiles: 80, desc: '15×15, l’équilibre idéal sur mobile' },
    original:  { name: 'Original', size: 17, shape: 'square', tiles: 90, desc: '17×17 et 90 jetons comme la boîte Laffont' },
    express:   { name: 'Express', size: 11, shape: 'square', tiles: 50, desc: '11×11, une partie en 10 minutes' },
    coeur:     { name: 'Cœur', size: 17, shape: 'heart', tiles: 75, desc: 'Deux lobes et une pointe, départ au cœur' },
    // plateaux de saison, proposés seulement pendant l'événement
    sapin:     { name: 'Sapin', size: 17, shape: 'tree', tiles: 65, desc: 'Trois étages de branches et un tronc', hidden: true, season: 'noel' },
    citrouille:{ name: 'Citrouille', size: 17, shape: 'pumpkin', tiles: 70, desc: 'Des yeux et un grand sourire à contourner', hidden: true, season: 'halloween' },
    // ancien plateau, gardé pour les parties en cours (plus proposé)
    diamant:   { name: 'Diamant', size: 15, shape: 'diamond', tiles: 70, desc: 'Coins coupés, lignes plus courtes', hidden: true },
    croix:     { name: 'Croix', size: 15, shape: 'cross', tiles: 70, desc: 'Quatre bras, un centre très disputé' },
    archipel:  { name: 'Archipel', size: 15, shape: 'islands', tiles: 75, desc: 'Des récifs bloquent certaines cases' },
    golf:      { name: 'Golf', size: 15, shape: 'golf', tiles: 70, desc: 'Trois obstacles aux formes libres à contourner' },
    spirale:   { name: 'Spirale', size: 15, shape: 'spiral', tiles: 65, desc: 'Un mur s’enroule jusqu’au centre' },
    sablier:   { name: 'Sablier', size: 15, shape: 'hourglass', tiles: 65, desc: 'Étroit au centre, large aux deux bouts' }
  };

  // Spirale : un mur continu qui s'enroule du bord jusqu'au centre
  const SPIRAL_15 = (() => {
    const P = [[13, 1], [1, 1], [1, 13], [12, 13], [12, 4], [4, 4], [4, 10], [9, 10], [9, 7]], W = new Set();
    for (let k = 0; k < P.length - 1; k++) {
      const [r0, c0] = P[k], [r1, c1] = P[k + 1];
      for (let r = Math.min(r0, r1); r <= Math.max(r0, r1); r++) for (let c = Math.min(c0, c1); c <= Math.max(c0, c1); c++) W.add(r * 15 + c);
    }
    // quelques passages dans le mur, pour que la partie ne s'enferme pas
    for (const [r, c] of [[7, 1], [1, 7], [7, 13], [12, 8], [8, 4], [4, 7], [6, 10], [3, 1], [11, 13], [1, 11], [12, 5]]) W.delete(r * 15 + c);
    return W;
  })();

  // Golf : trois obstacles aux formes libres (haricot, croissant, goutte) — # = bloqué
  const GOLF_15 = [
    '...............',
    '..###..........',
    '.#####.........',
    '.######........',
    '..#####........',
    '....###........',
    '...........##..',
    '............##.',
    '............###',
    '............###',
    '...........###.',
    '..##......##...',
    '.######........',
    '..#######......',
    '.....####......'
  ];

  // Plateaux de saison : # = case jouable
  const SAPIN_17 = [
    '........#........',
    '.......###.......',
    '......#####......',
    '.....#######.....',
    '....#########....',
    '...###########...',
    '......#####......',
    '.....#######.....',
    '....#########....',
    '...###########...',
    '..#############..',
    '.....#######.....',
    '....#########....',
    '...###########...',
    '.###############.',
    '.......###.......',
    '.......###.......'
  ];
  const CITROUILLE_17 = [
    '........##.......',
    '.......###.......',
    '......#####......',
    '...###########...',
    '..#############..',
    '.###.#######.###.',
    '.##...#####...##.',
    '#################',
    '#################',
    '#################',
    '#################',
    '###.#########.###',
    '.##..#.#.#.#..##.',
    '.###.........###.',
    '..#############..',
    '...###########...',
    '......#####......'
  ];

  // Silhouette du plateau Cœur (17×17) : # = case jouable
  const HEART_17 = [
    '...####...####...',
    '..######.######..',
    '.###############.',
    '#################',
    '#################',
    '#################',
    '#################',
    '#################',
    '.###############.',
    '.###############.',
    '..#############..',
    '...###########...',
    '....#########....',
    '.....#######.....',
    '......#####......',
    '.......###.......',
    '........#........'
  ];

  // Cases bonus (octant d'un plateau 15×15, centre = 7) — mises à l'échelle pour les autres tailles
  const PREMIUM_15 = {
    R3: [[7, 7], [7, 0]],
    R2: [[6, 6], [3, 3], [5, 1]],
    P10: [[5, 5], [6, 2], [4, 0], [2, 1]]
  };

  const MODES = {
    classique: { name: 'Classique', desc: 'Les 3 cartes cibles tirées au début restent valables toute la partie (règle de 1975).' },
    tournantes: { name: 'Tournantes', desc: 'Chaque cible atteinte est aussitôt remplacée par une nouvelle carte de la même dizaine.' },
    duel: { name: 'Course', desc: 'Le premier qui atteint le score fixé gagne la partie.' }
  };

  // Chaque carte cible a sa dizaine (une carte par tranche, comme en 1975).
  // La pioche est adaptée aux cibles : la difficulté vient du nombre de combinaisons possibles.
  //  - Facile : petites cibles et petits jetons (1–12) → beaucoup de combinaisons, calculs simples
  //  - Normal : cibles et jetons de la boîte de 1975 (1–20)
  //  - Expert : petites cibles mais grands jetons (1–20, plutôt hauts) → peu de combinaisons
  const RANGES = {
    facile: { name: 'Facile', bands: [[10, 19], [20, 29], [30, 39]], tiles: '1–12', weights: (v) => v <= 6 ? 7 : v <= 12 ? 5 : 0 },
    normal: { name: 'Normal', bands: [[20, 29], [30, 39], [40, 50]], tiles: '1–20', weights: (v) => v <= 10 ? 5 : 4 },
    expert: { name: 'Expert', bands: [[10, 19], [20, 29], [30, 39]], tiles: '1–20', weights: (v) => v <= 5 ? 3 : 5 }
  };

  const DEFAULT_SETTINGS = {
    board: 'classique', mode: 'classique', range: 'normal', rack: 6,
    secret: false, secretSpin: false, timer: 0, exchangeMax: 3, hints: true, goal: 500, neutral: false, hardcore: false, jokers: false, jokerAuto: false
  };

  const BINGO_BONUS = 10;
  const SECRET_BONUS = 15;
  const JOKERS = 2, JOKER_MIN = 1, JOKER_MAX = 20;
  const PLAYER_COLORS = ['#ff4d00', '#12a150', '#2f6fd6', '#c79a00', '#7b4dd6', '#e0457b', '#0f9bab', '#4a4a4a'];
  const SYMBOLS = ['rond', 'triangle', 'carre', 'losange', 'etoile', 'croix', 'hexagone', 'coeur'];

  // ---------- Hasard : normal, ou rejouable à l'identique (défi du jour) ----------
  let RND = Math.random;
  function seedRnd(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function withSeed(str, fn) { const old = RND; RND = seedRnd(str); try { return fn(); } finally { RND = old; } }

  // ---------- Utilitaires ----------
  function shuffle(a, rnd) {
    rnd = rnd || RND;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(n) {
    const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < (n || 6); i++) s += c[Math.floor(RND() * c.length)];
    return s;
  }

  // ---------- Construction du plateau ----------
  function buildCells(boardKey) {
    const def = BOARDS[boardKey] || BOARDS.classique;
    const n = def.size, c = (n - 1) / 2;
    const cells = new Array(n * n).fill('');
    const scale = c / 7;
    const map = {};
    for (const type of Object.keys(PREMIUM_15)) {
      for (const [a, b] of PREMIUM_15[type]) {
        const A = Math.round(a * scale), B = Math.round(b * scale);
        map[A + ',' + B] = type;
      }
    }
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        const dx = Math.abs(col - c), dy = Math.abs(r - c);
        let a = Math.max(dx, dy), b = Math.min(dx, dy);
        let blocked = false;
        if (def.shape === 'diamond') blocked = dx + dy > c + Math.floor(c / 2) + 1;
        if (def.shape === 'heart') blocked = HEART_17[r][col] !== '#';
        if (def.shape === 'tree') blocked = SAPIN_17[r][col] !== '#';
        if (def.shape === 'pumpkin') blocked = CITROUILLE_17[r][col] !== '#';
        if (def.shape === 'golf') blocked = GOLF_15[r][col] === '#';
        if (def.shape === 'spiral') blocked = SPIRAL_15.has(r * n + col);
        if (def.shape === 'hourglass') blocked = dx > dy + 2;
        if (def.shape === 'cross') blocked = dx > Math.floor(c / 2) && dy > Math.floor(c / 2);
        if (def.shape === 'islands') {
          // récifs symétriques
          blocked = (a === 4 && b === 2) || (a === 6 && b === 4) || (a === 2 && b === 2 && false);
        }
        const i = r * n + col;
        if (blocked) { cells[i] = 'X'; continue; }
        if (dx === 0 && dy === 0) { cells[i] = 'S'; continue; }
        cells[i] = map[a + ',' + b] || '';
      }
    }
    // Cœur : bonus dessinés à la main, symétriques gauche/droite
    if (def.shape === 'heart') {
      const P = { R3: [[0, 4], [5, 0], [16, 8]], R2: [[2, 6], [5, 5], [9, 2], [11, 5], [14, 7]], P10: [[1, 3], [3, 8], [6, 2], [8, 5], [10, 8], [13, 6]] };
      for (let i = 0; i < cells.length; i++) if (cells[i] !== 'X' && cells[i] !== 'S') cells[i] = '';
      for (const t in P) for (const [r, col] of P[t]) { cells[r * n + col] = t; cells[r * n + (n - 1 - col)] = t; }
    }
    // Sapin : une étoile ×3 au sommet et des boules sur les branches ; Citrouille : bonus autour du visage
    if (def.shape === 'tree' || def.shape === 'pumpkin') {
      const P = def.shape === 'tree'
        ? { R3: [[0, 8], [5, 3], [10, 2], [14, 1]], R2: [[4, 6], [9, 4], [11, 6], [13, 4], [7, 7]], P10: [[2, 7], [3, 5], [5, 6], [8, 5], [10, 6], [12, 5], [12, 8], [14, 5], [16, 8]] }
        : { R3: [[8, 0], [3, 5], [15, 6]], R2: [[4, 7], [8, 3], [10, 6], [14, 5], [10, 2]], P10: [[2, 8], [5, 2], [7, 7], [9, 5], [11, 8], [11, 1], [15, 8], [1, 8]] };
      for (let i = 0; i < cells.length; i++) if (cells[i] !== 'X' && cells[i] !== 'S') cells[i] = '';
      for (const t in P) for (const [r, col] of P[t]) for (const k of [r * n + col, r * n + (n - 1 - col)]) if (cells[k] === '') cells[k] = t;
    }
    // Golf : un « drapeau » ×3 au bord de chaque trou, +10 sur les allées
    if (def.shape === 'golf') {
      for (let i = 0; i < cells.length; i++) if (cells[i] !== 'X' && cells[i] !== 'S') cells[i] = '';
      const P = { R3: [[3, 7], [8, 11], [12, 7]], R2: [[0, 0], [0, 14], [14, 0], [14, 14], [5, 9], [9, 4]], P10: [[2, 10], [6, 2], [7, 10], [11, 13], [4, 12], [14, 11], [10, 7]] };
      for (const t in P) for (const [r, col] of P[t]) if (cells[r * n + col] !== 'X' && cells[r * n + col] !== 'S') cells[r * n + col] = t;
    }
    // Spirale et Sablier : on retire les bonus tombés dans les murs (déjà faits), rien à ajouter
    // Pour la croix : bonus ×3 au bout des bras
    if (def.shape === 'cross') {
      const t = Math.floor(c / 2);
      for (const [r, col] of [[0, c - t], [0, c + t], [n - 1, c - t], [n - 1, c + t], [c - t, 0], [c + t, 0], [c - t, n - 1], [c + t, n - 1]]) {
        cells[r * n + col] = 'R3';
      }
    }
    return { size: n, cells, center: Math.floor(c) * n + Math.floor(c) };
  }

  function buildBag(count, rangeKey) {
    // Normal = distribution 1975 adaptée : 1–10 en 5 exemplaires, 11–20 en 4 (= 90 jetons)
    const w = (RANGES[rangeKey] || RANGES.normal).weights;
    const total = Array.from({ length: 20 }, (_, i) => w(i + 1)).reduce((a, b) => a + b, 0);
    const bag = [];
    let id = 1;
    for (let v = 1; v <= 20; v++) {
      if (!w(v)) continue;
      const k = Math.max(1, Math.round((w(v) * count) / total));
      for (let i = 0; i < k; i++) bag.push({ id: id++, v });
    }
    return shuffle(bag);
  }

  function buildDecks(rangeKey) {
    const r = RANGES[rangeKey] || RANGES.normal;
    return r.bands.map(([a, b]) => { const d = []; for (let v = a; v <= b; v++) d.push(v); return shuffle(d); });
  }
  // tire une carte d'une dizaine en évitant certaines valeurs
  function drawFrom(deck, avoid) {
    for (let g = 0; g < deck.length; g++) {
      const t = deck.shift();
      if (!avoid.includes(t)) return t;
      deck.push(t);
    }
    return deck.shift();
  }

  // ---------- Création d'une partie ----------
  function newGame(settings, players) {
    const s = Object.assign({}, DEFAULT_SETTINGS, settings || {});
    const b = buildCells(s.board);
    const def = BOARDS[s.board] || BOARDS.classique;
    const st = {
      v: 1,
      settings: s,
      size: b.size,
      cells: b.cells,
      center: b.center,
      tiles: new Array(b.size * b.size).fill(null),
      bag: buildBag(def.tiles, s.range),
      decks: buildDecks(s.range),
      bands: (RANGES[s.range] || RANGES.normal).bands,
      targets: [],
      players: [],
      turn: 0,
      turnNo: 0,
      passes: 0,
      status: 'playing',
      lastMove: null,
      log: [],
      turnStarted: Date.now()
    };
    if (s.hardcore) { s.hints = false; s.jokerAuto = false; }
    // jetons joker ★ : ils prennent la valeur de 1 à 20 choisie au moment de la pose
    if (s.jokers) {
      let id = 1000;
      for (let k = 0; k < JOKERS; k++) st.bag.push({ id: id + k, v: 0, j: true });
      shuffle(st.bag);
    }
    // une cible par dizaine
    st.targets = st.decks.map(d => d.shift());
    const usedC = [], usedS = [];
    (players || []).forEach((p, i) => {
      let color = p.color && !usedC.includes(p.color) ? p.color : PLAYER_COLORS.find(c => !usedC.includes(c));
      let symbol = p.symbol && SYMBOLS.includes(p.symbol) ? p.symbol : SYMBOLS.find(x => !usedS.includes(x));
      usedC.push(color); usedS.push(symbol);
      const pl = {
        id: p.id || uid(8), name: p.name || ('Joueur ' + (i + 1)),
        bot: p.bot || null, who: p.who || null, color, symbol, score: 0, rack: []
      };
      if (s.secret) {
        // carte secrète : une dizaine au hasard, valeur différente des cibles publiques
        const k = Math.floor(RND() * st.decks.length);
        pl.secretK = k;
        pl.secret = drawFrom(st.decks[k], st.targets.concat(st.players.map(q => q.secret)));
        st.decks[k].push(pl.secret);
      }
      st.players.push(pl);
    });
    st.players.forEach(p => refill(st, p));
    st.turn = Math.floor(RND() * st.players.length);
    st.log.push({ t: 'start', msg: 'Partie lancée — cibles ' + st.targets.join(', ') });
    return st;
  }

  function refill(st, p) {
    while (p.rack.length < st.settings.rack && st.bag.length) p.rack.push(st.bag.shift());
  }

  // ---------- Lecture du plateau ----------
  const at = (st, r, c) => (r < 0 || c < 0 || r >= st.size || c >= st.size) ? undefined : r * st.size + c;
  function filled(st, r, c, extra) {
    const i = at(st, r, c);
    if (i === undefined) return null;
    if (extra && extra[i] !== undefined) return extra[i];
    return st.tiles[i] ? st.tiles[i].v : null;
  }
  function isBlocked(st, r, c) {
    const i = at(st, r, c);
    return i === undefined || st.cells[i] === 'X';
  }
  function boardEmpty(st) { return !st.tiles.some(Boolean); }

  function targetsFor(st, pIdx) {
    const t = st.targets.slice();
    const p = st.players[pIdx];
    if (st.settings.secret && p && p.secret) t.push(p.secret);
    return t;
  }

  // Run maximal passant par (r,c) dans la direction (dr,dc), avec placements supplémentaires
  function runAt(st, r, c, dr, dc, extra) {
    let r0 = r, c0 = c;
    while (filled(st, r0 - dr, c0 - dc, extra) !== null) { r0 -= dr; c0 -= dc; }
    const cells = [];
    let rr = r0, cc = c0, sum = 0;
    while (filled(st, rr, cc, extra) !== null) {
      const i = at(st, rr, cc);
      cells.push(i);
      sum += filled(st, rr, cc, extra);
      rr += dr; cc += dc;
    }
    return { cells, sum };
  }

  // ---------- Validation et score ----------
  // placements: [{i: index de case, v: valeur, id: id du jeton}]
  function evaluate(st, pIdx, placements) {
    const n = st.size;
    if (!placements.length) return { ok: false, error: 'Posez au moins un jeton.' };
    const extra = {};
    for (const p of placements) {
      if (p.i < 0 || p.i >= n * n) return { ok: false, error: 'Case hors du plateau.' };
      if (st.cells[p.i] === 'X') return { ok: false, error: 'Case bloquée.' };
      if (st.tiles[p.i]) return { ok: false, error: 'Case déjà occupée.' };
      if (extra[p.i] !== undefined) return { ok: false, error: 'Deux jetons sur la même case.' };
      extra[p.i] = p.v;
    }
    const rows = new Set(placements.map(p => Math.floor(p.i / n)));
    const cols = new Set(placements.map(p => p.i % n));
    if (rows.size > 1 && cols.size > 1) return { ok: false, error: 'Les jetons doivent être sur une même ligne ou colonne.' };
    const horizontal = rows.size === 1 && placements.length > 1;
    const vertical = cols.size === 1 && placements.length > 1;
    // contiguïté
    if (horizontal || vertical) {
      const idx = placements.map(p => horizontal ? p.i % n : Math.floor(p.i / n));
      const fixed = horizontal ? Math.floor(placements[0].i / n) : placements[0].i % n;
      const lo = Math.min(...idx), hi = Math.max(...idx);
      for (let k = lo; k <= hi; k++) {
        const r = horizontal ? fixed : k, c = horizontal ? k : fixed;
        if (filled(st, r, c, extra) === null) return { ok: false, error: 'Les jetons doivent former une ligne continue.' };
      }
    }
    const empty = boardEmpty(st);
    if (empty) {
      if (extra[st.center] === undefined) return { ok: false, error: 'Le premier coup doit couvrir la case centrale ★.' };
    } else {
      let touches = false;
      for (const p of placements) {
        const r = Math.floor(p.i / n), c = p.i % n;
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const j = at(st, r + dr, c + dc);
          if (j !== undefined && st.tiles[j]) touches = true;
        }
      }
      if (!touches) return { ok: false, error: 'Vos jetons doivent toucher des jetons déjà posés.' };
    }
    // runs formés
    const runs = [];
    const seen = new Set();
    for (const p of placements) {
      const r = Math.floor(p.i / n), c = p.i % n;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const run = runAt(st, r, c, dr, dc, extra);
        if (run.cells.length < 2) continue;
        const key = (dr ? 'V' : 'H') + run.cells[0];
        if (seen.has(key)) continue;
        seen.add(key);
        run.dir = dr ? 'V' : 'H';
        runs.push(run);
      }
    }
    if (!runs.length) return { ok: false, error: 'Formez une combinaison d’au moins 2 jetons.' };
    const tg = targetsFor(st, pIdx);
    const bad = runs.filter(r => !tg.includes(r.sum));
    const pl = st.players[pIdx];
    // scoring
    let score = 0;
    const newSet = new Set(placements.map(p => p.i));
    const detail = [];
    for (const run of runs) {
      run.ok = tg.includes(run.sum);
      let mult = 1;
      for (const i of run.cells) if (newSet.has(i)) {
        if (st.cells[i] === 'R2') mult *= 2;
        if (st.cells[i] === 'R3') mult *= 3;
      }
      run.mult = mult;
      run.points = (run.sum + run.cells.length) * mult;
      run.secret = !!(st.settings.secret && pl && pl.secret === run.sum);
      if (run.secret) run.points += SECRET_BONUS;
      score += run.points;
      detail.push(run);
    }
    let flat = 0;
    for (const p of placements) if (st.cells[p.i] === 'P10') flat += 10;
    score += flat;
    const bingo = placements.length >= st.settings.rack;
    if (bingo) score += BINGO_BONUS;
    if (bad.length) {
      const b = bad[0];
      return { ok: false, error: 'Somme ' + b.sum + ' : pas une cible', runs: detail, score: 0, partial: true };
    }
    return { ok: true, runs: detail, score, flat, bingo };
  }

  // ---------- Actions ----------
  // Chiffre secret tournant : passe à la dizaine suivante (nouvelle valeur)
  function rotateSecret(st, pl) {
    if (!st.settings.secret || !pl || pl.secret == null) return;
    const n = st.decks.length;
    const k = ((pl.secretK != null ? pl.secretK : st.decks.findIndex(d => d.includes(pl.secret))) + 1 + n) % n;
    const old = pl.secret;
    pl.secret = drawFrom(st.decks[k], st.targets.concat(st.players.map(q => q.secret)));
    st.decks[k].push(pl.secret);
    pl.secretK = k;
    pl.secretNew = st.turnNo;
    return old;
  }

  function nextTurn(st) {
    // défi du jour : nombre de coups limité, sans pénalité pour les jetons restants
    if (st.settings.maxTurns && st.turnNo + 1 >= st.settings.maxTurns) {
      st.turnNo++; st.status = 'over'; st.winners = [0]; st.endReason = 'turns';
      st.log.push({ t: 'end', msg: 'Défi terminé : ' + st.players[0].score + ' pts' });
      return;
    }
    st.turn = (st.turn + 1) % st.players.length;
    st.turnNo++;
    st.turnStarted = Date.now();
    // en Tournantes, le chiffre secret change à chaque tour du joueur
    if (st.settings.secretSpin && st.settings.mode === 'tournantes') rotateSecret(st, st.players[st.turn]);
  }

  function play(st0, pIdx, placements) {
    const st = clone(st0);
    if (st.status !== 'playing') return { ok: false, error: 'Partie terminée.' };
    if (st.turn !== pIdx) return { ok: false, error: 'Ce n’est pas votre tour.' };
    const p = st.players[pIdx];
    // les jetons doivent venir du chevalet
    const ids = placements.map(x => x.id);
    for (const x of placements) {
      const t = p.rack.find(r => r.id === x.id);
      if (!t) return { ok: false, error: 'Jeton absent de votre jeu.' };
      if (t.j) {
        const jv = Math.round(+x.v);
        if (!(jv >= JOKER_MIN && jv <= JOKER_MAX)) return { ok: false, error: 'Choisissez la valeur du joker (1 à 20).' };
        x.v = jv; x.j = true;
      } else x.v = t.v;
    }
    if (new Set(ids).size !== ids.length) return { ok: false, error: 'Jeton utilisé deux fois.' };
    const ev = evaluate(st, pIdx, placements);
    if (!ev.ok) return ev;
    for (const x of placements) st.tiles[x.i] = x.j ? { v: x.v, p: pIdx, t: st.turnNo, j: true } : { v: x.v, p: pIdx, t: st.turnNo };
    p.rack = p.rack.filter(r => !ids.includes(r.id));
    p.score += ev.score;
    st.passes = 0;
    // cibles tournantes
    const hit = [...new Set(ev.runs.map(r => r.sum))].filter(s => st.targets.includes(s));
    let replaced = [];
    if (st.settings.mode === 'tournantes') {
      for (const h of hit) {
        const k = st.targets.indexOf(h);
        const deck = st.decks[k];
        const nt = drawFrom(deck, st.targets.concat(st.players.map(pp => pp.secret)));
        deck.push(h);
        st.targets[k] = nt;
        replaced.push([h, nt]);
      }
    }
    // hors Tournantes : un chiffre secret réalisé passe à la dizaine suivante
    if (st.settings.secretSpin && st.settings.mode !== 'tournantes' && ev.runs.some(r => r.secret)) {
      rotateSecret(st, p);
      st.log.push({ t: 'info', msg: p.name + ' a trouvé son chiffre secret : il change de dizaine' });
    }
    refill(st, p);
    st.lastMove = { p: pIdx, kind: 'play', cells: placements.map(x => x.i), score: ev.score, bingo: ev.bingo, sums: ev.runs.map(r => r.sum), turnNo: st.turnNo };
    let msg = p.name + ' marque ' + ev.score + ' pts (' + ev.runs.map(r => r.sum + (r.mult > 1 ? '×' + r.mult : '') + (r.secret ? '★' : '')).join(' + ') + ')';
    if (ev.bingo) msg += ' — SUPER-BONUS !';
    st.log.push({ t: 'play', p: pIdx, msg, n: st.turnNo, pts: ev.score, sums: ev.runs.map(r => r.sum + (r.mult > 1 ? '×' + r.mult : '') + (r.secret ? '★' : '')), k: placements.length });
    if (replaced.length) st.log.push({ t: 'info', msg: 'Nouvelles cibles : ' + replaced.map(r => r[0] + '→' + r[1]).join(', ') });
    // fin de partie
    const tot = st.settings.team ? sides(st)[p.bot ? 1 : 0].reduce((a, i) => a + st.players[i].score, 0) : p.score;
    if (st.settings.mode === 'duel' && tot >= st.settings.goal) {
      finish(st, null, (st.settings.team ? (p.bot ? 'Les bots atteignent ' : 'Votre équipe atteint ') : p.name + ' atteint ') + st.settings.goal + ' points !');
    } else if (!p.rack.length && !st.bag.length) {
      finish(st, pIdx);
    } else {
      nextTurn(st);
    }
    return { ok: true, state: st, ev };
  }

  function exchange(st0, pIdx, ids) {
    const st = clone(st0);
    if (st.turn !== pIdx || st.status !== 'playing') return { ok: false, error: 'Ce n’est pas votre tour.' };
    const p = st.players[pIdx];
    if (!ids.length) return { ok: false, error: 'Choisissez des jetons à échanger.' };
    if (ids.length > st.settings.exchangeMax) return { ok: false, error: 'Maximum ' + st.settings.exchangeMax + ' jetons.' };
    if (st.bag.length < ids.length) return { ok: false, error: 'Pas assez de jetons dans la pioche.' };
    const out = p.rack.filter(r => ids.includes(r.id));
    p.rack = p.rack.filter(r => !ids.includes(r.id));
    refill(st, p);
    st.bag.push(...out);
    // défi : le même échange au même coup donne la même pioche à tout le monde
    if (st.settings.seed) withSeed(st.settings.seed + ':' + st.turnNo, () => shuffle(st.bag)); else shuffle(st.bag);
    st.passes++;
    st.lastMove = { p: pIdx, kind: 'exchange', n: out.length, turnNo: st.turnNo };
    st.log.push({ t: 'exchange', p: pIdx, n: st.turnNo, k: out.length, msg: p.name + ' échange ' + out.length + ' jeton' + (out.length > 1 ? 's' : '') });
    afterPass(st);
    return { ok: true, state: st };
  }

  function pass(st0, pIdx, reason) {
    const st = clone(st0);
    if (st.turn !== pIdx || st.status !== 'playing') return { ok: false, error: 'Ce n’est pas votre tour.' };
    st.passes++;
    st.lastMove = { p: pIdx, kind: 'pass', turnNo: st.turnNo };
    st.log.push({ t: 'pass', p: pIdx, n: st.turnNo, why: reason || '', msg: st.players[pIdx].name + (reason === 'timeout' ? ' : temps écoulé' : ' passe son tour') });
    afterPass(st);
    return { ok: true, state: st };
  }

  function afterPass(st) {
    if (!st.settings.maxTurns && st.passes >= st.players.length * 2) { st.endReason = 'passes'; finish(st, null, 'Plus personne ne peut jouer.'); }
    else nextTurn(st);
  }

  function finish(st, outIdx, reason) {
    let pool = 0;
    st.players.forEach((p, i) => {
      const left = p.rack.reduce((a, t) => a + t.v, 0);
      p.leftover = left;
      if (i !== outIdx) { p.score -= left; pool += left; }
    });
    if (outIdx !== null && outIdx !== undefined) st.players[outIdx].score += pool;
    st.status = 'over';
    const T = sides(st), sum = T.map(g => g.reduce((a, i) => a + st.players[i].score, 0)), best = Math.max(...sum);
    st.winners = T.filter((g, k) => sum[k] === best).flat();
    st.log.push({ t: 'end', msg: (reason ? reason + ' ' : '') + 'Fin de partie : ' + st.winners.map(i => st.players[i].name).join(' & ') + ' gagne' + (st.winners.length > 1 ? 'nt' : '') + ' !' });
  }
  // les camps : en équipe, les humains d'un côté et les bots de l'autre ; sinon, chacun pour soi
  function sides(st) { const L = st.players.map((p, i) => i); return st.settings && st.settings.team ? [L.filter(i => !st.players[i].bot), L.filter(i => st.players[i].bot)] : L.map(i => [i]); }

  function resign(st0, pIdx) {
    const st = clone(st0);
    st.players[pIdx].resigned = true;
    st.log.push({ t: 'info', msg: st.players[pIdx].name + ' abandonne.' });
    st.players[pIdx].score = -9999;
    finish(st, null, '');
    return { ok: true, state: st };
  }

  // ---------- Récit d'une partie finie ----------
  // S : scores après chaque coup ; ev : les coups ; k : celui où le vainqueur prend la tête pour de bon
  function story(st) {
    const n = st.players.length, T = sides(st), at = (p) => T.findIndex(g => g.includes(p)), cum = T.map(() => 0), S = [cum.slice()], ev = [];
    for (const e of st.log) if (e.p !== undefined && (e.t === 'play' || e.t === 'pass' || e.t === 'exchange')) { cum[at(e.p)] += e.pts || 0; S.push(cum.slice()); ev.push({ p: e.p, pts: e.pts || 0, t: e.t, tour: Math.floor((e.n || 0) / n) + 1 }); }
    const quit = st.players.some(p => p.resigned), fin = T.map(g => g.reduce((a, i) => a + st.players[i].score, 0));
    if (st.status === 'over' && !quit && fin.some((v, i) => v !== cum[i])) { S.push(fin); ev.push({ end: true }); }
    const lead = S.map(r => { const m = Math.max(...r), w = r.indexOf(m); return r.lastIndexOf(m) === w ? w : -1; });   // -1 : égalité en tête
    let changes = 0, last = -1; for (const w of lead) if (w >= 0) { if (last >= 0 && w !== last) changes++; last = w; }
    const best = ev.reduce((b, e) => (e.pts || 0) > (b ? b.pts : 0) ? e : b, null), win = [...new Set((st.winners || []).map(at))], out = { S, ev, sides: T, quit, changes, best, k: null, w: null, wire: false };
    if (st.status === 'over' && !quit && n > 1 && win.length === 1) { const w = out.w = win[0]; out.k = lead.length - 1; while (out.k > 0 && lead[out.k - 1] === w) out.k--; out.wire = !lead.some(x => x >= 0 && x !== w); }
    return out;
  }

  // ---------- IA ----------
  function findMoves(st, pIdx, opts) {
    opts = opts || {};
    const maxMoves = opts.max || 4000;
    const n = st.size;
    const p = st.players[pIdx];
    const rack = p.rack;
    const tg = targetsFor(st, pIdx);
    const tgSet = new Set(tg);
    const moves = [];
    const seen = new Set();
    const empty = boardEmpty(st);
    const R = rack.length;
    // sous-ensembles par taille
    const subsets = [];
    for (let m = 1; m < (1 << R); m++) {
      const idx = [];
      let sum = 0;
      let jk = 0;
      for (let k = 0; k < R; k++) if (m & (1 << k)) { idx.push(k); if (rack[k].j) jk++; else sum += rack[k].v; }
      if (jk > 1) continue; // un seul joker par coup pour les bots
      (subsets[idx.length] = subsets[idx.length] || []).push({ idx, sum, jk });
    }
    const t0 = Date.now();
    const budget = opts.ms || 1200;

    function tryCells(newCells, dir) {
      const k = newCells.length;
      const list = subsets[k];
      if (!list) return;
      // somme existante sur la ligne principale
      const [dr, dc] = dir === 'H' ? [0, 1] : [1, 0];
      const fake = {};
      for (const i of newCells) fake[i] = 0;
      const main = runAt(st, Math.floor(newCells[0] / n), newCells[0] % n, dr, dc, fake);
      const mainFormed = main.cells.length >= 2;
      // croix pour chaque case
      const cross = newCells.map(i => {
        const r = Math.floor(i / n), c = i % n;
        const f = {}; f[i] = 0;
        const cr = runAt(st, r, c, dc, dr, f);
        return { len: cr.cells.length, sum: cr.sum };
      });
      if (!mainFormed && !cross.some(c => c.len >= 2)) return;
      for (const sub of list) {
        // valeurs possibles du joker (s'il y en a un dans ce sous-ensemble)
        let jvs = [0];
        if (sub.jk) {
          jvs = mainFormed ? tg.map(T => T - main.sum - sub.sum).filter(v => v >= JOKER_MIN && v <= JOKER_MAX)
            : Array.from({ length: JOKER_MAX }, (_, q) => q + 1);
        } else if (mainFormed && !tgSet.has(main.sum + sub.sum)) continue;
        for (const jv of jvs) {
        const vals = sub.idx.map(q => rack[q].j ? jv : rack[q].v);
        // affectation par backtracking
        const used = new Array(k).fill(false);
        const assign = new Array(k);
        const rec = (j) => {
          if (moves.length >= maxMoves || Date.now() - t0 > budget) return;
          if (j === k) {
            const pl = newCells.map((cell, q) => ({ i: cell, v: vals[assign[q]], id: rack[sub.idx[assign[q]]].id }));
            const key = pl.map(x => x.i + ':' + x.v).sort().join('|');
            if (seen.has(key)) return;
            seen.add(key);
            const ev = evaluate(st, pIdx, pl);
            if (ev.ok) moves.push({ placements: pl, score: ev.score, ev });
            return;
          }
          const tried = new Set();
          for (let q = 0; q < k; q++) {
            if (used[q]) continue;
            const v = vals[q];
            if (tried.has(v)) continue;
            tried.add(v);
            if (cross[j].len >= 2 && !tgSet.has(cross[j].sum + v)) continue;
            used[q] = true; assign[j] = q;
            rec(j + 1);
            used[q] = false;
          }
        };
        rec(0);
        }
      }
    }

    if (empty) {
      const c = st.center, r0 = Math.floor(c / n), c0 = c % n;
      for (let k = 2; k <= R; k++) {
        for (let s = c0 - k + 1; s <= c0; s++) {
          const cells = [];
          let ok = true;
          for (let q = 0; q < k; q++) {
            const cc = s + q;
            if (isBlocked(st, r0, cc)) { ok = false; break; }
            cells.push(r0 * n + cc);
          }
          if (ok) tryCells(cells, 'H');
        }
      }
    } else {
      const adj = (i) => {
        const r = Math.floor(i / n), c = i % n;
        return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => { const j = at(st, r + dr, c + dc); return j !== undefined && st.tiles[j]; });
      };
      for (const dir of ['H', 'V']) {
        const [dr, dc] = dir === 'H' ? [0, 1] : [1, 0];
        for (let line = 0; line < n; line++) {
          for (let s = 0; s < n; s++) {
            const r = dir === 'H' ? line : s, c = dir === 'H' ? s : line;
            const i0 = at(st, r, c);
            if (st.tiles[i0] || st.cells[i0] === 'X') continue;
            const cells = [];
            let rr = r, cc = c, touch = false;
            while (cells.length < R) {
              const i = at(st, rr, cc);
              if (i === undefined || st.cells[i] === 'X') break;
              if (!st.tiles[i]) {
                cells.push(i);
                if (adj(i)) touch = true;
                if (touch && !(dir === 'V' && cells.length === 1)) tryCells(cells.slice(), dir);
              }
              rr += dr; cc += dc;
            }
            if (Date.now() - t0 > budget) break;
          }
        }
      }
    }
    moves.sort((a, b) => b.score - a.score);
    return moves;
  }

  function botMove(st, pIdx) {
    const level = (st.players[pIdx].bot) || 'moyen';
    const moves = findMoves(st, pIdx, { ms: level === 'expert' ? 1800 : 900 });
    if (!moves.length) {
      const p = st.players[pIdx];
      if (st.bag.length >= 1) {
        const k = Math.min(st.settings.exchangeMax, st.bag.length, p.rack.length);
        const ids = p.rack.slice().sort((a, b) => b.v - a.v).slice(0, k).map(t => t.id);
        return { type: 'exchange', ids };
      }
      return { type: 'pass' };
    }
    let m;
    const who = st.players[pIdx].who, near = (list, k) => list[Math.min(list.length - 1, Math.floor(list.length * k))];
    // réglages mesurés sur des milliers de parties simulées (tools/simulate.js) ; slip : part de coups distraits, pour le tournoi
    if (st.players[pIdx].slip && RND() < st.players[pIdx].slip) m = near(moves, RND() * 0.6);
    else if (who === 'armand') {
      // le prudent : peu de jetons à la fois, jamais les gros coups
      const small = moves.filter(x => x.placements.length <= 2);
      m = near(small.length ? small : moves, 0.25 + RND() * 0.5);
    } else if (who === 'arielle') {
      // la rêveuse : aime les longues lignes, peu importe les points
      const len = Math.max(...moves.map(x => x.placements.length));
      m = near(moves.filter(x => x.placements.length >= len - 1), 0.15 + RND() * 0.5);
    } else if (who === 'gisele') {
      // la gourmande : court après les cases ×2 et ×3
      const mult = (x) => Math.max(1, ...x.ev.runs.map(r => r.mult)), pool = [];
      for (let k = 0; k < 3; k++) pool.push(near(moves, RND() * 0.6));
      m = pool.sort((x, y) => mult(y) - mult(x) || y.score - x.score)[0];
    } else if (who === 'colette') {
      // la stratège : gros score, mais sans ouvrir une case ×3 ou ×2 à l'adversaire
      const n = st.size;
      const open = (x) => {
        const mine = new Set(x.placements.map(q => q.i)), seen = new Set(); let risk = 0;
        for (const q of x.placements) for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) for (let d = 1; d <= 3; d++) {
          const i = at(st, Math.floor(q.i / n) + dr * d, q.i % n + dc * d);
          if (i === undefined || mine.has(i) || seen.has(i) || st.tiles[i]) continue;
          seen.add(i);
          if (st.cells[i] === 'R3') risk += 24 / d; else if (st.cells[i] === 'R2') risk += 10 / d;
        }
        return risk;
      };
      m = moves.slice(0, 40).map(x => ({ x, v: x.score - open(x) })).sort((p, q) => q.v - p.v)[0].x;
    } else if (level === 'expert') m = moves[0];
    else if (level === 'facile') m = near(moves, 0.4 + RND() * 0.6);
    else m = near(moves, RND() * 0.45);
    return { type: 'play', placements: m.placements.map(x => ({ i: x.i, id: x.id, v: x.v })) };
  }

  // Valeurs des jokers donnant le meilleur score pour un coup en cours (null si aucun coup valide)
  function bestJokerValues(st, pIdx, placements) {
    const jk = placements.filter(p => p.j);
    if (!jk.length) return null;
    let best = null;
    const vals = new Array(jk.length).fill(JOKER_MIN);
    const tryAll = (k) => {
      if (k === jk.length) {
        jk.forEach((p, q) => { p.v = vals[q]; });
        const ev = evaluate(st, pIdx, placements);
        if (ev.ok && (!best || ev.score > best.score)) best = { score: ev.score, values: vals.slice() };
        return;
      }
      for (let v = JOKER_MIN; v <= JOKER_MAX; v++) { vals[k] = v; tryAll(k + 1); }
    };
    tryAll(0);
    return best;
  }

  // ---------- Défi du jour : même plateau, mêmes cibles, même pioche pour tous ----------
  const DAILY_TURNS = 5;
  const DAILY_BOARDS = ['classique', 'coeur', 'croix', 'archipel', 'golf', 'spirale', 'sablier'];
  // le plateau tourne selon le jour, la difficulté est plus douce un jour sur trois
  // Défi de la semaine : même principe, 10 coups et une règle spéciale. Sa clé est « S » suivi de la date du lundi.
  const WEEK_TURNS = 10;
  const WEEK_BOARDS = ['original', 'archipel', 'coeur', 'spirale', 'croix', 'golf', 'classique', 'sablier'];
  const WEEK_RULES = {
    joker: { name: 'Joker en main', desc: 'Vous commencez avec un joker, et un autre attend dans la pioche.', set: { jokers: true } },
    triple: { name: 'Tout en ×3', desc: 'Toutes les cases ×2 deviennent des cases ×3.', set: {} },
    tourne: { name: 'Cibles tournantes', desc: 'Chaque cible atteinte est aussitôt remplacée par une autre.', set: { mode: 'tournantes' } },
    secret: { name: 'Chiffre secret', desc: 'Une quatrième cible, qui rapporte 15 points de plus et change à chaque réussite.', set: { secret: true, secretSpin: true } },
    grands: { name: 'Grands jetons', desc: 'De petites cibles, mais des jetons plutôt hauts : les combinaisons se cachent.', set: { range: 'expert' } }
  };
  const isWeek = (key) => String(key)[0] === 'S';
  function weekInfo(key) {
    const w = Math.round((Date.parse(key.slice(1) + 'T00:00:00Z') - Date.parse('2026-12-28T00:00:00Z')) / 6048e5), L = Object.keys(WEEK_RULES), at = (n) => ((w % n) + n) % n, rule = L[at(L.length)];
    return { week: true, no: w + 1, board: WEEK_BOARDS[at(WEEK_BOARDS.length)], range: 'normal', turns: WEEK_TURNS, rule, ruleName: WEEK_RULES[rule].name, ruleDesc: WEEK_RULES[rule].desc };
  }
  function dailyInfo(key) {
    if (isWeek(key)) return weekInfo(key);
    const d = Math.round(Date.parse(key + 'T00:00:00Z') / 864e5);
    return { no: d - Math.round(Date.parse('2026-12-22T00:00:00Z') / 864e5), board: DAILY_BOARDS[d % DAILY_BOARDS.length], range: d % 3 === 0 ? 'facile' : 'normal', turns: DAILY_TURNS };
  }
  function newDaily(key, player) {
    const inf = dailyInfo(key);
    const set = Object.assign({ board: inf.board, range: inf.range, hints: false, maxTurns: inf.turns }, inf.rule ? WEEK_RULES[inf.rule].set : null);
    // tirage de départ sans aucun coup possible : on prend le suivant (le même pour tous)
    for (let k = 0; k < 30; k++) {
      const seed = 'somme-toute:' + key + ':' + k;
      const st = withSeed(seed, () => newGame(Object.assign({ seed }, set), [player || { name: 'Vous' }]));
      if (inf.rule === 'triple') st.cells = st.cells.map(c => c === 'R2' ? 'R3' : c);
      if (inf.rule === 'joker' && !st.players[0].rack.some(t => t.j)) { const R = st.players[0].rack, b = st.bag.findIndex(t => t.j), out = R[0]; R[0] = st.bag[b]; st.bag[b] = out; }
      if (findMoves(st, 0, { max: 1, ms: 5000 }).length || k === 29) return st;
    }
  }
  // score de référence : le bot Fort joue le même tirage
  function dailyReference(key) {
    let st = newDaily(key, { name: 'Bot', bot: 'expert' });
    while (st.status === 'playing') {
      const m = findMoves(st, 0, { ms: 15000 })[0];
      const r = m ? play(st, 0, m.placements.map(x => ({ i: x.i, id: x.id, v: x.v })))
        : exchange(st, 0, st.players[0].rack.slice().sort((a, b) => b.v - a.v).slice(0, st.settings.exchangeMax).map(t => t.id));
      st = r.ok ? r.state : pass(st, 0).state;
    }
    return st.players[0].score;
  }

  // ---------- Bots : un nom, un caractère, un niveau ----------
  const BOTS = {
    armand: { name: 'Armand', level: 'facile', trait: 'le prudent', desc: 'Joue petit, un ou deux jetons à la fois. Ne prend jamais de risque.', color: '#2f6fd6', symbol: 'carre' },
    arielle: { name: 'Arielle', level: 'facile', trait: 'la rêveuse', desc: 'Adore les longues lignes, et oublie parfois de compter les points.', color: '#0f9bab', symbol: 'etoile' },
    patrice: { name: 'Patrice', level: 'moyen', trait: 'le régulier', desc: 'Toujours un coup correct. Il ne s’énerve jamais.', color: '#12a150', symbol: 'triangle' },
    gisele: { name: 'Gisèle', level: 'moyen', trait: 'la gourmande', desc: 'Voit une case ×3 et ne pense plus qu’à elle.', color: '#e0457b', symbol: 'coeur' },
    bertrand: { name: 'Bertrand', level: 'expert', trait: 'le calculateur', desc: 'Trouve le coup qui rapporte le plus. Et il vous le fait savoir.', color: '#7b4dd6', symbol: 'hexagone' },
    colette: { name: 'Colette', level: 'expert', trait: 'la stratège', desc: 'Marque gros sans jamais vous laisser une belle case.', color: '#4a4a4a', symbol: 'losange' }
  };
  // événement en cours à une date donnée
  function season(d) {
    d = d || new Date(); const k = (d.getMonth() + 1) * 100 + d.getDate();
    return k >= 1201 || k <= 106 ? 'noel' : k >= 1017 && k <= 1102 ? 'halloween' : null;
  }

  const api = { BOTS, season, seeded: seedRnd, withSeed, DAILY_TURNS, WEEK_TURNS, WEEK_RULES, dailyInfo, newDaily, dailyReference, BOARDS, MODES, RANGES, DEFAULT_SETTINGS, PLAYER_COLORS, SYMBOLS, BINGO_BONUS, SECRET_BONUS,
    story, sides, buildCells, newGame, evaluate, play, exchange, pass, resign, findMoves, botMove, targetsFor, bestJokerValues, JOKER_MIN, JOKER_MAX, uid, clone, shuffle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CC = api;
})(typeof window !== 'undefined' ? window : globalThis);
