/* Fabrique les 60 énigmes (js/puzzles.js). À lancer à la main : node tools/make-puzzles.js
   Chaque énigme est une vraie position de partie ; le meilleur coup est trouvé en essayant tous les coups possibles. */
const fs = require('fs'), path = require('path');
const CC = require('../js/engine.js');
const rnd = CC.seeded('enigmes-v1');
const pick = (a) => a[Math.floor(rnd() * a.length)];
const all = (st) => CC.findMoves(st, 0, { max: 1e6, ms: 60000 });
const CH = [ // chapitre : plateaux, niveaux, coups déjà joués, critères du meilleur coup
  { boards: ['express', 'classique', 'coeur'], ranges: ['facile'], turns: [2, 4], ok: (b, n) => b.k >= 2 && b.k <= 3 && n <= 700 },
  { boards: ['express', 'classique', 'golf', 'sablier'], ranges: ['facile', 'normal'], turns: [4, 7], ok: (b, n) => b.k >= 3 && b.k <= 4 && b.runs >= 2 },
  { boards: ['classique', 'coeur', 'croix', 'archipel', 'golf', 'sablier'], ranges: ['normal'], turns: [6, 10], ok: (b, n) => b.k >= 4 && b.runs >= 2 && b.gap <= .92 },
  { boards: ['original', 'classique', 'croix', 'archipel', 'spirale', 'coeur'], ranges: ['normal', 'expert'], turns: [8, 14], ok: (b, n) => b.k >= 4 && b.runs >= 3 && b.gap <= .88 }
];
const out = [];
CH.forEach((ch, c) => {
  const found = []; let tries = 0; const used = {};
  while (found.length < 15 && tries++ < 6000) {
    const board = pick(ch.boards), range = pick(ch.ranges);
    if ((used[board] || 0) >= Math.ceil(15 / ch.boards.length) + 1) continue;
    let st = CC.withSeed('e' + c + ':' + tries, () => CC.newGame({ board, range, hints: false }, [{ name: 'A' }, { name: 'B' }]));
    const T = ch.turns[0] + Math.floor(rnd() * (ch.turns[1] - ch.turns[0] + 1));
    for (let k = 0; k < T && st.status === 'playing'; k++) {
      const ms = CC.findMoves(st, st.turn, { max: 600, ms: 60000 });
      const m = ms.length && ms[Math.floor(rnd() * Math.min(ms.length, 40))];
      st = (m ? CC.play(st, st.turn, m.placements) : CC.pass(st, st.turn)).state;
    }
    if (st.status !== 'playing') continue;
    st.players[0].rack = st.players[st.turn].rack; st.turn = 0;
    const ms = all(st); if (ms.length < 12) continue;
    const best = ms[0].score, top = ms.filter(m => m.score === best);
    if (top.length > 3) continue;
    const next = (ms.find(m => m.score < best) || { score: 0 }).score;
    const b = { k: ms[0].placements.length, runs: ms[0].ev.runs.length, gap: next / best };
    if (!ch.ok(b, ms.length)) continue;
    used[board] = (used[board] || 0) + 1;
    found.push({ d: b.k * 3 + b.runs * 2 + Math.log(ms.length), p: { b: board, r: range, t: st.targets, g: st.tiles.map((x, i) => x ? i + '.' + x.v + '.' + x.p : 0).filter(Boolean).join(' '), h: st.players[0].rack.map(x => x.v), m: best, s: ms[0].placements.map(x => [x.i, x.v]) }, info: [board, range, 'coups', ms.length, 'jetons', b.k, 'lignes', b.runs, 'max', best, 'suivant', next] });
  }
  if (found.length < 15) throw new Error('chapitre ' + (c + 1) + ' : ' + found.length);
  found.sort((a, b) => a.d - b.d).forEach(f => { out.push(f.p); console.log(out.length, f.info.join(' ')); });
});
fs.writeFileSync(path.join(__dirname, '../js/puzzles.js'), '/* Énigmes : fabriquées et vérifiées par tools/make-puzzles.js — ne pas modifier à la main */\n(function (root) {\n  const P = ' + JSON.stringify(out).replace(/\},\{/g, '},\n{') + ';\n  if (typeof module !== \'undefined\' && module.exports) module.exports = P;\n  root.CC_PUZZLES = P;\n})(typeof window !== \'undefined\' ? window : globalThis);\n');
