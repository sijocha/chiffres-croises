/* Somme Toute — calculs des bots et des indices en arrière-plan,
   pour que l'écran reste fluide pendant la réflexion. */
importScripts('engine.js?v=dev');
self.onmessage = (e) => {
  const { id, type, st, pIdx, opts } = e.data;
  try {
    let res;
    if (type === 'bot') res = self.CC.botMove(st, pIdx);
    else if (type === 'daily') res = self.CC.dailyReference(st);
    else res = self.CC.findMoves(st, pIdx, opts || {}).slice(0, 5).map(m => ({ placements: m.placements, score: m.score }));
    self.postMessage({ id, res });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
