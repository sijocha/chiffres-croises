/* Sensations au toucher : un bouton maintenu se remplit depuis le doigt, le fond répond, les lettres du titre changent de couleur. */
(() => {
  'use strict';
  const root = document.documentElement, on = () => root.dataset.theme === 'papier';
  const SEL = '.btn,.act,.pill,.chip,.iconbtn,.play,.me-chip,.me-stats,.mg,.botpick,.botcard,.bcard,.rkcard,.sdcard,.sel,.rules summary';
  const still = matchMedia('(prefers-reduced-motion: reduce)'), lines = document.getElementById('lines');
  let cur = null, t0 = 0, sx = 0, sy = 0;
  const drop = (el, wait) => { const f = () => el.classList.remove('press'); wait > 0 ? setTimeout(f, wait) : f(); };

  addEventListener('pointerdown', (e) => {
    if (!on() || e.button) return;
    const el = e.target.closest && e.target.closest(SEL);
    if (el && !el.disabled && !el.classList.contains('tile')) {
      const b = el.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
      el.style.setProperty('--px', x + 'px'); el.style.setProperty('--py', y + 'px');
      el.style.setProperty('--rm', Math.ceil(Math.hypot(Math.max(x, b.width - x), Math.max(y, b.height - y)) + 2) + 'px');
      if (cur && cur !== el) drop(cur, 0);
      cur = el; t0 = performance.now(); sx = e.clientX; sy = e.clientY; el.classList.add('press');
      return;
    }
    // le fond répond : un cercle et un point, dans une des couleurs
    if (still.matches || e.target.closest('button,a,input,select,textarea,.tile,.cell,.board,dialog,.hero,.pchip,summary')) return;
    const c = ['#cb2a2a', '#1f4dd8', '#eab30c'][Math.floor(Math.random() * 3)];
    for (const k of ['', ' dot']) { const r = document.createElement('i'); r.className = 'tap-ring' + k; r.style.cssText = 'left:' + e.clientX + 'px;top:' + e.clientY + 'px;--c:' + c; r.addEventListener('animationend', () => r.remove()); document.body.append(r); }
  }, true);
  // un défilement n'est pas un appui
  addEventListener('pointermove', (e) => { if (cur && Math.hypot(e.clientX - sx, e.clientY - sy) > 12) { drop(cur, 0); cur = null; } }, { capture: true, passive: true });
  const end = (e) => { if (!cur) return; drop(cur, e.type === 'pointerup' ? 230 - (performance.now() - t0) : 0); cur = null; };
  addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
  // petite vibration quand le bouton est plein
  addEventListener('transitionend', (e) => { if (e.propertyName === '--r' && e.target === cur && navigator.vibrate) navigator.vibrate(9); }, true);
  addEventListener('contextmenu', (e) => { if (on() && e.target.closest && e.target.closest(SEL)) e.preventDefault(); });

  // titre : chaque lettre touchée passe à la couleur suivante
  const START = 'rbykwkrbyk', NEXT = { r: 'b', b: 'y', y: 'k', k: 'w', w: 'r' };
  document.querySelectorAll('.hero .lt').forEach((l, i) => {
    l.dataset.c = START[i];
    l.addEventListener('click', () => { if (!on()) return; l.dataset.c = NEXT[l.dataset.c]; l.classList.add('tap'); setTimeout(() => l.classList.remove('tap'), 130); if (navigator.vibrate) navigator.vibrate(6); });
  });

  // les lignes ne tournent que si on les voit
  const sync = () => { if (!lines) return; (on() && !document.hidden && !still.matches) ? lines.unpauseAnimations() : lines.pauseAnimations(); };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', sync); still.addEventListener('change', sync); sync();
})();
