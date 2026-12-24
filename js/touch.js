/* Sensations au toucher : un bouton maintenu se remplit depuis le doigt et le suit ; les lettres du titre changent de couleur. */
(() => {
  'use strict';
  const root = document.documentElement, on = () => root.dataset.theme === 'papier';
  const SEL = '.btn,.act,.pill,.chip,.iconbtn,.play,.me-chip,.me-stats,.mg,.botpick,.botcard,.bcard,.rkcard,.sdcard,.sel,.rules summary';
  const HOLD = 170;                       // au-delà, le doigt tient le bouton : la page ne défile plus
  const still = matchMedia('(prefers-reduced-motion: reduce)'), lines = document.getElementById('lines');
  let cur = null, t0 = 0, sx = 0, sy = 0, id = 0, tgt = null, moved = false;
  const held = () => cur && performance.now() - t0 > HOLD;

  function aim(el, X, Y) {
    const b = el.getBoundingClientRect(), x = X - b.left, y = Y - b.top;
    el.style.setProperty('--px', x + 'px'); el.style.setProperty('--py', y + 'px');
    el.style.setProperty('--rm', Math.ceil(Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y)) + 2) + 'px');
    return x >= -6 && y >= -6 && x <= b.width + 6 && y <= b.height + 6;
  }
  const drop = (el, wait) => { const f = () => el.classList.remove('press'); wait > 0 ? setTimeout(f, wait) : f(); };

  addEventListener('pointerdown', (e) => {
    if (cur && e.pointerId !== id) { drop(cur, 0); cur = null; return; }   // deuxième doigt : ce n'est plus un appui
    if (!on() || e.button || !e.isPrimary) return;
    const el = e.target.closest && e.target.closest(SEL);
    if (!el || el.disabled || el.classList.contains('tile')) return;
    cur = el; tgt = e.target; id = e.pointerId; t0 = performance.now(); sx = e.clientX; sy = e.clientY; moved = false;
    aim(el, sx, sy); el.classList.add('press');
  }, true);
  addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== id) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 8) moved = true;
    // le remplissage suit le doigt ; hors du bouton il se vide, et revient si le doigt revient
    const b = cur.getBoundingClientRect(), inside = e.clientX >= b.left - 6 && e.clientX <= b.right + 6 && e.clientY >= b.top - 6 && e.clientY <= b.bottom + 6;
    if (inside) aim(cur, e.clientX, e.clientY);
    cur.classList.toggle('press', inside);
  }, { capture: true, passive: true });
  // un geste rapide fait défiler la page, un doigt posé garde le bouton ; jamais de zoom de page à deux doigts
  document.addEventListener('touchmove', (e) => { if (e.cancelable && (held() || e.touches.length > 1)) e.preventDefault(); }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange']) document.addEventListener(g, (e) => e.preventDefault(), { passive: false });

  // après un appui long ou un doigt qui a glissé, le navigateur n'envoie plus de clic : on le fait nous-mêmes
  let lastClick = 0, mute = null, muteT = 0;
  addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    if (mute && performance.now() - muteT < 450 && mute.contains(e.target)) { mute = null; e.stopImmediatePropagation(); e.preventDefault(); return; }
    lastClick = performance.now();
  }, true);
  addEventListener('pointerup', (e) => {
    if (!cur || e.pointerId !== id) return;
    const el = cur, from = tgt, dur = performance.now() - t0, inside = el.classList.contains('press'), t = performance.now();
    cur = null; drop(el, 230 - dur);
    if (inside && e.pointerType !== 'mouse' && (moved || dur > 350)) setTimeout(() => {
      if (lastClick >= t || !el.isConnected || el.disabled) return;
      mute = el; muteT = performance.now(); (from.isConnected && el.contains(from) && from.click ? from : el).click();
    }, 70);
  }, true);
  addEventListener('pointercancel', (e) => { if (cur && e.pointerId === id) { drop(cur, 0); cur = null; } }, true);
  // petite vibration quand le bouton est plein
  addEventListener('transitionend', (e) => { if (e.propertyName === '--r' && e.target === cur && cur.classList.contains('press') && navigator.vibrate) navigator.vibrate(9); }, true);
  addEventListener('contextmenu', (e) => { if (on() && e.target.closest && e.target.closest(SEL)) e.preventDefault(); });

  // le fondu du haut n'apparaît qu'une fois la page descendue
  addEventListener('scroll', (e) => { const s = e.target; if (s.classList && (s.classList.contains('home-wrap') || s.classList.contains('sheet-body'))) s.classList.toggle('scrolled', s.scrollTop > 6); }, { capture: true, passive: true });

  // titre : chaque lettre touchée passe à la couleur suivante
  const START = 'rbykwkrbyk', NEXT = { r: 'b', b: 'y', y: 'k', k: 'w', w: 'r' };
  document.querySelectorAll('.hero .lt').forEach((l, i) => {
    l.dataset.c = START[i];
    l.addEventListener('click', () => { if (!on()) return; l.dataset.c = NEXT[l.dataset.c]; l.classList.add('tap'); setTimeout(() => l.classList.remove('tap'), 130); if (navigator.vibrate) navigator.vibrate(6); });
  });

  // les lignes ne tournent que si on les voit : jamais pendant une partie
  const playing = () => ['game', 'tv'].some(i => document.getElementById(i).classList.contains('active'));
  const sync = () => { if (!lines) return; (on() && !document.hidden && !still.matches && !playing()) ? lines.unpauseAnimations() : lines.pauseAnimations(); };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', sync); still.addEventListener('change', sync);

  // mise à jour toute seule : une appli rouverte depuis l'arrière-plan garde l'ancienne version, on la recharge depuis l'accueil
  const mine = (/app\.js\?v=([\w-]+)/.exec((document.querySelector('script[src*="js/app.js"]') || {}).src) || [])[1];
  let fresh = false, asked = 0;
  const apply = () => { if (fresh && document.getElementById('home').classList.contains('active') && !document.querySelector('dialog[open]') && !cur) { fresh = false; location.reload(); } };
  async function check() {
    if (!mine || mine === 'dev' || document.hidden || Date.now() - asked < 60000) return;
    asked = Date.now();
    try { const t = await (await fetch('index.html', { cache: 'no-store' })).text(), v = (/app\.js\?v=([\w-]+)/.exec(t) || [])[1]; if (v && v !== mine) { fresh = true; apply(); } } catch (e) { /* hors ligne */ }
  }
  document.addEventListener('visibilitychange', check); addEventListener('pageshow', check); addEventListener('focus', check);
  const seen = new MutationObserver(() => { sync(); apply(); });
  for (const i of ['home', 'game', 'tv']) seen.observe(document.getElementById(i), { attributes: true, attributeFilter: ['class'] });
  sync(); check();
})();
