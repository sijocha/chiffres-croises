/* Ouverture : trois lignes se croisent et déposent les jetons du titre, qui rejoignent leur place pendant que l'accueil se monte.
   Une seule fois par lancement ; un toucher la passe. Le décor (#splash) est posé tout en haut de index.html. */
(() => {
  'use strict';
  const root = document.documentElement, box = document.getElementById('splash'); if (!box) return;
  const home = document.getElementById('home'), logo = document.querySelector('.hero .logo'); let over = false;
  const end = () => { if (over) return; over = true; logo.style.visibility = ''; box.remove(); root.classList.remove('boot'); dispatchEvent(new Event('splashend')); };
  if (!root.classList.contains('boot') || !home.classList.contains('active') || document.querySelector('dialog[open]') || !logo.animate) { end(); return; }
  const A = [], run = (el, k, o) => { const a = el.animate(k, Object.assign({ fill: 'both' }, o)); A.push(a); return a; };
  const out = 'cubic-bezier(.2,.8,.2,1)', spring = 'cubic-bezier(.2,1.5,.4,1)';
  // le titre, agrandi au centre de l'écran, à la croisée des lignes
  const r = logo.getBoundingClientRect(), copy = logo.cloneNode(true), W = innerWidth, H = innerHeight;
  copy.removeAttribute('aria-label'); copy.setAttribute('aria-hidden', 'true');
  const dx = W / 2 - (r.left + r.width / 2), dy = H / 2 - (r.top + r.height / 2), k = Math.min(1.08, (W - 24) / r.width);
  Object.assign(copy.style, { position: 'absolute', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', margin: 0 });
  box.append(copy); logo.style.visibility = 'hidden';
  const start = () => {
    if (over) return;
    // 1. les lignes entrent, se croisent, puis filent
    box.querySelectorAll('path').forEach((p, i) => run(p, [{ strokeDashoffset: 100, easing: 'cubic-bezier(.5,0,.15,1)' }, { strokeDashoffset: 0, offset: .46 }, { strokeDashoffset: 0, offset: .56, easing: 'cubic-bezier(.7,0,.6,1)' }, { strokeDashoffset: -100 }], { duration: 1750, delay: i * 110 }));
    // 2. chaque jeton tombe au passage d'une ligne : la première rangée suit la ligne du haut, la seconde celle du bas
    copy.querySelectorAll('.lt').forEach((l, i) => { const row = i > 4, c = i % 5; run(l, [{ scale: 0, rotate: (row ? 1 : -1) * 38 + 'deg', opacity: 0 }, { opacity: 1, offset: .3 }, { scale: 1, rotate: '0deg', opacity: 1 }], { duration: 460, delay: 330 + (row ? 130 : 0) + c * 62, easing: spring }); });
    // 3. le titre rejoint sa boîte, le fond s'ouvre, l'accueil monte
    run(copy, [{ transform: `translate(${dx}px,${dy}px) scale(${k})` }, { transform: `translate(${dx}px,${dy}px) scale(${k})`, offset: .62, easing: 'cubic-bezier(.6,0,.1,1)' }, { transform: 'none' }], { duration: 2050 }).onfinish = end;
    run(box.querySelector('i'), [{ opacity: 1 }, { opacity: 0 }], { duration: 380, delay: 1330, easing: 'linear' });
    const hero = document.querySelector('.hero'); run(hero, [{ opacity: 0, scale: .94 }, { opacity: 1, scale: 1 }], { duration: 520, delay: 1480, easing: out, fill: 'backwards' });
    [...document.querySelectorAll('.menu>*:not([hidden]),.home-foot>*:not([hidden])')].filter(e => e.offsetHeight).slice(0, 14).forEach((e, i) => run(e, [{ opacity: 0, translate: '0 46px' }, { opacity: 1, translate: '0 0' }], { duration: 560, delay: 1470 + i * 46, easing: 'cubic-bezier(.2,1.2,.3,1)', fill: 'backwards' }));
  };
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); A.forEach(a => { try { a.finish(); } catch (x) { a.cancel(); } }); end(); });
  setTimeout(end, 4200);                                           // quoi qu'il arrive, l'accueil est là
  requestAnimationFrame(() => requestAnimationFrame(start));
})();
