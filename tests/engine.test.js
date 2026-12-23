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
