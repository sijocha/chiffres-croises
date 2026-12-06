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
