/* Sensations au toucher : un bouton maintenu se remplit depuis le doigt et le suit ; les lettres du titre changent de couleur. */
(() => {
  'use strict';
  const root = document.documentElement, on = () => ['papier', 'vice', 'aube', 'dieter'].includes(root.dataset.theme);
  const SEL = '.btn,.act,.pill,.chip,.iconbtn,.play,.me-chip,.me-stats,.mg,.botpick,.botcard,.bcard,.rkcard,.sdcard,.rm,.qr-card,.sel,.rules summary';
  // boutons qui font avancer : l'action part quand le bouton est plein, pas quand le doigt se lève
  const GO = '#home .btn.big,#btnStart,#btnLaunch,#btnReady,.play,.mg-open,dialog .btn.primary';
  const LIFT = /partager|copier|envoyer|abandonner|effacer/i;      // ceux-là attendent toujours le doigt levé
  const GLIDE = '.botcard';                                        // listes où l'appui passe d'une case à l'autre
  const FULL = 520, QUICK = 170, EMPTY = 260;                      // durées : appui tenu, appui bref, vidage
  const still = matchMedia('(prefers-reduced-motion: reduce)'), lines = document.getElementById('lines');
  const buzz = (n) => { if (navigator.vibrate) navigator.vibrate(n); };

  // ---------- remplissages : calculés image par image, le centre suit donc le doigt à tout moment ----------
  const fills = new Map(); let raf = 0, last = 0;
  const ease = (p) => 1 - Math.pow(1 - p, 2.2), inv = (r) => 1 - Math.pow(1 - Math.min(1, r), 1 / 2.2);
  function fillOf(el) { let f = fills.get(el); if (!f) { f = { el, x: 0, y: 0, p: 0, r: 0, dir: 0, dur: FULL, full: null }; fills.set(el, f); } return f; }
  function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    const dt = Math.min(48, Math.max(0, now - last)); last = now; raf = 0;
    for (const f of [...fills.values()]) {
      const w = f.el.offsetWidth, h = f.el.offsetHeight;
      if (!f.el.isConnected || !w) { fills.delete(f.el); f.el.classList.remove('press'); f.el.style.removeProperty('--r'); const g = f.full; f.full = null; if (g && f.dir > 0 && f.p > 0) g(); continue; }
      const max = Math.hypot(Math.max(f.x, w - f.x), Math.max(f.y, h - f.y)) + 2;
      if (f.dir > 0) { const was = f.p; f.p = Math.min(1, f.p + dt / f.dur); f.r = ease(f.p); if (f.p === 1 && was < 1 && f.full) { const g = f.full; f.full = null; requestAnimationFrame(g); } }
      else { f.r = Math.max(0, f.r - dt / EMPTY); f.p = inv(f.r); if (!f.r) { fills.delete(f.el); f.el.style.removeProperty('--r'); f.el.classList.remove('press'); continue; } if (f.r < .55) f.el.classList.remove('press'); }
      f.el.style.setProperty('--px', f.x + 'px'); f.el.style.setProperty('--py', f.y + 'px'); f.el.style.setProperty('--r', (f.r * max).toFixed(1) + 'px');
    }
    if ([...fills.values()].some(f => f.dir < 0 || f.p < 1 || f.moved)) { for (const f of fills.values()) f.moved = false; raf = requestAnimationFrame(tick); }
  }
  function grow(f, dur, full) { f.dir = 1; f.dur = dur; if (full !== undefined) f.full = full; f.el.classList.add('press'); start(); }
  function empty(f) { f.dir = -1; f.full = null; start(); }

  // ---------- plateau agrandi au centre de l'écran ----------
  let peek = null;
  function openPeek(card) {
    closePeek(); const src = card.querySelector('canvas'); if (!src || !window.ccPreview) return;
    const b = card.getBoundingClientRect(), cv = document.createElement('canvas'); cv.width = cv.height = Math.min(1000, Math.round(innerWidth * .86 * (devicePixelRatio || 1)));
    window.ccPreview(cv, card.dataset.board);
    const box = document.createElement('div'); box.className = 'peek'; const inner = document.createElement('div'), t = document.createElement('b'), d = document.createElement('span');
    t.textContent = card.dataset.name; d.textContent = card.querySelector('small').textContent; inner.append(cv, t, d); box.append(inner); document.body.append(box);
    const c = inner.getBoundingClientRect();
    inner.style.setProperty('--fx', (b.left + b.width / 2 - c.left - c.width / 2) + 'px'); inner.style.setProperty('--fy', (b.top + b.height / 2 - c.top - c.height / 2) + 'px'); inner.style.setProperty('--fs', b.width / c.width);
    peek = box; void box.offsetWidth; box.classList.add('open'); buzz(12);
  }
  function closePeek() { const b = peek; if (!b) return; peek = null; b.classList.remove('open'); setTimeout(() => b.remove(), 320); }

  // ---------- le doigt ----------
  let g = null;                                                   // geste en cours
  const inside = (el, X, Y) => { const b = el.getBoundingClientRect(); return X >= b.left - 6 && X <= b.right + 6 && Y >= b.top - 6 && Y <= b.bottom + 6; };
  const place = (f, X, Y) => { const b = f.el.getBoundingClientRect(); f.x = X - b.left; f.y = Y - b.top; f.moved = true; start(); };
  let mute = null, muteT = 0, lastClick = 0;
  const act = (el, from) => { if (!el.isConnected || el.disabled) return; (from && from.isConnected && el.contains(from) && from.click ? from : el).click(); };

  function onFull() {                                             // le bouton vient de se remplir
    if (!g) return; const o = g; buzz(9);
    if (o.go) { o.spent = true; act(o.el, o.go); setTimeout(() => { const f = fills.get(o.el); if (f) empty(f); }, 90); }
    else if (o.el.matches('.bcard')) openPeek(o.el);
  }
  addEventListener('pointerdown', (e) => {
    if (g && e.pointerId !== g.id) { const f = fills.get(g.el); if (f && !g.spent) empty(f); closePeek(); g.dead = true; return; }   // deuxième doigt
    if (!on() || e.button || !e.isPrimary) return;
    const el = e.target.closest && e.target.closest(SEL);
    if (!el || el.disabled || el.classList.contains('tile') || e.target.closest('.mg-x')) return;
    const go = e.target.closest(GO), lift = !go || LIFT.test(go.textContent) || go.id === 'chatSendBtn';
    g = { el, from: e.target, go: lift ? null : go, id: e.pointerId, t: performance.now(), x: e.clientX, y: e.clientY, ly: e.clientY, lt: 0, vy: 0, moved: false, scroll: null, spent: false, dead: false };
    const f = fillOf(el); place(f, e.clientX, e.clientY); grow(f, FULL, onFull);
  }, true);
  addEventListener('pointermove', (e) => {
    if (!g || e.pointerId !== g.id || g.dead || g.spent) return;
    if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 8) g.moved = true;
    if (g.scroll) return;
    const f = fillOf(g.el);
    if (inside(g.el, e.clientX, e.clientY)) { place(f, e.clientX, e.clientY); if (f.dir <= 0) grow(f, FULL, onFull); }
    else {
      if (f.dir > 0) { empty(f); closePeek(); }
      // le doigt glisse sur une autre case de la même liste : elle prend le relais
      const over = g.el.matches(GLIDE) && document.elementFromPoint(e.clientX, e.clientY), next = over && over.closest(GLIDE);
      if (next && next !== g.el && !next.disabled && next.parentElement === g.el.parentElement) { g.el = g.from = next; const n = fillOf(next); place(n, e.clientX, e.clientY); grow(n, FULL, onFull); buzz(5); }
    }
  }, { capture: true, passive: true });

  // Un coup de doigt vertical et rapide fait défiler la page. Sinon le doigt garde le bouton ;
  // s'il en sort vers le haut ou le bas, c'est nous qui faisons défiler, pour ne jamais rester coincé.
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) { if (e.cancelable) e.preventDefault(); return; }
    if (!g || g.dead || !e.cancelable) return;
    const t = e.touches[0], dx = Math.abs(t.clientX - g.x), dy = Math.abs(t.clientY - g.y), now = performance.now();
    if (!g.locked) { if (dy > dx * 1.3 && dy > 5 && now - g.t < 110) return; g.locked = true; }
    e.preventDefault();
    if (g.spent || peek || g.el.matches(GLIDE)) return;
    if (!g.scroll && dy > dx && !inside(g.el, t.clientX, t.clientY)) { g.scroll = g.el.closest('.scroll,.home-wrap,.sheet-body,.setup-body,.lobby-body') || {}; g.ly = t.clientY; }
    if (g.scroll) { const d = g.ly - t.clientY; g.scroll.scrollTop += d; g.vy = .7 * (d / Math.max(1, now - g.lt)) + .3 * g.vy; }
    g.ly = t.clientY; g.lt = now;
  }, { passive: false });
  for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, (e) => e.preventDefault(), { passive: false });

  addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    if (mute && performance.now() - muteT < 450 && mute.contains(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    lastClick = performance.now();
  }, true);
  addEventListener('pointerup', (e) => {
    if (!g || e.pointerId !== g.id) return;
    const o = g, t = performance.now(), dur = t - o.t, f = fills.get(o.el); g = null; closePeek();
    if (o.spent) { mute = o.el; muteT = t; setTimeout(() => dispatchEvent(new Event('click')), 0); return; }   // laisse l'appli reprendre le plein écran
    if (o.scroll) { let v = o.vy * 16; if (t - o.lt < 60) (function glide() { if (Math.abs(v) < .4 || g) return; o.scroll.scrollTop += v; v *= .95; requestAnimationFrame(glide); })(); }
    if (o.dead || !f || f.dir <= 0 || !inside(o.el, e.clientX, e.clientY)) { if (f) empty(f); if (o.go) { mute = o.el; muteT = t; } return; }
    if (o.go) {                                                   // appui bref : on finit vite de remplir, puis on valide
      mute = o.el; muteT = t; grow(f, QUICK, () => { buzz(9); act(o.el, o.go); setTimeout(() => empty(f), 90); });
      if (f.p === 1) { const k = f.full; f.full = null; k(); }
      return;
    }
    if (f.p < .45) { grow(f, QUICK, null); setTimeout(() => { if (!g || g.el !== o.el) empty(f); }, 170); } else empty(f);
    // après un appui long ou un doigt qui a glissé, le navigateur n'envoie plus de clic : on le fait nous-mêmes
    if (e.pointerType !== 'mouse' && (o.moved || dur > 350)) setTimeout(() => { if (lastClick >= t) return; mute = o.el; muteT = performance.now(); act(o.el, o.from); }, 70);
  }, true);
  addEventListener('pointercancel', (e) => { if (g && e.pointerId === g.id) { const f = fills.get(g.el); if (f) empty(f); closePeek(); g = null; } }, true);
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
  const playing = () => document.getElementById('game').classList.contains('active');
  const sync = () => { if (!lines) return; (on() && !['aube', 'dieter'].includes(root.dataset.theme) && !document.hidden && !still.matches && !playing()) ? lines.unpauseAnimations() : lines.pauseAnimations(); };
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  document.addEventListener('visibilitychange', sync); still.addEventListener('change', sync);

  // mise à jour toute seule : une appli rouverte depuis l'arrière-plan garde l'ancienne version, on la recharge depuis l'accueil
  const mine = (/app\.js\?v=([\w-]+)/.exec((document.querySelector('script[src*="js/app.js"]') || {}).src) || [])[1];
  let fresh = false, asked = 0;
  const apply = () => { if (fresh && document.getElementById('home').classList.contains('active') && !document.querySelector('dialog[open],#splash,body.spilled') && !g) { fresh = false; location.reload(); } };
  async function check() {
    if (!mine || mine === 'dev' || document.hidden || Date.now() - asked < 60000) return;
    asked = Date.now();
    try { const t = await (await fetch('index.html', { cache: 'no-store' })).text(), v = (/app\.js\?v=([\w-]+)/.exec(t) || [])[1]; if (v && v !== mine) { fresh = true; apply(); } } catch (e) { /* hors ligne */ }
  }
  document.addEventListener('visibilitychange', check); addEventListener('pageshow', check); addEventListener('focus', check);
  const seen = new MutationObserver(() => { sync(); apply(); });
  for (const i of ['home', 'game', 'tv']) seen.observe(document.getElementById(i), { attributes: true, attributeFilter: ['class'] });
  addEventListener('splashend', apply);
  sync(); check();
})();
