/* Mesure la force des bots en les faisant jouer entre eux et contre des joueurs simulés.
   node tools/simulate.js [parties par duel, 40 par défaut]
   Un « joueur 20 % » choisit au hasard parmi les 20 % meilleurs coups : plus le chiffre est bas, plus il est fort. */
const CC = require('../js/engine.js'), N = +process.argv[2] || 40, near = (l, k) => l[Math.min(l.length - 1, Math.floor(l.length * k))];
// même tournoi que CUP dans js/app.js : bot, plateau, cibles, part de coups distraits
const CUP = [['armand', 'express', 'facile'], ['arielle', 'classique', 'facile'], ['patrice', 'coeur', 'normal'], ['gisele', 'croix', 'normal'], ['bertrand', 'archipel', 'normal', .55], ['colette', 'original', 'normal', .55]];
function game(a, b, settings, seed, first, slip) {
  return CC.withSeed(seed, () => {
    const mk = (x) => typeof x === 'number' ? { name: 'joueur' } : { name: x, bot: CC.BOTS[x].level, who: x };
    let st = CC.newGame(settings, [mk(a), mk(b)]), n = 0; st.turn = first; if (slip) st.players[1].slip = slip;
    while (st.status === 'playing' && n++ < 200) {
      const i = st.turn, h = [a, b][i]; let m = null;
      if (typeof h === 'number') { const L = CC.findMoves(st, i, { ms: 1500 }); if (L.length) m = { type: 'play', placements: near(L, Math.random() * h).placements }; }
      m = m || CC.botMove(st, i); let r = m.type === 'play' ? CC.play(st, i, m.placements.map(x => ({ i: x.i, id: x.id, v: x.v }))) : m.type === 'exchange' ? CC.exchange(st, i, m.ids) : CC.pass(st, i);
      st = (r.ok ? r : CC.pass(st, i)).state;
    }
    return Math.sign(st.players[0].score - st.players[1].score);
  });
}
const rate = (a, b, set, slip) => { let w = 0; for (let k = 0; k < N; k++) w += (game(a, b, set, 'p' + k, k % 2, slip) + 1) / 2; return w / N; }, pc = (x) => (100 * x).toFixed(0).padStart(5) + ' %', B = Object.keys(CC.BOTS);
console.log('Duels sur le plateau Classique (victoires de la ligne)\n' + ' '.repeat(10) + B.map(b => b.slice(0, 6).padStart(7)).join(''));
for (const a of B) console.log(a.padEnd(10) + B.map(b => a === b ? '      –' : pc(rate(a, b, { board: 'classique' }))).join(''));
console.log('\nTournoi : chances à chaque manche, puis de finir avant trois défaites');
for (const h of [.6, .4, .2, .08]) {
  const P = CUP.map(([w, board, range, slip]) => rate(h, w, { board, range }, slip)); let s = [1, 0, 0];
  for (const p of P) { const n = [0, 0, 0]; s.forEach((q, m) => { for (let k = m; k < 3; k++) { n[k] += q * p; q *= 1 - p; } }); s = n; }
  console.log(('joueur ' + h * 100 + ' %').padEnd(12) + P.map(pc).join('') + '   →' + pc(s[0] + s[1] + s[2]));
}
