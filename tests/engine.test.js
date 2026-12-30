// Tests du moteur : parties complètes entre robots sur tous les plateaux et modes,
// puis vérification que chaque alignement final somme bien à une cible.
const assert = require('assert');
const CC = require('../js/engine.js');
let games = 0;
for (const board of Object.keys(CC.BOARDS)) for (const mode of Object.keys(CC.MODES)) {
  let st = CC.newGame({ board, mode, secret: mode === 'tournantes' }, [{ name: 'A', bot: 'expert' }, { name: 'B', bot: 'moyen' }, { name: 'C', bot: 'facile' }]);
  let guard = 0;
  while (st.status === 'playing' && guard++ < 500) {
    const m = CC.botMove(st, st.turn);
    const r = m.type === 'play' ? CC.play(st, st.turn, m.placements) : m.type === 'exchange' ? CC.exchange(st, st.turn, m.ids) : CC.pass(st, st.turn);
    assert.ok(r.ok, board + '/' + mode + ' : ' + r.error);
    st = r.state;
  }
  assert.strictEqual(st.status, 'over', board + '/' + mode + ' ne se termine pas');
  if (mode === 'classique') {
    const n = st.size, ok = new Set(st.targets);
    for (const [dr, dc] of [[0, 1], [1, 0]]) for (let a = 0; a < n; a++) {
      let run = [];
      for (let b = 0; b <= n; b++) {
        const t = b < n ? st.tiles[(dr ? b : a) * n + (dr ? a : b)] : null;
        if (t) run.push(t.v); else { if (run.length >= 2) assert.ok(ok.has(run.reduce((x, y) => x + y)), 'alignement hors cible'); run = []; }
      }
    }
  }
  games++;
}
// coups interdits
let st = CC.newGame({}, [{ name: 'A' }, { name: 'B' }]);
const p = st.players[st.turn];
assert.ok(!CC.evaluate(st, st.turn, [{ i: 0, v: p.rack[0].v }]).ok, 'premier coup hors centre refusé');
console.log('OK —', games, 'parties simulées');
// une cible par dizaine, y compris après remplacement
for (const range of Object.keys(CC.RANGES)) {
  let s = CC.newGame({ range, mode: 'tournantes' }, [{ name: 'A', bot: 'expert' }, { name: 'B', bot: 'expert' }]);
  for (let k = 0; k < 12 && s.status === 'playing'; k++) {
    s.targets.forEach((t, j) => { const [a, b] = CC.RANGES[range].bands[j]; assert.ok(t >= a && t <= b, 'cible ' + t + ' hors dizaine'); });
    const m = CC.botMove(s, s.turn);
    s = (m.type === 'play' ? CC.play(s, s.turn, m.placements) : CC.pass(s, s.turn)).state;
  }
}
assert.strictEqual(CC.BINGO_BONUS, 10);
console.log('OK — dizaines et super-bonus');
// jokers : 2 jetons ★ dans la pioche, utilisables par les bots, valeur 1–20 obligatoire
{
  let jokersPlayed = 0;
  for (let g = 0; g < 6; g++) {
    let s = CC.newGame({ jokers: true }, [{ name: 'A', bot: 'expert' }, { name: 'B', bot: 'expert' }]);
    const all = s.bag.concat(...s.players.map(p => p.rack));
    assert.strictEqual(all.filter(t => t.j).length, 2, 'deux jokers');
    let guard = 0;
    while (s.status === 'playing' && guard++ < 400) {
      const m = CC.botMove(s, s.turn);
      const r = m.type === 'play' ? CC.play(s, s.turn, m.placements) : m.type === 'exchange' ? CC.exchange(s, s.turn, m.ids) : CC.pass(s, s.turn);
      assert.ok(r.ok, 'coup joker : ' + r.error);
      s = r.state;
    }
    jokersPlayed += s.tiles.filter(t => t && t.j).length;
    s.tiles.forEach(t => { if (t && t.j) assert.ok(t.v >= 1 && t.v <= 20); });
  }
  assert.ok(jokersPlayed > 0, 'les bots savent jouer les jokers');
  // sans valeur, le joker est refusé
  let s = CC.newGame({ jokers: true }, [{ name: 'A' }, { name: 'B' }]);
  const p = s.players[s.turn];
  p.rack[0] = { id: 1000, v: 0, j: true };
  p.rack[1].v = 15; p.rack[1].j = false; // cible 20–29 moins 15 : toujours entre 5 et 14
  const r = CC.play(s, s.turn, [{ i: s.center, id: 1000 }, { i: s.center + 1, id: p.rack[1].id }]);
  assert.ok(!r.ok);
  const best = CC.bestJokerValues(s, s.turn, [{ i: s.center, v: 0, id: 1000, j: true }, { i: s.center + 1, v: p.rack[1].v, id: p.rack[1].id }]);
  assert.ok(best && best.values[0] >= 1 && best.values[0] <= 20, 'valeur automatique trouvée');
  console.log('OK — jokers (' + jokersPlayed + ' posés par les bots)');
}

// défi du jour : même tirage pour tous, 5 coups, fin sans pénalité
{
  const strip = (s) => JSON.stringify([s.targets, s.bag, s.players[0].rack, s.cells]);
  const seen = new Set();
  for (let k = 0; k < 60; k++) {
    const key = new Date(Date.UTC(2026, 11, 23 + k)).toISOString().slice(0, 10);
    const a = CC.newDaily(key, { name: 'A' }), b = CC.newDaily(key, { name: 'B' });
    assert.strictEqual(strip(a), strip(b), 'même tirage'); seen.add(strip(a));
    assert.ok(CC.findMoves(a, 0, { max: 1 }).length, 'premier coup possible');
    const ids = a.players[0].rack.slice(0, 3).map(t => t.id);
    assert.strictEqual(strip(CC.exchange(a, 0, ids).state), strip(CC.exchange(b, 0, ids).state), 'même échange');
  }
  assert.strictEqual(seen.size, 60, 'tirages différents chaque jour');
  let s = CC.newDaily('2026-12-23', { name: 'A' });
  for (let k = 0; k < 5; k++) { assert.strictEqual(s.status, 'playing'); s = CC.pass(s, 0).state; }
  assert.strictEqual(s.status, 'over'); assert.strictEqual(s.players[0].score, 0);
  assert.ok(Math.random() !== Math.random());
  console.log('OK — défi du jour');
}

// énigmes : la solution enregistrée est jouable, vaut l'objectif, et aucun coup ne fait mieux
{
  const P = require('../js/puzzles.js');
  assert.strictEqual(P.length, 60);
  P.forEach((p, n) => {
    const st = CC.newGame({ board: p.b, range: p.r, maxTurns: 1 }, [{ name: 'A' }, { name: 'B' }]);
    st.turn = 0; st.targets = p.t; st.bag = [];
    p.g.split(' ').forEach(x => { const [i, v, q] = x.split('.').map(Number); st.tiles[i] = { v, p: q, t: -1 }; });
    st.players[0].rack = p.h.map((v, k) => ({ id: k, v }));
    const free = st.players[0].rack.slice();
    const pl = p.s.map(([i, v]) => { const k = free.findIndex(t => t.v === v); return { i, v, id: free.splice(k, 1)[0].id }; });
    const r = CC.play(st, 0, pl);
    assert.ok(r.ok, 'énigme ' + (n + 1) + ' : ' + r.error);
    assert.strictEqual(r.state.players[0].score, p.m); assert.strictEqual(r.state.status, 'over');
    assert.strictEqual(CC.findMoves(st, 0, { max: 1e6, ms: 60000 })[0].score, p.m, 'meilleur coup');
  });
  console.log('OK — énigmes');
}

// bots à caractère : parties complètes sur les plateaux de saison, sans coup refusé
{
  for (const board of ['sapin', 'citrouille', 'classique']) {
    const ids = Object.keys(CC.BOTS);
    for (let g = 0; g < 3; g++) {
      let s = CC.newGame({ board }, [0, 1].map(k => ({ name: ids[g * 2 + k], who: ids[g * 2 + k], bot: CC.BOTS[ids[g * 2 + k]].level })));
      assert.strictEqual(s.cells[s.center], 'S'); assert.strictEqual(s.players[0].who, ids[g * 2]);
      let guard = 0;
      while (s.status === 'playing' && guard++ < 300) {
        const m = CC.botMove(s, s.turn);
        const r = m.type === 'play' ? CC.play(s, s.turn, m.placements) : m.type === 'exchange' ? CC.exchange(s, s.turn, m.ids) : CC.pass(s, s.turn);
        assert.ok(r.ok, r.error); s = r.state;
      }
      assert.strictEqual(s.status, 'over');
    }
  }
  assert.strictEqual(CC.season(new Date(2026, 11, 25)), 'noel'); assert.strictEqual(CC.season(new Date(2027, 0, 7)), null); assert.strictEqual(CC.season(new Date(2026, 9, 31)), 'halloween');
  console.log('OK — bots à caractère et saisons');
}
// ---------- sauvegarde du profil : fusion de deux téléphones ----------
(async () => {
  const B = require('../js/backup.js'), now = Date.now(), eq = assert.deepStrictEqual;
  const g = (id, d) => ({ id, d, w: 1 });
  const a = { pid: 'AAAAAAAA', pt: 5, prefs: { name: 'A' }, clr: 0, stats: [g('x', 1), g('y', 2)], ach: { p1: 10, v1: 30 }, hist: { '2026-12-01': { s: 40 } }, puz: { 1: { s: 2 }, 2: { s: 3 } }, games: { KKKKK: [now - 9, 1] } };
  const b = { pid: 'AAAAAAAA', pt: 9, prefs: { name: 'B' }, clr: 0, stats: [g('y', 2), g('z', 3)], ach: { v1: 20 }, hist: { '2026-12-01': { s: 40, r: 60 }, '2026-12-02': { s: 10 } }, puz: { 1: { s: 3, d: 'k' }, 3: { see: 1 } }, games: { KKKKK: [now - 5, 0], LLLLL: [now, 1] } };
  const m = B.merge(a, b);
  eq(m.stats.map(x => x.id), ['x', 'y', 'z']); eq(m.ach, { p1: 10, v1: 20 }); assert.strictEqual(m.prefs.name, 'B'); eq(m.hist['2026-12-01'], { s: 40, r: 60 }); assert.strictEqual(m.puz[1].s, 3); assert.strictEqual(m.puz[2].s, 3); assert.strictEqual(m.games.KKKKK[1], 0);
  assert.strictEqual(B.sign(m), B.sign(B.merge(b, a)), 'l’ordre ne compte pas'); assert.strictEqual(B.sign(m), B.sign(B.merge(m, a)), 'refusionner ne change rien');
  eq(B.merge(Object.assign({}, a, { clr: 2, stats: [] }), b).stats.map(x => x.id), ['z'], 'effacer mes statistiques vaut pour les deux');
  B.merge(null, { stats: 'x', ach: [], games: { Q: 3 } });
  for (let i = 0; i < 300; i++) assert(B.valid(B.newCode())); const c = B.newCode(); assert.strictEqual(B.clean(B.pretty(c).toLowerCase()), c);
  // deux téléphones sur un faux serveur, avec écritures croisées et coupures
  const db = {}; let down = false;
  const call = async (f, p) => { await null; if (down) throw new Error('réseau'); const r = db[p.p_code];
    if (f === 'cc_prof_load') return r ? [JSON.parse(JSON.stringify(r))] : []; if (f === 'cc_prof_delete') return delete db[p.p_code];
    if (!p.p_version) { db[p.p_code] = { data: p.p_data, version: 1 }; return 1; } if (!r || r.version !== p.p_version) return -1; r.data = JSON.parse(JSON.stringify(p.p_data)); return ++r.version; };
  const phone = (d) => { let k = null; const P = { d, gone: 0 }; P.B = B.link({ get: () => k, set: v => { k = v; }, collect: () => B.merge(P.d), apply: m => { P.d = m; }, call, gone: () => P.gone++ }); return P; };
  const P1 = phone(a), P2 = phone({ pid: 'ZZZZZZZZ', pt: now, prefs: { name: 'neuf' }, stats: [g('w', 7)] }), code = await P1.B.create();
  P2.B.adopt(code, await P2.B.load(code)); assert.strictEqual(P2.d.pid, 'AAAAAAAA'); assert.strictEqual(P2.d.prefs.name, 'A');
  await P2.B.sync(true); await P1.B.sync(true); eq(P1.d.stats.map(x => x.id), ['x', 'y', 'w']);
  P1.d.stats.push(g('p1', 11)); P2.d.stats.push(g('p2', 12)); await Promise.all([P1.B.sync(), P2.B.sync()]); await P1.B.sync(true); await P2.B.sync(true); assert.strictEqual(B.sign(P1.d), B.sign(P2.d)); assert.strictEqual(P1.d.stats.length, 5);
  const v = db[code].version; await P1.B.sync(); await P1.B.sync(true); assert.strictEqual(db[code].version, v, 'rien de neuf : rien d’écrit');
  down = true; P1.d.stats.push(g('hors', 13)); await P1.B.sync(); assert(P1.B.failed); down = false; await P1.B.sync(true); assert(!P1.B.failed); assert.strictEqual(db[code].data.stats.length, 6);
  await P1.B.erase(); assert(!P1.B.code); await P2.B.sync(true); assert.strictEqual(P2.gone, 1); assert.strictEqual(P2.d.stats.length >= 5, true);
  P1.B.stop(); P2.B.stop(); console.log('OK — sauvegarde du profil');
})().catch(e => { console.error(e); process.exit(1); });
// ---------- défi du jour : le serveur (fonction cc-daily) rejoue les coups avec une version figée du moteur ----------
{
  const mv = [{"p":[[39,110],[33,111],[24,112],[17,113],[15,114]]},{"p":[[59,81],[36,96],[38,126],[12,141]]},{"x":[43]},{"p":[[62,22],[32,37],[6,52],[10,67],[60,82]]},{"p":[[35,34],[28,35],[42,36],[48,38]]}]; let st = CC.newDaily('2026-12-29', { name: 'J' });
  for (const m of mv) { const r = m.p ? CC.play(st, 0, m.p.map(x => ({ id: x[0], i: x[1] }))) : m.x ? CC.exchange(st, 0, m.x) : CC.pass(st, 0); assert(r.ok, r.error); st = r.state; }
  assert.strictEqual(st.players[0].score, 423, 'les règles du défi ont changé : redéployer cc-daily avec la nouvelle version du moteur');
  console.log('OK — défi rejoué comme sur le serveur');
}
// ---------- défi de la semaine : 10 coups, une règle spéciale, le même tirage pour tous ----------
{
  const seen = new Set();
  for (let w = 0; w < 10; w++) {
    const key = 'S' + new Date(Date.parse('2026-12-28T00:00:00Z') + w * 6048e5).toISOString().slice(0, 10), inf = CC.dailyInfo(key); seen.add(inf.rule); assert.strictEqual(inf.no, w + 1);
    const strip = (s) => JSON.stringify([s.cells, s.bag, s.targets, s.players[0].rack, s.players[0].secret]);
    let st = CC.newDaily(key, { name: 'J' }); assert.strictEqual(strip(st), strip(CC.newDaily(key, { name: 'K' })));
    if (inf.rule === 'joker') assert.strictEqual(st.players[0].rack.filter(t => t.j).length + st.bag.filter(t => t.j).length, 2);
    if (inf.rule === 'joker') assert(st.players[0].rack.some(t => t.j));
    if (inf.rule === 'triple') assert(!st.cells.includes('R2') && st.cells.includes('R3'));
    if (inf.rule === 'secret') assert(st.players[0].secret);
    const mv = []; while (st.status === 'playing') { const m = CC.findMoves(st, 0, { ms: 9000 })[3] || CC.findMoves(st, 0, { ms: 9000 })[0], r = m ? CC.play(st, 0, m.placements.map(x => ({ id: x.id, i: x.i, v: x.v }))) : CC.pass(st, 0); assert(r.ok, r.error); mv.push(m && m.placements.map(x => [x.id, x.i, x.v])); st = r.state; }
    assert.strictEqual(mv.length, 10);
    let s2 = CC.newDaily(key, { name: 'Serveur' }); for (const m of mv) s2 = (m ? CC.play(s2, 0, m.map(x => ({ id: x[0], i: x[1], v: x[2] }))) : CC.pass(s2, 0)).state;
    assert.strictEqual(s2.players[0].score, st.players[0].score);
  }
  assert.strictEqual(seen.size, 5); console.log('OK — défi de la semaine');
}
// ---------- récit d'une partie ----------
{
  const mk = (L, fin, w, x) => Object.assign({ players: fin.map(score => ({ score })), status: 'over', winners: w, log: [{ t: 'start' }, ...L.map(([p, pts], n) => ({ t: pts ? 'play' : 'pass', p, pts, n })), { t: 'end' }] }, x);
  let s = CC.story(mk([[0, 10], [1, 20], [0, 5], [1, 0], [0, 30], [1, 4]], [45, 24], [0])); assert.strictEqual(s.k, 5); assert.strictEqual(s.changes, 2); assert.strictEqual(s.best.pts, 30); assert.strictEqual(s.ev[s.k - 1].tour, 3); assert(!s.wire);
  s = CC.story(mk([[0, 10], [1, 5], [0, 5], [1, 5]], [15, 10], [0])); assert(s.wire);
  s = CC.story(mk([[0, 10], [1, 9], [0, 5], [1, 5]], [3, 12], [1])); assert(s.ev[s.k - 1].end);
  s = CC.story(mk([[0, 10], [1, 10]], [10, 10], [0, 1])); assert.strictEqual(s.w, null);
  const q = mk([[0, 10], [1, 20]], [-9999, 20], [1]); q.players[0].resigned = true; s = CC.story(q); assert(s.quit && s.k === null && s.S.length === 3);
  console.log('OK — récit de partie');
}
// ---------- en équipe ----------
{
  let st = CC.newGame({ team: true, mode: 'duel', goal: 100, board: 'classique' }, [{ name: 'A' }, { name: 'b1', bot: 'moyen' }, { name: 'B' }, { name: 'b2', bot: 'moyen' }]);
  assert.deepStrictEqual(CC.sides(st), [[0, 2], [1, 3]]); let k = 0;
  while (st.status === 'playing' && k++ < 80) { const m = CC.findMoves(st, st.turn, { ms: 80 })[0], r = m && CC.play(st, st.turn, m.placements.map(x => ({ i: x.i, id: x.id, v: x.v }))); st = r && r.ok ? r.state : CC.pass(st, st.turn).state; }
  assert.strictEqual(st.status, 'over'); const [h, b] = CC.sides(st).map(g => g.reduce((a, i) => a + st.players[i].score, 0));
  assert.deepStrictEqual([...st.winners].sort(), h > b ? [0, 2] : h < b ? [1, 3] : [0, 1, 2, 3]); const s = CC.story(st); assert.strictEqual(s.S[0].length, 2); assert.deepStrictEqual(s.S[s.S.length - 1], [h, b]); if (h !== b) assert.strictEqual(s.w, h > b ? 0 : 1);
  console.log('OK — équipes');
}
