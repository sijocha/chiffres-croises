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
