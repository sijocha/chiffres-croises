/* Thème Dieter : une interface élastique.
   Chaque touche est un contour de points reliés par des ressorts. Le doigt qui appuie la pince et l'étire, un geste brusque
   passe comme un courant d'air sur toutes les touches voisines, un défilement rapide les creuse, le téléphone secoué les agite.
   Secoué franchement, tout le menu se décroche et tombe. */
(() => {
  'use strict';
  const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)'), NS = 'http://www.w3.org/2000/svg';
  const on = () => root.dataset.theme === 'dieter' && !still.matches && !root.classList.contains('tv');
  const SEL = '.btn,.act,.pill,.chip:not(.seg>.chip),.iconbtn,.play,.me-row,.me-stats,.mg,.botpick,.botcard,.bcard,.rkcard,.sdcard,.qr-card,.hero,.lt,.pchip,.tcard';
  const K = 235, D = 8.2, K2 = 640, MAX = 58;                       // rappel, amorti, cohésion entre voisins, étirement maximal (px)
  const bodies = new Map(); let raf = 0, last = 0, uid = 0;
  const P = { x: 0, y: 0, vx: 0, vy: 0, t: 0, el: null, x0: 0, y0: 0 };                 // doigt
  const S = { v: 0, el: null, top: 0, t: 0 };                                          // défilement
  const M = { x: 0, y: 0, gx: 0, gy: 1 };                                              // accéléromètre
  const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

  // ---------- contour au repos : un rectangle arrondi, avec sa tangente en chaque point ----------
  function outline(w, h, r, q) {
    const p = [], hw = w / 2 - q, hh = h / 2 - q; r = Math.max(2, Math.min(r - q, hw, hh));
    const arc = (cx, cy, a) => { for (let k = 0; k <= 4; k++) { const t = (a + k * 22.5) * Math.PI / 180; p.push({ x: cx + r * Math.cos(t), y: cy + r * Math.sin(t), tx: -Math.sin(t), ty: Math.cos(t) }); } };
    const edge = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.min(9, Math.round(L / 40)); for (let k = 1; k <= n; k++) p.push({ x: x0 + (x1 - x0) * k / (n + 1), y: y0 + (y1 - y0) * k / (n + 1), tx: (x1 - x0) / L, ty: (y1 - y0) / L }); };
    const a = hw - r, b = hh - r;
    edge(-a, -hh, a, -hh); arc(a, -b, -90); edge(hw, -b, hw, b); arc(a, b, 0); edge(a, hh, -a, hh); arc(-a, b, 90); edge(-hw, b, -hw, -b); arc(-a, -b, 180);
    // deux points confondus (bord de longueur nulle) : on n'en garde qu'un
    return p.filter((c, i) => { const n = p[(i + 1) % p.length]; return Math.hypot(n.x - c.x, n.y - c.y) > .3; });
  }
  function wake(el, rect) {
    let b = bodies.get(el); if (b) return b;
    if (el.closest('.spilling')) return null;
    const w = el.offsetWidth, h = el.offsetHeight; if (w < 18 || h < 18) return null;
    const cs = getComputedStyle(el), rc = rect || el.getBoundingClientRect(), q = (parseFloat(cs.getPropertyValue('--rw')) || 0) / 2;
    const pts = outline(w, h, parseFloat(cs.borderTopLeftRadius) || 0, q), N = pts.length;
    let sxx = 0, syy = 0; for (const p of pts) { sxx += p.x * p.x; syy += p.y * p.y; }
    const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path'); svg.setAttribute('class', 'wbody'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('class', 'wb'); svg.append(path);
    const sc = el.closest('.home-wrap,.setup-body,.lobby-body,.sheet-body');
    b = { el, w, h, pts, N, u: new Float32Array(N * 4), seg: pts.map((p, i) => { const n = pts[(i + 1) % N]; return Math.hypot(n.x - p.x, n.y - p.y); }), sxx, syy, svg, path, cx: rc.left + rc.width / 2, cy: rc.top + rc.height / 2, sc, st: sc ? sc.scrollTop : 0, calm: 0, soft: el.matches('.lt') ? .7 : el.matches('.hero') ? .55 : 1 };
    // posé dans un cadre (Stats dans la carte du joueur) : il se tord sans jamais en sortir
    const fr = el.parentElement.matches('.me-row') && el.parentElement; if (fr) b.lim = [4 - el.offsetLeft - w / 2, 4 - el.offsetTop - h / 2, fr.clientWidth - 4 - el.offsetLeft - w / 2, fr.clientHeight - 4 - el.offsetTop - h / 2];
    if (cs.position === 'static') el.classList.add('wp-rel');
    el.prepend(svg); draw(b); el.classList.add('wp'); bodies.set(el, b); run(); return b;
  }
  function sleep(b) { bodies.delete(b.el); b.svg.remove(); b.el.classList.remove('wp', 'wp-rel'); b.el.style.transform = ''; }
  function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }

  function step(b, dt) {
    const { pts, u, N } = b, oy = b.sc ? b.st - b.sc.scrollTop : 0, cx = b.cx, cy = b.cy + oy;
    const sp = Math.hypot(P.vx, P.vy), gust = ease(420, 2300, sp) * 4.7 * b.soft, held = P.el === b.el;
    const mm = Math.hypot(M.x, M.y), sc = S.el && S.el === b.sc ? S.v * 2.3 * ease(500, 1800, Math.abs(S.v)) * b.soft : 0;
    // étirement caoutchouc : plus on tire, moins ça suit
    let dx = 0, dy = 0, sg = 1; if (held) { const X = P.x - P.x0, Y = P.y - P.y0, m = Math.hypot(X, Y) || 1, l = 58 * (1 - Math.exp(-m / 80)); dx = X / m * l; dy = Y / m * l; sg = Math.max(44, b.w * .3); }
    const F = b.f || (b.f = new Float32Array(N * 2));
    for (let i = 0; i < N; i++) {
      const p = pts[i], j = i * 4, l = ((i + N - 1) % N) * 4, n = ((i + 1) % N) * 4, x = cx + p.x, y = cy + p.y;
      let ax = -K * u[j] - D * u[j + 2] + K2 * ((u[l] + u[n]) / 2 - u[j]), ay = -K * u[j + 1] - D * u[j + 3] + K2 * ((u[l + 1] + u[n + 1]) / 2 - u[j + 1]);
      if (gust > .01) { const ex = x - P.x, ey = y - P.y, w = Math.exp(-(ex * ex + ey * ey) / 26000) * gust; ax += P.vx * w; ay += P.vy * w; }
      if (held) {
        const ex = P.x0 + (P.x - P.x0) * .35 - x, ey = P.y0 + (P.y - P.y0) * .35 - y, d2 = ex * ex + ey * ey, w = Math.exp(-d2 / (2 * sg * sg)), d = Math.sqrt(d2) + 16;
        ax += w * (620 * (dx - u[j]) + 3700 * ex / d); ay += w * (620 * (dy - u[j + 1]) + 3700 * ey / d);
      }
      if (sc) ay += sc * (.12 + 1.1 * Math.min(1, Math.abs(x - P.x) / innerWidth));
      if (mm > 2) { const w = 210 * b.soft * (.55 + .9 * Math.abs(p.x) / (b.w / 2) * (p.y < 0 ? 1 : .55)); ax += M.x * w; ay += M.y * w; }
      F[i * 2] = ax; F[i * 2 + 1] = ay;
    }
    let mv = 0;
    for (let i = 0; i < N; i++) {
      const j = i * 4; u[j + 2] += F[i * 2] * dt; u[j + 3] += F[i * 2 + 1] * dt; u[j] += u[j + 2] * dt; u[j + 1] += u[j + 3] * dt;
      const m = Math.hypot(u[j], u[j + 1]); if (m > MAX) { u[j] *= MAX / m; u[j + 1] *= MAX / m; u[j + 2] *= .5; u[j + 3] *= .5; }
      if (b.lim) { const p = pts[i], L = b.lim; for (const [o, c, lo, hi] of [[0, p.x, L[0], L[2]], [1, p.y, L[1], L[3]]]) { const q = Math.max(lo, Math.min(hi, c + u[j + o])) - c; if (q !== u[j + o]) { u[j + o] = q; u[j + o + 2] *= -.2; } } }
      mv = Math.max(mv, m * 8 + Math.abs(u[j + 2]) + Math.abs(u[j + 3]));
    }
    return mv;
  }
  function draw(b) {
    const { pts, u, N, seg } = b; let tx = 0, ty = 0, xx = 0, xy = 0, yx = 0, yy = 0;
    for (let i = 0; i < N; i++) { const j = i * 4, p = pts[i]; tx += u[j]; ty += u[j + 1]; xx += u[j] * p.x; xy += u[j] * p.y; yx += u[j + 1] * p.x; yy += u[j + 1] * p.y; }
    tx /= N; ty /= N; const a = 1 + xx / b.sxx, c = xy / b.syy, e = yx / b.sxx, d = 1 + yy / b.syy, det = a * d - c * e || 1;
    // le contenu suit la déformation d'ensemble ; le tracé garde ce qui reste, les bords qui ploient
    b.el.style.transform = `matrix(${a.toFixed(4)},${e.toFixed(4)},${c.toFixed(4)},${d.toFixed(4)},${tx.toFixed(2)},${ty.toFixed(2)})`;
    const ix = (x, y) => (d * x - c * y) / det, iy = (x, y) => (a * y - e * x) / det, hw = b.w / 2, hh = b.h / 2, Q = b.q || (b.q = new Float32Array(N * 4));
    for (let i = 0; i < N; i++) {
      const j = i * 4, l = (i + N - 1) % N, n = (i + 1) % N, p = pts[i], X = p.x + u[j] - tx, Y = p.y + u[j + 1] - ty, L = seg[l] + seg[i];
      let gx = p.tx + (u[n * 4] - u[l * 4]) / L, gy = p.ty + (u[n * 4 + 1] - u[l * 4 + 1]) / L;
      if (b.lim && (p.x + u[j] <= b.lim[0] + .5 || p.x + u[j] >= b.lim[2] - .5)) gx = 0; if (b.lim && (p.y + u[j + 1] <= b.lim[1] + .5 || p.y + u[j + 1] >= b.lim[3] - .5)) gy = 0;   // collé au cadre : le bord reste droit
      Q[j] = ix(X, Y) + hw; Q[j + 1] = iy(X, Y) + hh; Q[j + 2] = ix(gx, gy); Q[j + 3] = iy(gx, gy);
    }
    let s = 'M' + Q[0].toFixed(1) + ' ' + Q[1].toFixed(1);
    for (let i = 0; i < N; i++) { const j = i * 4, n = ((i + 1) % N) * 4, k = seg[i] / 3; s += 'C' + (Q[j] + Q[j + 2] * k).toFixed(1) + ' ' + (Q[j + 1] + Q[j + 3] * k).toFixed(1) + ' ' + (Q[n] - Q[n + 2] * k).toFixed(1) + ' ' + (Q[n + 1] - Q[n + 3] * k).toFixed(1) + ' ' + Q[n].toFixed(1) + ' ' + Q[n + 1].toFixed(1); }
    b.path.setAttribute('d', s + 'Z');
    // remplissage depuis le doigt (js/touch.js), coupé au même contour
    const r = parseFloat(b.el.style.getPropertyValue('--r')) || 0;
    if (r > 0 && !b.dot) { const id = 'wc' + (++uid); b.clip = document.createElementNS(NS, 'clipPath'); b.clip.id = id; b.cp = document.createElementNS(NS, 'path'); b.clip.append(b.cp); const g = document.createElementNS(NS, 'g'); g.setAttribute('clip-path', `url(#${id})`); b.dot = document.createElementNS(NS, 'circle'); g.append(b.dot); b.svg.append(b.clip, g); }
    if (b.dot) { b.cp.setAttribute('d', s + 'Z'); b.dot.setAttribute('cx', parseFloat(b.el.style.getPropertyValue('--px')) || 0); b.dot.setAttribute('cy', parseFloat(b.el.style.getPropertyValue('--py')) || 0); b.dot.setAttribute('r', r); }
  }
  function tick(now) {
    raf = 0; const dt = Math.min(.032, Math.max(.004, (now - last) / 1000)); last = now;
    if (!on()) { for (const b of [...bodies.values()]) sleep(b); return; }
    if (now - P.t > 40) { P.vx *= .7; P.vy *= .7; } if (now - S.t > 50) S.v *= .75; 
    for (const b of [...bodies.values()]) {
      if (!b.el.isConnected || !b.el.offsetWidth) { sleep(b); continue; }
      if (!b.svg.isConnected) b.el.prepend(b.svg);
      step(b, dt / 2); const mv = step(b, dt / 2); draw(b);
      if (mv < 5 && P.el !== b.el && !(parseFloat(b.el.style.getPropertyValue('--r')) > 0)) { if (++b.calm > 5) sleep(b); } else b.calm = 0;
    }
    M.x *= .86; M.y *= .86;
    if (bodies.size) raf = requestAnimationFrame(tick);
  }

  // ---------- qui réagit : les éléments visibles de l'écran ou de la fenêtre au premier plan ----------
  let list = [], listT = 0;
  function visible() {
    const now = performance.now(); if (now - listT < 260) return list; listT = now;
    const top = [...document.querySelectorAll('dialog[open]')].pop() || document.querySelector('.screen.active'); if (!top) return list = [];
    return list = [...top.querySelectorAll(SEL)].filter(e => !bodies.has(e)).map(e => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.bottom > -40 && r.top < innerHeight + 40);
  }
  const gap = (r, x, y) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
  function wakeNear(x, y, d) { for (const [e, r] of visible()) if (gap(r, x, y) < d) wake(e, r); }

  addEventListener('pointerdown', (e) => {
    if (!on() || !e.isPrimary || spilled) return;
    Object.assign(P, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, vx: 0, vy: 0, t: performance.now(), el: null }); listT = 0;
    const el = e.target.closest && e.target.closest('.lt,.me-stats,' + SEL); if (!el || el.disabled) return;
    P.el = el; wake(el); askMotion();
  }, { capture: true, passive: true });
  addEventListener('pointermove', (e) => {
    if (!on() || !e.isPrimary || spilled) return;
    const now = performance.now(), dt = Math.max(6, now - P.t) / 1000;
    if (now - P.t < 120) { P.vx = P.vx * .5 + (e.clientX - P.x) / dt * .5; P.vy = P.vy * .5 + (e.clientY - P.y) / dt * .5; }
    P.x = e.clientX; P.y = e.clientY; P.t = now;
    if (e.pointerType === 'mouse' && !e.buttons) { P.x0 = P.x; P.y0 = P.y; }
    if (Math.hypot(P.vx, P.vy) > 450) { wakeNear(P.x, P.y, 230); run(); }
  }, { capture: true, passive: true });
  // pendant un défilement natif, le navigateur n'envoie plus de pointermove : on garde la position par touchmove
  addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t && on()) { P.x = t.clientX; P.y = t.clientY; } }, { capture: true, passive: true });
  const drop = () => { P.el = null; if (bodies.size) run(); };
  for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, drop, true);
  addEventListener('scroll', (e) => {
    const s = e.target; if (!on() || spilled || !s.classList || !s.matches('.home-wrap,.setup-body,.lobby-body,.sheet-body')) return;
    const now = performance.now(), dt = Math.max(6, now - S.t) / 1000;
    if (S.el === s && now - S.t < 120) S.v = S.v * .55 + (s.scrollTop - S.top) / dt * .45; else S.v = 0;
    S.el = s; S.top = s.scrollTop; S.t = now; if (P.el && Math.abs(S.v) > 200) P.el = null;
    if (Math.abs(S.v) > 650) { for (const [el, r] of visible()) if (s.contains(el)) wake(el, el.getBoundingClientRect()); run(); }
  }, { capture: true, passive: true });
  addEventListener('resize', () => { for (const b of [...bodies.values()]) sleep(b); });

  // ---------- accéléromètre ----------
  const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let asked = false, hits = [], quiet = 0, grav = [0, 0, 0];
  function askMotion() {                                            // iPhone : autorisation à demander sur un vrai toucher
    if (asked || typeof DeviceMotionEvent === 'undefined' || !DeviceMotionEvent.requestPermission) return;
    addEventListener('click', function one() { removeEventListener('click', one, true); if (asked) return; asked = true; DeviceMotionEvent.requestPermission().catch(() => {}); }, true);
  }
  function onMotion(e) {
    if (!on() || document.hidden) return;
    const g = e.accelerationIncludingGravity || {}, sg = iOS ? -1 : 1; let a = e.acceleration;
    if (g.x != null) { for (const [i, k] of ['x', 'y', 'z'].entries()) grav[i] = grav[i] * .85 + g[k] * .15; const gx = -grav[0] * sg, gy = grav[1] * sg, m = Math.hypot(gx, gy); if (m > 3) { M.gx = gx / m; M.gy = gy / m; } }
    if (!a || a.x == null) { if (g.x == null) return; a = { x: g.x - grav[0], y: g.y - grav[1], z: g.z - grav[2] }; }
    jolt(-a.x * sg, a.y * sg, a.z || 0);
  }
  // ax, ay : accélération dans le repère de l'écran (m/s²)
  function jolt(ax, ay, az) {
    const m = Math.hypot(ax, ay, az), now = performance.now(); if (now < quiet) return;
    if (Math.hypot(ax, ay) > 3 && !spilled) { M.x = Math.max(-26, Math.min(26, ax)); M.y = Math.max(-26, Math.min(26, ay)); for (const [e, r] of visible()) wake(e, r); run(); }
    // trois secousses franches, de sens opposés, en moins d'une seconde
    if (m > 15) { const h = hits[hits.length - 1]; if (!h || (now - h.t > 60 && h.x * ax + h.y * ay + h.z * az < 0)) hits.push({ t: now, x: ax, y: ay, z: az }); }
    hits = hits.filter(h => now - h.t < 950);
    if (hits.length >= 3) { hits = []; quiet = now + 1300; spilled ? restore() : spill(ax); }
  }
  addEventListener('devicemotion', onMotion);

  // ---------- secoué : tout se décroche ----------
  let spilled = null, box = null;
  const PIECES = { home: '.lt,.hero,#btnResume,.mg,.me-row,.menu .btn,.lbl,.home-foot .pill', setup: '.bar>*,.field>label,.prow,.setup-body .btn,.chip,.hint,.bcard,.opts,.setup-foot .btn' };
  const tock = (v, p) => { if (window.ccClack) window.ccClack(v, p); };
  function spill(side) {
    const scr = document.querySelector('.screen.active'); if (!scr || !PIECES[scr.id] || document.querySelector('dialog[open]') || document.getElementById('splash')) return;
    for (const b of [...bodies.values()]) sleep(b); P.el = null;
    const W = innerWidth, H = innerHeight, all = [...scr.querySelectorAll(PIECES[scr.id])].filter(e => e.offsetWidth);
    spilled = { scr, L: [], raf: 0, last: performance.now(), t0: performance.now(), empty: false };
    document.body.classList.add('spilled'); if (navigator.vibrate) navigator.vibrate([18, 40, 26]);
    for (const e of all) {
      const r = e.getBoundingClientRect(), inHero = e.classList.contains('lt'); e.classList.add('spilling');
      if (r.bottom < 0 || r.top > H) { e.style.opacity = 0; spilled.L.push({ e, off: true, x: 0, y: 0, a: 0 }); continue; }
      // le bas lâche en premier ; la boîte du titre attend que ses lettres soient parties
      const wait = (e.matches('.hero') ? 620 : inHero ? 160 + Math.random() * 260 : (1 - r.top / H) * 330 + Math.random() * 170);
      spilled.L.push({ e, x: 0, y: 0, a: 0, vx: (Math.random() - .5) * 420 + Math.sign(side || 1) * 110, vy: -160 - Math.random() * 330, va: (Math.random() - .5) * (r.width > 200 ? 2.2 : 7), l: r.left, t: r.top, w: r.width, h: r.height, wait, s: 1 });
    }
    spilled.raf = requestAnimationFrame(fall);
  }
  let tockT = 0;
  function fall(now) {
    const Z = spilled; if (!Z) return; if (!Z.scr.classList.contains('active') || !on()) { clear(); return; }
    const dt = Math.min(.034, (now - Z.last) / 1000), T = now - Z.t0, W = innerWidth, H = innerHeight; Z.last = now; let left = 0;
    for (const o of Z.L) {
      if (o.off) continue; left++;
      if (T < o.wait) { const k = Math.min(1, T / 200) * 3.4; o.e.style.transform = `translate(${(Math.random() - .5) * k}px,${(Math.random() - .5) * k}px) rotate(${(Math.random() - .5) * k * .25}deg)`; continue; }
      if (!o.go) { o.go = true; if (now - tockT > 45) { tockT = now; tock(.5, .8 + Math.random() * .5); } }
      o.vx += M.gx * 2700 * dt; o.vy += M.gy * 2700 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.a += o.va * dt;
      const cx = o.l + o.w / 2 + o.x, cy = o.t + o.h / 2 + o.y, half = Math.min(o.w, 90) / 2;
      if (Math.abs(M.gx) < .75 && ((cx < half && o.vx < 0) || (cx > W - half && o.vx > 0))) { o.vx *= -.42; o.va = -o.va * .6 + (Math.random() - .5) * 3; if (now - tockT > 60) { tockT = now; tock(.35, .7 + Math.random() * .6); } }
      o.e.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) rotate(${o.a.toFixed(3)}rad)`;
      const R = Math.hypot(o.w, o.h) / 2 + 20; if (cy > H + R || cy < -R - 500 || cx < -R || cx > W + R) { o.off = true; o.e.style.opacity = 0; }
    }
    if (left && T < 5000) Z.raf = requestAnimationFrame(fall); else empty();
  }
  function empty() {
    const Z = spilled; Z.empty = true; for (const o of Z.L) o.e.style.opacity = 0;
    if (!box) { box = document.createElement('div'); box.id = 'spill'; box.innerHTML = '<i class="grille"></i><button aria-label="Tout remettre en place"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.500 11.500 12 5l6.500 6.500"/></svg></button><p>Touchez, ou secouez encore,<br>pour tout remettre en place</p>'; document.body.append(box); box.querySelector('button').onclick = restore; }
    box.classList.add('on'); void box.offsetWidth; box.classList.add('in'); tock(.8, .7);
  }
  function restore() {
    const Z = spilled; if (!Z || !Z.empty || Z.back) return; Z.back = true; Z.last = performance.now(); Z.t0 = Z.last;
    box.classList.remove('in'); setTimeout(() => box.classList.remove('on'), 420);
    const H = innerHeight; let n = 0;
    for (const o of Z.L) {
      if (o.l === undefined) { o.done = true; o.e.style.transform = ''; o.e.style.transition = 'opacity .5s .6s'; o.e.style.opacity = ''; continue; }
      const hero = o.e.matches('.hero'); Object.assign(o, { x: (Math.random() - .5) * 160, y: -(o.t + o.h + 60 + Math.random() * 180), a: (Math.random() - .5) * (o.w > 200 ? .5 : 2.4), vx: 0, vy: 900, va: 0, wait: hero ? 0 : 90 + n++ * 34, off: false, done: false, hit: false });
      o.e.style.transform = `translate(0,${-H * 2}px)`; o.e.style.opacity = '';
    }
    requestAnimationFrame(rise);
  }
  function rise(now) {
    const Z = spilled; if (!Z) return; if (!Z.scr.classList.contains('active') || !on()) { clear(); return; }
    const dt = Math.min(.03, (now - Z.last) / 1000) / 2, T = now - Z.t0; Z.last = now; let left = 0;
    for (const o of Z.L) {
      if (o.done) continue; left++; if (T < o.wait) continue;
      for (let q = 0; q < 2; q++) for (const [p, v, k, d] of [['x', 'vx', 190, 19], ['y', 'vy', 210, 17], ['a', 'va', 170, 17]]) { o[v] += (-k * o[p] - d * o[v]) * dt; o[p] += o[v] * dt; }
      if (!o.hit && o.y > -6) { o.hit = true; if (now - tockT > 38) { tockT = now; tock(.65, .85 + Math.random() * .4); } if (navigator.vibrate && o.w > 200) navigator.vibrate(6); }
      if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.a) * 40 < .5 && Math.abs(o.vx) + Math.abs(o.vy) < 12) { o.done = true; o.e.style.transform = ''; } else o.e.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) rotate(${o.a.toFixed(3)}rad)`;
    }
    if (left && T < 6000) requestAnimationFrame(rise); else clear();
  }
  function clear() {
    const Z = spilled; if (!Z) return; spilled = null; cancelAnimationFrame(Z.raf); document.body.classList.remove('spilled'); quiet = performance.now() + 700;
    for (const o of Z.L) { o.e.classList.remove('spilling'); o.e.style.transform = o.e.style.opacity = o.e.style.transition = ''; }
    if (box) box.classList.remove('in', 'on');
  }
  new MutationObserver(() => { if (!on()) { clear(); for (const b of [...bodies.values()]) sleep(b); } }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.ccWarp = { jolt, spill, restore, get state() { return { n: bodies.size, spilled: !!spilled, empty: !!(spilled && spilled.empty) }; } };
})();
