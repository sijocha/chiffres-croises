/* Somme Toute — interface */
(function () {
  'use strict';
  const CC = window.CC, Net = window.Net;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  // ---------- Préférences ----------
  let BK = null; // sauvegarde du profil (js/backup.js), reliée plus bas
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} if (BK && /^cc_(prefs|stats|ach|dailyHist|weekHist|puz|daily|week|mygames|friends|cup)$/.test(k)) BK.later(); },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const prefs = Object.assign({ theme: 'auto', sound: true, name: '', zoomBtn: false }, store.get('cc_prefs', {}));
  if (!['auto','papier','aube','encre','chantier','plan','vice','dieter','synth'].includes(prefs.theme)) prefs.theme = ({ mono: 'synth', beton: 'aube' })[prefs.theme] || 'auto';
  const savePrefs = () => store.set('cc_prefs', prefs);
  let PID = store.get('cc_pid', null);
  if (!PID) { PID = CC.uid(10); store.set('cc_pid', PID); }
  // clé secrète : prouve au classement que le score vient bien de ce joueur (l'identifiant, lui, est visible des adversaires)
  let KEY = store.get('cc_key', null);
  if (!KEY) { KEY = Array.from(crypto.getRandomValues(new Uint8Array(24)), n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join(''); store.set('cc_key', KEY); }

  const VERSION = '6.3 · 30 déc. 2026';
  const THEMES = {
    auto: ['Automatique', 'Craie le jour, Nuit le soir'],
    papier: ['Craie', 'Rouge, bleu, jaune et noir'],
    aube: ['Aube', 'Orange, grenat et bleu d’eau'],
    vice: ['Crépuscule', 'Néons et palmiers'],
    dieter: ['Dieter', 'Noir, crème, un seul orange'],
    encre: ['Nuit', 'Vert profond, orange'],
    chantier: ['Soleil', 'Moutarde, brique et brun'],
    plan: ['Abysse', 'Bleu nuit, ambre'],
    synth: ['Synthé', 'Noir, magenta et cobalt']
  };
  const LIVE_THEMES = ['papier', 'aube', 'vice', 'dieter']; // boutons qui se remplissent sous le doigt
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  function resolveTheme(t) { return t === 'auto' ? (darkMq.matches ? 'encre' : 'papier') : t; }
  // matière du chevalet : celle choisie, sinon celle qui va avec le thème
  const THEME_RACK = { papier: 'trait', encre: 'noyer', chantier: 'noyer', plan: 'chrome', vice: 'trait', aube: 'trait', dieter: 'trait', synth: 'nuit' };
  function rackMat(k) { return k && k !== 'theme' ? k : THEME_RACK[document.documentElement.dataset.theme] || 'chene'; }
  function setTheme(k) { const d = document.documentElement.dataset; d.theme = k; if (LIVE_THEMES.includes(k)) d.live = ''; else delete d.live; }
  function applyTheme(t) {
    if (document.documentElement.classList.contains('tv') && prefs.tvTheme) t = prefs.tvTheme; // la télé a son propre thème
    setTheme(resolveTheme(t));
    const c = getComputedStyle(document.documentElement).getPropertyValue('--table-b').trim() || '#e6e0d3';
    $$('meta[name=theme-color]').forEach(m => { m.content = c; });
    document.documentElement.style.backgroundColor = c;
    themeFavicon();
    applyRack();
  }
  // icône d'onglet aux couleurs du thème choisi : couvercle de la boîte + pions
  // icône d'onglet : le jeton « 26 » sur la couleur du thème
  let iconSrc = null;
  function darkHex(c) { const m = /^#([0-9a-f]{6})$/i.exec(c || ''); if (!m) return null; const n = parseInt(m[1], 16); return '#' + [16, 8, 0].map(k => Math.round(((n >> k) & 255) * .5).toString(16).padStart(2, '0')).join(''); }
  function themeFavicon() {
    const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
    const set = () => {
      const l = document.querySelector('link[rel=icon]'); if (!l || !iconSrc) return;
      const svg = iconSrc.replace('#24406a', v('--frame') || '#24406a').replace('#0d1a2d', darkHex(v('--frame')) || '#0d1a2d');
      l.href = 'data:image/svg+xml,' + encodeURIComponent(svg);
    };
    if (iconSrc) set(); else fetch('icons/icon.svg').then(r => r.text()).then(t => { iconSrc = t; set(); }).catch(() => {});
  }
  applyTheme(prefs.theme);
  darkMq.addEventListener && darkMq.addEventListener('change', () => { if (prefs.theme === 'auto') { applyTheme('auto'); if (G.st && $('#game').classList.contains('active')) render(); } });

  // ---------- Petits outils DOM ----------
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  // ---------- Écrans + historique : le geste retour reste dans l'appli ----------
  let curScreen = 'home';
  function showScreen(id) { curScreen = id; $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); if ((id === 'game' || id === 'tv') && G.st && G.st.status !== 'lobby' && G.st.players) { sizeBoard(); render(); } }
  const hasVT = typeof document.startViewTransition === 'function';
  if (hasVT) document.documentElement.classList.add('vt');
  function transition(update, dir) {
    if (!hasVT || dir === 'none' || matchMedia('(prefers-reduced-motion: reduce)').matches) { update(); return; }
    try { document.startViewTransition({ update, types: [dir] }); }
    catch (e) { try { document.startViewTransition(update); } catch (e2) { update(); } }
  }
  const depth = () => (history.state && history.state.depth) || 0;
  // avance vers un écran (nouvelle entrée d'historique, ou remplacement)
  function go(id, opts) {
    opts = opts || {};
    const st = { screen: id, depth: depth() + (opts.replace ? 0 : 1) };
    const url = opts.url || location.pathname + location.search;
    if (opts.replace) history.replaceState(st, '', url); else history.pushState(st, '', url);
    if (curScreen === id) return;
    transition(() => showScreen(id), opts.replace ? 'none' : 'forward');
  }
  // quitter une énigme, par le bouton ou le geste retour, ramène à la liste (sauf « Retour à l’accueil » du menu)
  function fromPuzzle() { const y = curScreen === 'game' && G.kind === 'puzzle' && !G.toHome; G.toHome = false; return y; }
  // retour à l'accueil, en remontant l'historique pour que le geste retour reste cohérent
  function goHome() {
    const d = depth();
    if (d > 0) history.go(-d);
    else { const list = fromPuzzle(); leaveCleanup(); transition(() => showScreen('home'), 'backward'); refreshHome(); if (list) showPuzzles(); }
  }
  function goBack() { if (depth() > 0) history.back(); else goHome(); }
  function leaveCleanup() {
    tileEv = null; applyTiles();
    if (G.tv) tvOff();
    clearTimeout(G.botTimer);
    if (G.kind === 'online') Net.stop();
    document.title = 'Somme Toute';
  }
  window.addEventListener('popstate', (e) => {
    const target = (e.state && e.state.screen) || 'home';
    let to = target;
    if ((to === 'game' && !(G.st && G.st.players && G.st.status !== 'lobby')) || (to === 'lobby' && !(G.kind === 'online' && G.code))) to = 'home';
    if (to === 'setup' && !S.kind) to = 'home';
    if (to === 'tv' && !G.tv) to = 'home';
    const list = to === 'home' && fromPuzzle();
    if (curScreen === 'tv' && to !== 'tv') leaveCleanup();
    if ((curScreen === 'game' || curScreen === 'lobby') && to !== 'game' && to !== 'lobby') leaveCleanup();
    if (to === 'home') { try { history.replaceState({ screen: 'home', depth: depth() }, '', location.pathname); } catch (er) {} refreshHome(); }
    if (dlg.open) dlg.close();
    transition(() => showScreen(to), 'backward');
    if (list) showPuzzles();
  });

  let toastT;
  const toastEl = $('#toast');
  function toast(msg, ms) {
    toastEl.textContent = msg;
    try { if (toastEl.matches(':popover-open')) toastEl.hidePopover(); toastEl.showPopover(); } catch (e) { toastEl.hidden = false; }
    clearTimeout(toastT); toastT = setTimeout(() => { try { toastEl.hidePopover(); } catch (e) { toastEl.hidden = true; } }, ms || 2600);
  }
  // Fenêtre native <dialog> : Échap, geste retour Android et tap hors fenêtre la ferment
  const dlg = $('#ovModal');
  let closeT;
  function modal(title, body, buttons) {
    $('#modalTitle').textContent = title;
    const b = $('#modalBody'); b.innerHTML = ''; b.append(body); b.scrollTop = 0;
    const f = $('#modalFoot'); f.innerHTML = '';
    (buttons || []).forEach(x => f.append(h('button', { class: 'btn ' + (x.cls || ''), onclick: () => { if (x.keep !== true) closeModal(); x.fn && x.fn(); } }, x.label)));
    clearTimeout(closeT); dlg.classList.remove('closing');
    if (!dlg.open) dlg.showModal();
  }
  function closeModal() {
    if (!dlg.open) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { dlg.close(); return; }
    dlg.classList.add('closing');
    clearTimeout(closeT);
    closeT = setTimeout(() => { dlg.classList.remove('closing'); dlg.close(); }, 200);
  }
  $('#modalClose').onclick = closeModal;
  // sécurité : si l'animation d'ouverture reste bloquée, la fenêtre se place quand même
  $$('dialog.sheet').forEach(d => new MutationObserver(() => { if (d.open) setTimeout(() => { if (d.open && !d.classList.contains('closing') && d.getAnimations) d.getAnimations().forEach(a => a.finish()); }, 650); }).observe(d, { attributes: true, attributeFilter: ['open'] }));
  // repli pour les navigateurs sans closedby="any" : tap sur le fond
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeModal(); });

  // Symboles des joueurs (SVG, rendu identique partout)
  const ICO = {"down": "<path d=\"m6 9.5 6 6 6-6\"/>", "check": "<path d=\"m5 12.5 4.5 4.5L19 7.5\"/>", "close": "<path d=\"m6.5 6.5 11 11m0-11-11 11\"/>", "back": "<path d=\"M14.5 5.5 8 12l6.5 6.5\"/>", "plus": "<path d=\"M12 5v14M5 12h14\"/>"};
  function ico(n, sz = 18) { const t = document.createElement('template'); t.innerHTML = '<svg class="ico" viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" aria-hidden="true">' + ICO[n] + '</svg>'; return t.content.firstChild; }
  // ---------- volets : tout ce qui se déplie le fait en un quart de seconde ----------
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), FOLD = () => ({ duration: calm.matches ? 0 : 250, easing: 'cubic-bezier(.3,.75,.25,1)' });
  // affiche ou cache une ligne d'options ; animé seulement si elle est déjà sous les yeux
  function setRow(el, show) {
    if ((el.folding ? el.want : !el.hidden) === show) return; el.want = show;
    const seen = el.closest('.screen').classList.contains('active'); if (el.folding) { el.folding.cancel(); el.folding = null; }
    el.hidden = false; if (!seen) { el.hidden = !show; return; }
    const K = [{ height: '0px', paddingBlock: '0px', opacity: 0, overflow: 'hidden' }, { height: el.offsetHeight + 'px', opacity: 1, overflow: 'hidden' }], A = el.folding = el.animate(show ? K : K.reverse(), FOLD());
    A.onfinish = () => { el.folding = null; el.hidden = !show; };
  }
  // chapitre de règles : le bouton lui-même s'agrandit pour montrer son texte
  function fold(d, open) {
    const from = d.offsetHeight; if (d.folding) d.folding.cancel();
    d.open = true; d.classList.toggle('shut', !open);
    const to = open ? d.offsetHeight : d.firstElementChild.offsetHeight + d.offsetHeight - d.clientHeight, A = d.folding = d.animate([{ height: from + 'px' }, { height: to + 'px' }], FOLD());
    A.onfinish = () => { d.folding = null; if (!open) { d.open = false; d.classList.remove('shut'); } };
  }
  function accordion(box) {
    box.addEventListener('click', (e) => {
      const s = e.target.closest('summary'); if (!s) return; e.preventDefault();
      const d = s.parentElement; fold(d, !d.open || d.classList.contains('shut'));   // chacun pour soi : on peut tous les laisser ouverts
    });
  }
  // choix parmi trois : un curseur qui glisse sous le doigt dans les thèmes animés ; ailleurs, trois boutons
  function segments(box, items, value, onpick) {
    const at = (v) => Math.max(0, items.findIndex(i => i[0] === v));
    const show = (k) => { box.style.setProperty('--i', k); box.querySelectorAll('.chip').forEach((b, n) => { const on = n === Math.round(k); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); };
    box.pick = onpick; box.style.setProperty('--n', items.length); if (box.childElementCount) { show(at(value)); return; }
    // le curseur est une copie du sélecteur, en négatif, vue à travers une fenêtre qui glisse : les mots s'inversent au passage
    const face = ([, t, d]) => [t, d ? h('small', null, d) : null], thumb = h('div', { class: 'thumb', 'aria-hidden': 'true' }, ...items.map(i => h('span', null, ...face(i))));
    box.append(...items.map(i => h('button', { class: 'chip', type: 'button', onclick: () => box.pick(i[0]) }, ...face(i))), thumb); show(at(value));
    let g = null; const N = items.length;
    box.addEventListener('pointerdown', (e) => { if (e.isPrimary && thumb.offsetWidth) g = { x: e.clientX, i: +box.style.getPropertyValue('--i'), w: box.clientWidth / N, id: e.pointerId, lx: e.clientX }; });
    box.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x;
      if (!g.on) { if (Math.abs(dx) < 6) return; g.on = true; box.setPointerCapture(g.id); box.classList.add('drag');
        const k = Math.min(N - 1, Math.max(0, Math.floor((g.x - box.getBoundingClientRect().left) / g.w))); g.i = k === g.i ? g.i : k; }   // attrapé ailleurs que sur le curseur : il vient sous le doigt
      const k = Math.min(N - 1, Math.max(0, g.i + dx / g.w)), was = Math.round(+box.style.getPropertyValue('--i')); thumb.style.setProperty('--e', Math.min(9, Math.abs(e.clientX - g.lx)).toFixed(1) + 'px'); g.lx = e.clientX;
      show(k.toFixed(3)); if (Math.round(k) !== was) { if (navigator.vibrate) navigator.vibrate(5); }
    });
    const drop = (e) => { if (!g || e.pointerId !== g.id) return; const o = g; g = null; if (!o.on) return; box.classList.remove('drag'); thumb.style.removeProperty('--e');
      const k = Math.round(+box.style.getPropertyValue('--i')); show(k); box.skip = performance.now(); if (e.type === 'pointerup') box.pick(items[k][0]); else renderSetup(); };
    box.addEventListener('pointerup', drop); box.addEventListener('pointercancel', drop);
    box.addEventListener('click', (e) => { if (performance.now() - (box.skip || -999) < 250) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  // choix dans une liste : le bouton s'agrandit sur place, la valeur choisie reste à sa hauteur, puis il se referme sur elle
  function picker(label, value, options, onpick) {
    const txt = h('span'), btn = h('button', { type: 'button', class: 'sel', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' }, txt, ico('down')), L = [...options].reverse(), ROW = 44;
    const say = () => { txt.textContent = options.find(o => o[0] === value)[1]; btn.setAttribute('aria-label', label + ' : ' + txt.textContent); };
    if (!options.some(o => o[0] === value)) value = options[0][0];
    say();
    btn.onclick = () => {
      const r = btn.getBoundingClientRect(), thumb = h('i', { class: 'thumb' }), rows = L.map(([v, t]) => h('button', { type: 'button', role: 'option', onclick: () => pick(v) }, t)), list = h('div', { class: 'sel-list' }, thumb, ...rows);
      const pop = h('div', { class: 'sel-pop', popover: 'manual', role: 'listbox', 'aria-label': label }, list); let shut = false;
      const at = () => L.findIndex(o => o[0] === value), mark = () => { thumb.style.translate = `0 ${at() * ROW}px`; rows.forEach((b, k) => b.setAttribute('aria-selected', k === at() ? 'true' : 'false')); };
      mark(); document.body.append(pop); pop.showPopover(); btn.setAttribute('aria-expanded', 'true'); btn.classList.add('open');
      const bw = pop.clientTop, pad = rows[0].offsetTop, full = L.length * ROW + 2 * (pad + bw), mid = () => pad + (at() + .5) * ROW;
      const top = Math.max(10, Math.min(innerHeight - full - 10, r.top + r.height / 2 - bw - mid()));
      Object.assign(pop.style, { left: r.left + 'px', width: r.width + 'px', top: top + 'px', height: full + 'px' });
      const play = (back) => { const A = [{ top: r.top + 'px', height: r.height + 'px' }, { top: top + 'px', height: full + 'px' }], B = [{ transform: `translateY(${r.height / 2 - bw - mid()}px)` }, { transform: 'none' }], o = Object.assign({ fill: 'forwards' }, FOLD());
        list.animate(back ? B.reverse() : B, o); return pop.animate(back ? A.reverse() : A, o); };
      const end = () => { removeEventListener('pointerdown', out, true); removeEventListener('keydown', key, true); removeEventListener('scroll', end, true); removeEventListener('resize', end); pop.remove(); btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); };
      const close = () => { if (shut) return; shut = true; say(); pop.classList.remove('in'); play(true).onfinish = end; };
      const pick = (v) => { if (shut) return; value = v; mark(); onpick(v); setTimeout(close, calm.matches ? 0 : 130); };
      const out = (e) => { if (!pop.contains(e.target)) close(); }, key = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); btn.focus(); } };
      addEventListener('pointerdown', out, true); addEventListener('keydown', key, true); addEventListener('scroll', end, true); addEventListener('resize', end);
      play(false); void pop.offsetWidth; pop.classList.add('in'); rows[at()].focus({ preventScroll: true });
    };
    return btn;
  }
  const SYM_PATHS = {
    rond: '<circle cx="12" cy="12" r="9"/>',
    triangle: '<path d="M12 3 22 20H2z"/>',
    carre: '<rect x="4" y="4" width="16" height="16"/>',
    losange: '<path d="M12 2 22 12 12 22 2 12z"/>',
    etoile: '<path d="m12 2 2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z"/>',
    croix: '<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7z"/>',
    hexagone: '<path d="M12 2 21 7v10l-9 5-9-5V7z"/>',
    coeur: '<path d="M12 21 3.5 12.6A5 5 0 0 1 12 6a5 5 0 0 1 8.5 6.6z"/>'
  };
  function symSvg(name, fill) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    if (fill) svg.setAttribute('fill', fill);
    svg.innerHTML = SYM_PATHS[name] || SYM_PATHS.rond;
    return svg;
  }
  function avatar(p, cls, onclick) {
    const el = h(onclick ? 'button' : 'div', { class: 'avatar ' + (cls || ''), style: 'background:' + (p.color || '#777'), 'aria-label': onclick ? 'Choisir couleur et symbole' : null, onclick }, symSvg(p.symbol, '#fff'));
    return el;
  }
  // Sélecteur couleur + symbole ; taken = couleurs/symboles déjà pris par d'autres
  function pickIdentity(p, taken, onDone) {
    const cur = { color: p.color, symbol: p.symbol };
    const prev = h('div', { class: 'pick-preview' });
    const colors = h('div', { class: 'swatches' }), syms = h('div', { class: 'swatches' });
    const draw = () => {
      prev.innerHTML = ''; prev.append(avatar(cur), p.name || 'Joueur');
      colors.innerHTML = ''; syms.innerHTML = '';
      CC.PLAYER_COLORS.forEach(c => colors.append(h('button', { class: c === cur.color ? 'on' : '', style: 'background:' + c, disabled: taken.colors.includes(c) && c !== p.color, 'aria-label': 'Couleur', onclick: () => { cur.color = c; draw(); } })));
      CC.SYMBOLS.forEach(sy => { const b = h('button', { class: sy === cur.symbol ? 'on' : '', disabled: taken.symbols.includes(sy) && sy !== p.symbol, 'aria-label': sy, onclick: () => { cur.symbol = sy; draw(); } }, symSvg(sy, cur.color)); syms.append(b); });
    };
    draw();
    modal('Couleur et symbole', h('div', null, prev, h('span', { class: 'lbl' }, 'Couleur'), colors, h('span', { class: 'lbl' }, 'Symbole'), syms), [
      { label: 'Annuler' }, { label: 'Valider', cls: 'primary', fn: () => onDone(cur) }]);
  }

  // ---------- Petit secret : « J+M » ou « M+J » fait pleuvoir des cœurs ----------
  const isJM = (n) => /^\s*(j\s*\+\s*m|m\s*\+\s*j)\s*$/i.test(n || '');
  let lastEaster = '';
  function easterCheck(n) { const k = (n || '').replace(/\s/g, '').toUpperCase(); if (isJM(n) && k !== lastEaster) { lastEaster = k; heartRain(); } else if (!isJM(n) && lastEaster === k) lastEaster = ''; }
  function heartRain() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const box = h('div', { class: 'heart-rain', 'aria-hidden': 'true' });
    const cols = ['#e63e5c', '#ff6f91', '#d81b60', '#ff8fab', '#c2185b'];
    for (let i = 0; i < 46; i++) {
      const s = 14 + Math.random() * 26;
      const el = h('i', { style: `left:${Math.random() * 100}%;width:${s}px;height:${s}px;color:${cols[i % cols.length]};animation-delay:${(Math.random() * 1.8).toFixed(2)}s;animation-duration:${(2.6 + Math.random() * 1.8).toFixed(2)}s;--sw:${(Math.random() * 60 - 30).toFixed(0)}px;--rot:${(Math.random() * 80 - 40).toFixed(0)}deg` });
      el.innerHTML = '<svg viewBox="0 0 24 24" width="100%" height="100%"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.9 4.5 6.6 4.5c2.1 0 3.6 1.2 5.4 3.2 1.8-2 3.3-3.2 5.4-3.2 3.7 0 5.7 3.9 4.2 7.3C19.5 16.4 12 21 12 21z"/></svg>';
      box.append(el);
    }
    document.body.append(box);
    setTimeout(() => box.remove(), 5200);
  }

  // ---------- Profil : nom + couleur + symbole (création de personnage) ----------
  function profileEditor(init, taken) {
    taken = taken || { colors: [], symbols: [] };
    const cur = { name: init.name || '', color: init.color || CC.PLAYER_COLORS[0], symbol: init.symbol || CC.SYMBOLS[0] };
    if (taken.colors.includes(cur.color)) cur.color = CC.PLAYER_COLORS.find(c => !taken.colors.includes(c));
    if (taken.symbols.includes(cur.symbol)) cur.symbol = CC.SYMBOLS.find(x => !taken.symbols.includes(x));
    const prev = h('div', { class: 'pick-preview big' });
    const name = h('input', { class: 'prof-name', maxlength: 16, placeholder: 'Votre pseudo', value: cur.name, autocomplete: 'nickname' });
    name.addEventListener('input', () => { cur.name = name.value; drawPrev(); easterCheck(name.value); });
    const colors = h('div', { class: 'swatches' }), syms = h('div', { class: 'swatches' });
    const drawPrev = () => { prev.innerHTML = ''; prev.append(avatar(cur), h('span', null, cur.name.trim() || 'Votre pseudo')); };
    const draw = () => {
      drawPrev(); colors.innerHTML = ''; syms.innerHTML = '';
      CC.PLAYER_COLORS.forEach(c => colors.append(h('button', { class: c === cur.color ? 'on' : '', style: 'background:' + c, disabled: taken.colors.includes(c), 'aria-label': 'Couleur', onclick: () => { cur.color = c; draw(); } })));
      CC.SYMBOLS.forEach(sy => syms.append(h('button', { class: sy === cur.symbol ? 'on' : '', disabled: taken.symbols.includes(sy), 'aria-label': sy, onclick: () => { cur.symbol = sy; draw(); } }, symSvg(sy, cur.color))));
    };
    draw();
    const el = h('div', { class: 'profile-ed' }, prev, h('span', { class: 'lbl' }, 'Pseudo'), name, h('span', { class: 'lbl' }, 'Couleur'), colors, h('span', { class: 'lbl' }, 'Symbole'), syms);
    return { el, name, get: () => ({ name: name.value.trim().slice(0, 16), color: cur.color, symbol: cur.symbol }) };
  }
  function saveProfile(p) { if (p.name) prefs.name = p.name; prefs.color = p.color; prefs.symbol = p.symbol; savePrefs(); renderMe(); }
  function openProfile() {
    const ed = profileEditor({ name: prefs.name, color: prefs.color, symbol: prefs.symbol });
    modal('Mon profil', h('div', null, h('p', { class: 'muted' }, 'Votre pseudo et votre pion, utilisés par défaut dans chaque partie.'), ed.el, h('span', { class: 'lbl' }, 'Sauvegarde'), backupBox()), [
      { label: 'Annuler' },
      { label: 'Enregistrer', cls: 'primary', keep: true, fn: () => { const p = ed.get(); if (!p.name) { toast('Choisissez un pseudo'); ed.name.focus(); return; } saveProfile(p); closeModal(); toast('Profil enregistré'); } }]);
  }

  // ---------- Sauvegarde du profil : un code personnel, à garder ou à saisir sur un autre téléphone ----------
  const KEEP = ['name', 'color', 'symbol', 'theme', 'sounds', 'rack', 'tiles', 'tutoDone', 'rank', 'all'];   // le reste (son, notifications…) dépend de l'appareil
  BK = Backup.link({
    get: () => store.get('cc_bk', null), set: (k) => k ? store.set('cc_bk', k) : store.del('cc_bk'), call: (f, a) => Net.call(f, a),
    collect() {
      const p = {}; for (const k of KEEP) if (prefs[k] !== undefined) p[k] = prefs[k];
      const was = store.get('cc_pt', null), pj = JSON.stringify(p); let pt = was && was.j === pj ? was.t : Date.now(); if (!was || was.j !== pj) store.set('cc_pt', { t: pt, j: pj });
      const T = store.get('cc_gamesT', {}), L = myGames(), games = {}; if (L.some(c => !T[c] || !T[c][1])) { L.forEach(c => { if (!T[c] || !T[c][1]) T[c] = [Date.now(), 1]; }); store.set('cc_gamesT', T); }
      for (const c in T) if (!T[c][1] || L.includes(c)) games[c] = T[c];
      const d = store.get('cc_daily', null), wk = store.get('cc_week', null);
      return Backup.merge({ week: wk && wk.done ? wk : null, whist: store.get('cc_weekHist', {}), pid: PID, key: KEY, friends: store.get('cc_friends', {}), cup: store.get('cc_cup', {}), prefs: p, pt, clr: store.get('cc_clr', 0), stats: store.get('cc_stats', []), ach: store.get('cc_ach', {}), hist: store.get('cc_dailyHist', {}), puz: store.get('cc_puz', {}), daily: d && d.done ? d : null, games });
    },
    apply(m) {
      const p = m.prefs, ok = { color: CC.PLAYER_COLORS.includes(p.color), symbol: CC.SYMBOLS.includes(p.symbol), theme: !!THEMES[p.theme], name: typeof p.name === 'string' };
      for (const k of KEEP) if (p[k] !== undefined && ok[k] !== false) prefs[k] = k === 'name' ? p[k].slice(0, 16) : p[k];
      const q = {}; for (const k of KEEP) if (prefs[k] !== undefined) q[k] = prefs[k]; store.set('cc_pt', { t: m.pt, j: JSON.stringify(q) }); savePrefs();
      if (/^[A-Z0-9]{6,16}$/.test(m.pid || '')) store.set('cc_pid', PID = m.pid);
      if (/^[A-Z0-9]{20,40}$/.test(m.key || '')) store.set('cc_key', KEY = m.key); store.set('cc_friends', m.friends); store.set('cc_cup', m.cup || {});
      store.set('cc_stats', m.stats); store.set('cc_ach', m.ach); store.set('cc_dailyHist', m.hist); store.set('cc_weekHist', m.whist || {}); store.set('cc_puz', m.puz); store.set('cc_clr', m.clr);
      for (const [k, x] of [['cc_daily', m.daily], ['cc_week', m.week]]) { const d = store.get(k, null); if (x && (!d || d.key < x.key || (d.key === x.key && !d.done)) && G.kind !== 'daily') store.set(k, x); }
      const alive = Object.keys(m.games).filter(c => /^[A-Z0-9]{4,8}$/.test(c) && m.games[c][1]).sort((x, y) => m.games[y][0] - m.games[x][0]).slice(0, 20); store.set('cc_gamesT', m.games); store.set('cc_mygames', alive);
      if (curScreen === 'home' && !dlg.open) { applyTheme(prefs.theme); renderMe(); refreshHome(); }
    },
    gone() { toast('Votre sauvegarde a été effacée depuis un autre appareil', 4500); }
  });
  function backupBox() {
    const box = h('div', { class: 'bk' });
    const ago = (t) => { const d = new Date(t), hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); return dayKey(d) === dayKey() ? 'à ' + hm : 'le ' + d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' à ' + hm; };
    const wait = (b, f) => async () => { b.disabled = true; try { await f(); } catch (e) { toast('Connexion au serveur impossible. Réessayez.'); } b.disabled = false; };
    const draw = () => {
      if (!BK.code) {
        const go = h('button', { type: 'button', class: 'btn' }, 'Créer mon code'); go.onclick = wait(go, async () => { await BK.create(); draw(); });
        box.replaceChildren(h('p', { class: 'muted' }, 'Pour l’instant, vos statistiques, succès et récompenses n’existent que sur ce téléphone. Un code personnel les met à l’abri et les retrouve ailleurs.'),
          h('div', { class: 'bk-row' }, go, h('button', { type: 'button', class: 'btn', onclick: restoreDialog }, 'J’ai déjà un code')));
        return;
      }
      const code = Backup.pretty(BK.code), say = 'Mon code de sauvegarde Somme Toute : ' + code;
      box.replaceChildren(h('div', { class: 'bk-code', 'aria-label': 'Code personnel' }, ...code.split('-').map(x => h('b', null, x))),
        h('p', { class: 'muted' }, BK.failed ? 'Pas de connexion : la sauvegarde se fera au retour du réseau.' : BK.at ? 'Sauvegardé ' + ago(BK.at) + ', puis tout seul après chaque partie.' : 'Sauvegarde en cours…'),
        h('p', { class: 'muted' }, 'Gardez ce code pour vous : il ouvre votre profil sur n’importe quel téléphone, et nous ne pouvons pas le retrouver à votre place.'),
        h('div', { class: 'bk-row' }, h('button', { type: 'button', class: 'btn', onclick: () => copy(code, 'Code copié') }, 'Copier'), navigator.share ? h('button', { type: 'button', class: 'btn', onclick: () => navigator.share({ title: 'Somme Toute', text: say }).catch(() => {}) }, 'M’envoyer le code') : null),
        h('button', { type: 'button', class: 'link st-del', onclick: stopDialog }, 'Arrêter la sauvegarde'));
    };
    BK.onchange = () => { if (box.isConnected) draw(); }; draw(); if (BK.code) BK.sync(true);
    return box;
  }
  function stopDialog() {
    modal('Arrêter la sauvegarde ?', h('div', null, h('p', null, 'Votre profil reste sur ce téléphone dans les deux cas.'), h('p', { class: 'muted' }, 'Garder la copie : le code continue de marcher. Effacer la copie : elle est supprimée du serveur et le code ne sert plus à rien.')), [
      { label: 'Garder la copie', fn: () => { BK.stop(); toast('Ce téléphone n’est plus relié à la sauvegarde'); } },
      { label: 'Effacer la copie', cls: 'primary', keep: true, fn: async () => { try { await BK.erase(); closeModal(); toast('Sauvegarde effacée'); } catch (e) { toast('Connexion au serveur impossible. Réessayez.'); } } }]);
  }
  function restoreDialog() {
    const inp = h('input', { class: 'join-code bk-in', maxlength: 20, placeholder: 'XXXX-XXXX-XXXX', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Code personnel' });
    inp.addEventListener('input', (e) => { if ((e.inputType || '').startsWith('delete')) return; const s = Backup.clean(inp.value).slice(0, 12); if (inp.selectionStart === inp.value.length) inp.value = Backup.pretty(s); });
    let busy = false;
    modal('Retrouver mon profil', h('div', null, h('p', { class: 'muted' }, 'Tapez le code personnel affiché dans « Mon profil » sur l’autre téléphone.'), inp), [{ label: 'Annuler', keep: true, fn: openProfile }, { label: 'Chercher', cls: 'primary', keep: true, fn: async () => {
      const code = Backup.clean(inp.value); if (!Backup.valid(code)) { toast(code.length < 12 ? 'Code incomplet : il a 12 caractères' : 'Ce code n’est pas valable'); inp.focus(); return; }
      if (busy) return; busy = true; let r; try { r = await BK.load(code); } catch (e) { busy = false; toast('Connexion au serveur impossible. Réessayez.'); return; } busy = false;
      if (!r) { toast('Aucun profil avec ce code. Vérifiez-le.'); return; }
      const d = r.data || {}, p = d.prefs || {}, n = (d.stats || []).length, a = Object.keys(d.ach || {}).length, mine = store.get('cc_stats', []).length;
      modal('Retrouver mon profil', h('div', null, h('div', { class: 'pick-preview big' }, avatar({ color: CC.PLAYER_COLORS.includes(p.color) ? p.color : CC.PLAYER_COLORS[0], symbol: CC.SYMBOLS.includes(p.symbol) ? p.symbol : CC.SYMBOLS[0] }), h('span', null, p.name || 'Joueur')),
        h('p', { class: 'center' }, n + (n > 1 ? ' parties, ' : ' partie, ') + a + ' succès'), mine ? h('p', { class: 'muted center' }, 'Les parties et succès de ce téléphone s’y ajouteront.') : null,
        myGames().length && d.pid !== PID ? h('p', { class: 'center' }, 'Attention : vous avez des parties en ligne ouvertes sur ce téléphone. Terminez-les d’abord, vous n’y aurez plus votre place.') : null), [{ label: 'Annuler', keep: true, fn: openProfile },
        { label: 'C’est moi', cls: 'primary', keep: true, fn: async () => { BK.adopt(code, r); await BK.sync(true); location.reload(); } }]);
    } }]);
    setTimeout(() => inp.focus(), 100);
  }
  // pastille profil de l'accueil
  function renderMe() {
    const b = $('#meChip'); if (!b) return;
    b.innerHTML = '';
    b.append(avatar({ color: prefs.color || CC.PLAYER_COLORS[0], symbol: prefs.symbol || CC.SYMBOLS[0] }), h('span', { class: 'me-n' }, prefs.name || 'Créer mon profil'), h('span', { class: 'me-e' }, prefs.name ? 'Modifier' : ''));
  }

  // ---------- Sons ----------
  let actx = null;
  function beep(freqs, dur, type, force) {
    if (!prefs.sound && !force) return;
    const P = (typeof pack === 'function') ? pack() : null;
    if (P) { freqs = freqs.map(f => f * P.tr); if (type !== 'sawtooth') type = P.wave; }
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      let t = actx.currentTime;
      for (const f of freqs) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type || 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(type === 'square' ? 0.07 : 0.18, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
        t += dur * 0.7;
      }
    } catch (e) {}
  }
  // Jeux de sons (menu Thème) : bruit filtré + petit choc, réglés pour chaque matière
  const SOUNDS = {
    plastique: { name: 'Plastique', bf: 2400, q: 2.5, nd: .07, nv: .55, of: [190, 90], ot: 'triangle', od: .06, ov: .28, wave: 'triangle', tr: 1 },
    bois: { name: 'Bois', bf: 950, q: 3, nd: .09, nv: .6, of: [330, 150], ot: 'sine', od: .12, ov: .45, wave: 'triangle', tr: .75 },
    verre: { name: 'Verre', bf: 5200, q: 6, nd: .035, nv: .3, of: [2100, 2060], ot: 'sine', od: .32, ov: .11, ring: 3170, wave: 'sine', tr: 1.5 },
    galet: { name: 'Galets', bf: 3400, q: 1.2, nd: .03, nv: .7, of: [260, 180], ot: 'triangle', od: .04, ov: .2, dbl: .038, wave: 'triangle', tr: 1.25 },
    feutre: { name: 'Feutrine', bf: 520, q: 1, nd: .05, nv: .45, of: [120, 70], ot: 'sine', od: .08, ov: .35, wave: 'sine', tr: .6 },
    thock: { name: 'Clavier', wave: 'sine', tr: .8, fn(X, t, v, k) { X.n(t, 620 * k, 1.1, .034, 1.15 * v); X.o(t, 'sine', 178 * k, 92 * k, .085, .62 * v); X.o(t, 'triangle', 402 * k, 330 * k, .032, .16 * v); X.n(t, 2300 * k, 1.4, .008, .2 * v); X.n(t + .078, 1500 * k, 1.6, .012, .17 * v); X.o(t + .078, 'sine', 260 * k, 210 * k, .022, .08 * v); } },
    molette: { name: 'Molette alu', wave: 'sine', tr: 1.4, fn(X, t, v, k) { let d = 0; for (let i = 0; i < 7; i++) { const u = v * (1 - i * .09) * (.8 + Math.random() * .3), q = k * (1 + (Math.random() - .5) * .05); X.n(t + d, 6400 * q, 3.2, .009, .5 * u); X.o(t + d, 'sine', 3920 * q, 3890 * q, .038, .05 * u); X.o(t + d, 'sine', 6270 * q, 6240 * q, .026, .032 * u); X.o(t + d, 'triangle', 940 * q, 700 * q, .008, .1 * u); d += .02 + i * .0072; } } },
    arcade: { name: 'Arcade', bf: 0, of: [880, 440], ot: 'square', od: .05, ov: .1, wave: 'square', tr: 1 }
  };
  const pack = () => SOUNDS[prefs.sounds] || SOUNDS.plastique;
  let noiseBuf = null;
  function clack(vol, pitch, force) {
    if (!prefs.sound && !force) return;
    vol = vol || 1; pitch = pitch || 1;
    const P = pack();
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t = actx.currentTime;
      if (!noiseBuf) {
        noiseBuf = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.06), actx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 3);
      }
      // briques des sons composés : un souffle filtré, une note qui descend
      const X = {
        n(t, f, q, d, g) { const s = actx.createBufferSource(), b = actx.createBiquadFilter(), a = actx.createGain(); s.buffer = noiseBuf; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(b); b.connect(a); a.connect(actx.destination); s.start(t); },
        o(t, w, f, f2, d, g) { const o = actx.createOscillator(), a = actx.createGain(); o.type = w; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(a); a.connect(actx.destination); o.start(t); o.stop(t + d + .02); }
      };
      const hit = (t, v) => {
        if (P.fn) { P.fn(X, t, v, pitch); return; }
        if (P.bf) {
          const src = actx.createBufferSource(); src.buffer = noiseBuf;
          const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = P.bf * pitch; bp.Q.value = P.q;
          const g = actx.createGain(); g.gain.setValueAtTime(P.nv * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + P.nd);
          src.connect(bp); bp.connect(g); g.connect(actx.destination); src.start(t);
        }
        const o = actx.createOscillator(), og = actx.createGain();
        o.type = P.ot; o.frequency.setValueAtTime(P.of[0] * pitch, t); o.frequency.exponentialRampToValueAtTime(P.of[1] * pitch, t + Math.min(.05, P.od));
        og.gain.setValueAtTime(P.ov * v, t); og.gain.exponentialRampToValueAtTime(0.001, t + P.od);
        o.connect(og); og.connect(actx.destination); o.start(t); o.stop(t + P.od + 0.02);
        if (P.ring) {
          const r = actx.createOscillator(), rg = actx.createGain();
          r.type = 'sine'; r.frequency.value = P.ring * pitch;
          rg.gain.setValueAtTime(0.06 * v, t); rg.gain.exponentialRampToValueAtTime(0.001, t + P.od * 1.3);
          r.connect(rg); rg.connect(actx.destination); r.start(t); r.stop(t + P.od * 1.3 + 0.02);
        }
      };
      hit(t, vol);
      if (P.dbl) hit(t + P.dbl, vol * .55);
    } catch (e) {}
  }
  window.ccClack = (v, p) => clack(v, p);
  const sfx = {
    place() { clack(1, 0.95 + Math.random() * 0.12); if (navigator.vibrate) navigator.vibrate(8); },
    back() { clack(0.6, 0.8); },
    land() { clack(0.9, 0.9 + Math.random() * 0.2); if (navigator.vibrate) navigator.vibrate(6); },
    score() { beep([523, 659, 784, 1046], 0.12); },
    bingo() { beep([523, 659, 784, 1046, 1318, 1568], 0.11, 'square'); },
    error() { beep([200, 160], 0.12, 'sawtooth'); if (navigator.vibrate) navigator.vibrate([30, 40, 30]); },
    turn() { beep([784, 988], 0.1); }
  };

  // ---------- État de l'application ----------
  const G = {
    kind: null, st: null, code: null, pending: [], order: [], selected: null, zoom: 1, jv: {},
    hidden: false, hintsUsed: {}, busy: false, botTimer: null, lastSeenMove: null, ended: false
  };

  function viewerIdx() {
    const st = G.st; if (!st || !st.players || G.tv) return null;
    if (G.kind === 'online') { const i = st.players.findIndex(p => p.id === PID); return i < 0 ? null : i; }
    if (G.kind === 'daily' || G.kind === 'puzzle') return 0;
    if (G.kind === 'solo') return st.players.findIndex(p => !p.bot);
    // local : celui dont c'est le tour (s'il est humain), sinon le dernier humain affiché
    if (!st.players[st.turn].bot) return st.turn;
    return G.lastHuman !== undefined ? G.lastHuman : st.players.findIndex(p => !p.bot);
  }
  const myTurn = () => G.st && G.st.status === 'playing' && viewerIdx() === G.st.turn && !G.st.players[G.st.turn].bot && !G.hidden;

  // ---------- Accueil ----------
  function refreshHome() {
    const save = store.get('cc_save', null);
    const b = $('#btnResume');
    renderCup(); renderLevel();
    if (save && save.st && save.st.status === 'playing') { b.hidden = false; b.textContent = 'Reprendre la partie ' + (save.kind === 'solo' ? 'contre les bots' : 'à plusieurs'); b.onclick = () => resumeLocal(save); }
    else b.hidden = true;
    renderDaily();
    renderPuzzles();
    renderSeason();
    renderMyGames();
    const sb = $('#btnSound');
    sb.classList.toggle('muted', !prefs.sound);
    sb.setAttribute('aria-pressed', prefs.sound ? 'true' : 'false');
    sb.setAttribute('aria-label', prefs.sound ? 'Son activé' : 'Son coupé');
  }
  // Accueil progressif : un nouveau joueur ne voit que l'essentiel, le reste arrive en jouant
  const played = () => store.get('cc_stats', []).length + Object.keys(dailyHist()).length + pzDone() + (prefs.played || 0);
  function renderLevel() {
    const n = prefs.all ? 99 : played(), lv = n >= 3 ? 2 : n >= 1 ? 1 : 0, H = $('#home'), was = prefs.lv;
    H.dataset.lv = lv; $('#btnAll').hidden = lv === 2;
    if (was !== undefined && lv > was) setTimeout(() => { if (curScreen !== 'home') return; toast(lv === 1 ? 'Nouveau sur l’accueil : les Défis, les Énigmes et vos statistiques' : 'Nouveau sur l’accueil : le Tournoi des bots', 4200);
      H.querySelectorAll(lv === 1 ? '#btnDaily,#btnPuzzles,#btnStats' : '#btnCup').forEach(e => e.animate([{ scale: .92, opacity: 0 }, { scale: 1.03, opacity: 1, offset: .7 }, { scale: 1, opacity: 1 }], { duration: calm.matches ? 0 : 500, easing: 'ease-out' })); }, 350);
    if (was !== lv) { prefs.lv = lv; savePrefs(); }
  }
  $('#btnAll').onclick = () => { prefs.all = 1; prefs.lv = 2; savePrefs(); renderLevel(); };
  $$('[data-go]').forEach(b => b.onclick = () => openSetup(b.dataset.go));
  $$('[data-back]').forEach(b => b.onclick = goBack);
  $('#btnRules').onclick = showRules;
  $('#btnThemes').onclick = showThemes;
  $('#btnSound').onclick = () => { prefs.sound = !prefs.sound; savePrefs(); refreshHome(); if (prefs.sound) sfx.place(); };
  $('#btnJoinOpen').onclick = () => joinDialog();

  // ---------- Mes parties en ligne (plusieurs parties en même temps) ----------
  function myGames() {
    let list = store.get('cc_mygames', null);
    if (!list) { const on = store.get('cc_online', null); list = on && on.code ? [on.code] : []; store.set('cc_mygames', list); store.del('cc_online'); }
    return list;
  }
  // chaque ajout ou retrait est daté : c'est ce qui permet de réunir les listes de deux téléphones
  function setGames(list) {
    const T = store.get('cc_gamesT', {}), was = myGames(), now = Date.now();
    was.filter(c => !list.includes(c)).forEach(c => { T[c] = [now, 0]; }); list.filter(c => !was.includes(c) || !T[c] || !T[c][1]).forEach(c => { T[c] = [now, 1]; });
    for (const c in T) if (now - T[c][0] > 60 * 864e5 && !list.includes(c)) delete T[c];
    store.set('cc_gamesT', T); store.set('cc_mygames', list);
  }
  // les personnes croisées en ligne deviennent les « amis » du classement
  function meet(players) {
    if (!players || !players.some(p => p.id === PID)) return; const F = store.get('cc_friends', {}); let n = 0;
    for (const p of players) if (p.id && p.id !== PID && !isBotId(p.id) && !p.bot && !(F[p.id] && (F[p.id].x || (F[p.id].n === p.name && F[p.id].c === p.color && F[p.id].s === p.symbol)))) { F[p.id] = { n: p.name, c: p.color, s: p.symbol, t: Date.now() }; n++; }
    if (n) store.set('cc_friends', F);
  }
  function rememberGame(code) { setGames([code].concat(myGames().filter(c => c !== code)).slice(0, 20)); }
  function forgetGame(code) { setGames(myGames().filter(c => c !== code)); }
  let myGamesBusy = false;
  async function renderMyGames() {
    const box = $('#myGames');
    const codes = myGames();
    if (!codes.length) { box.hidden = true; return; }
    if (myGamesBusy) return;
    myGamesBusy = true;
    let rows;
    try { rows = await Net.list(codes); } catch (e) { myGamesBusy = false; return; }
    myGamesBusy = false;
    const found = new Set(rows.map(r => r.code));
    // parties disparues, ou terminées depuis plus de 3 jours : on les retire de la liste
    const old = rows.filter(r => r.status === 'over' && Date.now() - new Date(r.updated_at).getTime() > 3 * 864e5).map(r => r.code);
    const keep = codes.filter(c => found.has(c) && !old.includes(c));
    if (keep.length !== codes.length) setGames(keep);
    rows.forEach(r => { if (r.status !== 'lobby') meet(r.players); });
    const stuck = rows.find(r => r.status === 'playing' && isBotId((r.players[r.turn] || {}).id) && r.players.some(p => p.id === PID) && Date.now() - new Date(r.updated_at).getTime() > 9000); if (stuck) botNudge(stuck.code);
    const live = rows.filter(r => keep.includes(r.code));
    if (!live.length) { box.hidden = true; return; }
    const rank = (r) => { const me = r.players.findIndex(p => p.id === PID); return r.status === 'playing' && r.turn === me ? 0 : r.status === 'playing' ? 1 : r.status === 'lobby' ? 2 : 3; };
    live.sort((a, b) => rank(a) - rank(b) || new Date(b.updated_at) - new Date(a.updated_at));
    box.innerHTML = '';
    box.append(h('span', { class: 'lbl' }, 'Mes parties en ligne'));
    for (const r of live) {
      const me = r.players.findIndex(p => p.id === PID);
      const others = r.players.filter(p => p.id !== PID);
      const mine = r.status === 'playing' && r.turn === me;
      let status;
      if (r.status === 'lobby') status = 'Salon · ' + r.players.length + ' joueur' + (r.players.length > 1 ? 's' : '');
      else if (r.status === 'over') status = 'Terminée · ' + (r.winners || []).map(i => r.players[i] && r.players[i].name).filter(Boolean).join(' & ') + ' gagne';
      else if (mine) status = 'À vous de jouer';
      else status = 'Au tour de ' + ((r.players[r.turn] || {}).name || '…');
      const scores = r.status === 'lobby' ? '' : r.players.map(p => p.score).join(' – ');
      const row = h('div', { class: 'mg' + (mine ? ' mine' : '') + (r.status === 'over' ? ' over' : '') },
        h('button', { class: 'mg-open', onclick: () => joinFlow(r.code, true) },
          h('span', { class: 'mg-av' }, ...r.players.slice(0, 4).map(p => avatar(p))),
          h('span', { class: 'mg-txt' }, h('b', null, others.length ? 'avec ' + others.map(p => p.name).join(', ') : 'Salon ' + r.code), h('small', null, status)),
          h('span', { class: 'mg-sc' }, scores, h('small', null, r.code))),
        h('button', { class: 'mg-x', 'aria-label': 'Retirer de la liste', onclick: () => { forgetGame(r.code); row.remove(); if (!myGames().length) box.hidden = true; } }, ico('close', 16)));
      box.append(row);
    }
    box.hidden = false;
  }

  // ---------- Configuration ----------
  const S = { kind: 'solo', settings: Object.assign({}, CC.DEFAULT_SETTINGS), players: [] };
  function openSetup(kind) {
    S.kind = kind;
    S.settings = Object.assign({}, CC.DEFAULT_SETTINGS, store.get('cc_lastSettings', {}), { rack: 6 });
    if (!CC.BOARDS[S.settings.board] || (CC.BOARDS[S.settings.board].hidden && CC.BOARDS[S.settings.board].season !== CC.season())) S.settings.board = S.settings.board === 'diamant' ? 'coeur' : 'classique';
    $('#setupTitle').textContent = kind === 'solo' ? 'Contre des bots' : kind === 'local' ? 'Partie à plusieurs' : 'Partie en ligne';
    $('#btnStart').textContent = kind === 'online' ? 'Créer la partie et inviter' : 'Commencer';
    $('#fPlayers').hidden = kind === 'online';
    $('#fMyName').hidden = kind !== 'online';
    $('#myName').value = prefs.name || '';
    const me = { color: prefs.color || CC.PLAYER_COLORS[0], symbol: prefs.symbol || CC.SYMBOLS[0] };
    if (kind === 'solo') S.players = [Object.assign({ name: prefs.name || 'Vous', bot: null }, me), botPlayer(prefs.lastBot && CC.BOTS[prefs.lastBot] ? prefs.lastBot : 'armand')];
    if (kind === 'local') S.players = [Object.assign({ name: prefs.name || 'Joueur 1' }, me), { name: 'Joueur 2' }];
    S.me = me;
    if (kind === 'solo') S.settings.team = false; else if (kind === 'local' && S.settings.team) setTeam(true);
    fillIdentities();
    renderSetup();
    go('setup');
  }
  // à deux contre deux bots, chacun son tour ; sinon, table libre
  function setTeam(on) {
    if (S.kind === 'online') { S.settings.team = on; $('#goalChips').replaceChildren(); return; }
    const H = S.players.filter(p => !p.bot).slice(0, on ? 2 : 4), s = S.settings; if (H.length < 2) H.push({ name: 'Joueur 2' });
    S.players = on ? [H[0], botPlayer('patrice'), H[1], botPlayer('gisele')] : H; s.team = on;
    $('#goalChips').replaceChildren();
  }
  const botPlayer = (id) => { const B = CC.BOTS[id]; return { name: B.name, bot: B.level, who: id, color: B.color, symbol: B.symbol }; };
  const LEVELS = { facile: 'Facile', moyen: 'Moyen', expert: 'Fort' };
  // galerie des adversaires : une fiche par bot
  function pickBot(current, taken, onpick) {
    const list = h('div', { class: 'bot-list' });
    const beaten = new Set(store.get('cc_stats', []).filter(g => g.w).flatMap(g => g.wh || []));
    for (const id in CC.BOTS) {
      const B = CC.BOTS[id], used = taken.includes(id) && id !== current;
      list.append(h('button', { class: 'botcard' + (id === current ? ' on' : ''), disabled: used, onclick: () => { closeModal(); onpick(id); } }, avatar(B),
        h('span', null, h('b', null, B.name + ', ' + B.trait), h('small', null, used ? 'Déjà à la table.' : B.desc)),
        h('span', { class: 'bot-lv l-' + B.level }, LEVELS[B.level], beaten.has(id) ? h('small', null, 'battu ✓') : null)));
    }
    modal('Votre adversaire', list);
  }
  // donne à chaque joueur une couleur et un symbole libres
  function fillIdentities() {
    const uc = [], us = [];
    for (const p of S.players) {
      if (!p.color || uc.includes(p.color)) p.color = CC.PLAYER_COLORS.find(c => !uc.includes(c));
      if (!p.symbol || us.includes(p.symbol)) p.symbol = CC.SYMBOLS.find(x => !us.includes(x));
      uc.push(p.color); us.push(p.symbol);
    }
  }
  function takenBy(list, self) { const o = list.filter(q => q !== self); return { colors: o.map(q => q.color), symbols: o.map(q => q.symbol) }; }
  function renderSetup() {
    const s = S.settings;
    // pseudo + identité pour le jeu en ligne
    const fm = $('#fMyName');
    let idb = fm.querySelector('.avatar');
    if (idb) idb.remove();
    fm.querySelector('label').after(Object.assign(avatar(S.me, '', () => pickIdentity(S.me, { colors: [], symbols: [] }, (c) => { Object.assign(S.me, c); prefs.color = c.color; prefs.symbol = c.symbol; savePrefs(); renderSetup(); })), {}));
    fm.classList.add('prow-field');
    // joueurs
    const pl = $('#playersList'); pl.innerHTML = '';
    S.players.forEach((p, i) => {
      const row = h('div', { class: 'prow' }, avatar(p, '', () => pickIdentity(p, takenBy(S.players, p), (c) => {
        Object.assign(p, c);
        if (i === 0 && !p.bot) { prefs.color = c.color; prefs.symbol = c.symbol; savePrefs(); }
        renderSetup();
      })));
      if (p.bot) {
        const B = CC.BOTS[p.who] || CC.BOTS.armand;
        row.append(h('button', { class: 'botpick', type: 'button', 'aria-label': 'Changer d’adversaire', onclick: () => pickBot(p.who, S.players.map(q => q.who).filter(Boolean), (id) => {
          const N = botPlayer(id), o = S.players.filter(q => q !== p);
          if (o.some(q => q.color === N.color)) delete N.color; if (o.some(q => q.symbol === N.symbol)) delete N.symbol;
          p.color = p.symbol = undefined; Object.assign(p, N); prefs.lastBot = id; savePrefs(); fillIdentities(); renderSetup();
        }) }, h('span', null, h('b', null, B.name), h('small', null, B.trait)), h('em', { class: 'bot-lv l-' + B.level }, LEVELS[B.level]), ico('down')));
      } else {
        row.append(h('input', { value: p.name, maxlength: 16, placeholder: 'Pseudo', oninput: (e) => { p.name = e.target.value; easterCheck(p.name); } }));
      }
      const humans = S.players.filter(q => !q.bot).length;
      if (!s.team && i > 0 && S.players.length > 2 && !(S.kind === 'local' && !p.bot && humans <= 2) && !(S.kind === 'solo' && p.bot && S.players.filter(q => q.bot).length <= 1)) row.append(h('button', { class: 'rm', 'aria-label': 'Retirer', onclick: () => { S.players.splice(i, 1); renderSetup(); } }, ico('close')));
      pl.append(row);
    });
    $('#fTeam').hidden = S.kind === 'solo';
    segments($('#teamChips'), [[false, 'Chacun pour soi'], [true, 'En équipe']], !!s.team, (v) => { if (!!S.settings.team !== v) { setTeam(v); if (S.kind === 'local') fillIdentities(); } renderSetup(); });
    $('#teamDesc').textContent = s.team ? 'Vous jouez à deux contre deux bots. Les scores de chaque camp s’additionnent.' : S.kind === 'online' ? 'Chaque joueur marque pour lui. Dans le salon, vous pourrez ajouter des bots.' : 'Chaque joueur marque pour lui.';
    const full = S.players.length >= 4;
    $('#btnAddPlayer').hidden = full || S.kind === 'solo';
    $('#btnAddBot').hidden = full;
    $('#btnAddPlayer').onclick = () => { S.players.push({ name: 'Joueur ' + (S.players.filter(q => !q.bot).length + 1) }); fillIdentities(); renderSetup(); };
    $('#btnAddBot').onclick = () => {
      const used = S.players.map(q => q.who);
      S.players.push(botPlayer(['patrice', 'arielle', 'gisele', 'armand', 'bertrand', 'colette'].find(n => !used.includes(n))));
      fillIdentities(); renderSetup();
    };
    // modes
    segments($('#modeChips'), Object.entries(CC.MODES).map(([k, M]) => [k, M.name]), s.mode, (k) => { S.settings.mode = k; renderSetup(); });
    $('#modeDesc').textContent = CC.MODES[s.mode].desc;
    $('#fGoal').hidden = s.mode !== 'duel';
    // en équipe on additionne deux scores : l'objectif double
    const G1 = [300, 500, 800]; if (s.team && G1.includes(s.goal)) s.goal *= 2; else if (!s.team && !G1.includes(s.goal)) s.goal = G1.includes(s.goal / 2) ? s.goal / 2 : 500;
    segments($('#goalChips'), (s.team ? [600, 1000, 1600] : [300, 500, 800]).map(g => [g, g + ' pts']), s.goal, (g) => { S.settings.goal = g; renderSetup(); });
    // plateaux : dessinés une fois par thème, ensuite seul le cadre change
    const bc = $('#boardCards'), look = document.documentElement.dataset.theme + CC.season();
    if (bc.dataset.look !== look) {
      bc.dataset.look = look; bc.innerHTML = '';
      for (const k in CC.BOARDS) {
        const B = CC.BOARDS[k];
        if (B.hidden && !(B.season && B.season === CC.season())) continue;
        const cv = h('canvas', { width: 200, height: 200 });
        drawPreview(cv, k);
        bc[B.season ? 'prepend' : 'append'](h('button', { class: 'bcard' + (B.season ? ' ev' : ''), 'data-board': k, 'data-name': B.name, onclick: () => { const s = S.settings; s.board = k; if (k === 'express' && s.range === 'normal') s.range = 'facile'; renderSetup(); } }, cv, B.name, h('small', null, B.desc)));
      }
    }
    for (const b of bc.children) b.classList.toggle('on', b.dataset.board === s.board);
    segments($('#rangeChips'), Object.entries(CC.RANGES).map(([k, R]) => [k, R.name, 'cibles ' + R.bands.map(b => b[0]).join('·') + '\njetons ' + R.tiles]), s.range, (k) => { S.settings.range = k; renderSetup(); });
    const RH = { facile: 'Petites cibles et petits jetons (1 à 12) : beaucoup de combinaisons, calculs simples.', normal: 'Les cibles et les jetons de la boîte de 1975.', expert: 'Petites cibles mais grands jetons : très peu de combinaisons possibles.' };
    $('#rangeHint').textContent = 'Une carte cible par dizaine. ' + RH[s.range];
    $('#optSecret').checked = !!s.secret;
    setRow($('#optSecretSpinRow'), !!s.secret);
    $('#optSecretSpin').checked = !!s.secretSpin;
    $('#optSecretSpinTxt').textContent = s.mode === 'tournantes' ? 'En Tournantes, il change de dizaine à chaque tour' : 'Une fois réalisé, il passe à la dizaine suivante';
    $('#optHints').checked = !!s.hints;
    $('#optExchange').checked = s.exchangeMax > 3;
    if (!$('#optTimer .sel.open')) $('#optTimer').replaceChildren(picker('Chrono par tour', s.timer || 0, [[0, 'Sans'], [45, '45 s'], [90, '1 min 30'], [180, '3 min']], (v) => { S.settings.timer = v; }));
    $('#optNeutral').checked = !!s.neutral;
    $('#optJokers').checked = !!s.jokers;
    setRow($('#optJokerAutoRow'), !!s.jokers);
    $('#optJokerAuto').checked = !!s.jokerAuto && !s.hardcore;
    $('#optJokerAuto').disabled = !!s.hardcore;
    $('#optHardcore').checked = !!s.hardcore;
    $('#optHints').disabled = !!s.hardcore;
    if (s.hardcore) $('#optHints').checked = false;
  }
  $('#optSecret').onchange = (e) => { S.settings.secret = e.target.checked; renderSetup(); };
  $('#optSecretSpin').onchange = (e) => { S.settings.secretSpin = e.target.checked; };
  $('#optHints').onchange = (e) => { S.settings.hints = e.target.checked; };
  $('#optExchange').onchange = (e) => { S.settings.exchangeMax = e.target.checked ? 7 : 3; };
  $('#optNeutral').onchange = (e) => { S.settings.neutral = e.target.checked; };
  $('#optJokers').onchange = (e) => { S.settings.jokers = e.target.checked; renderSetup(); };
  $('#optJokerAuto').onchange = (e) => { S.settings.jokerAuto = e.target.checked; };
  $('#optHardcore').onchange = (e) => { S.settings.hardcore = e.target.checked; if (e.target.checked) S.settings.hints = false; renderSetup(); };

  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  window.ccPreview = (cv, key) => drawPreview(cv, key);
  function drawPreview(cv, key) {
    const b = CC.buildCells(key), n = b.size, ctx = cv.getContext('2d');
    const W = cv.width, s = W / n, soft = !!ctx.roundRect && 'live' in document.documentElement.dataset;
    ctx.fillStyle = cssVar(soft ? '--paper' : '--frame'); ctx.fillRect(0, 0, W, W);
    const line = cssVar('--cell-line'); ctx.lineWidth = Math.max(0.6, s * 0.04);
    const col = { '': cssVar('--cell'), R2: cssVar('--r2'), R3: cssVar('--r3'), P10: cssVar('--p10'), S: cssVar('--start'), X: cssVar('--blocked') };
    // Dieter : un schéma au trait — grille fine, cases spéciales pleines, ronds quand le plateau est découpé
    if (document.documentElement.dataset.theme === 'dieter') {
      const shaped = b.cells.includes('X'), ink = '#3b3a37'; ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = Math.max(.8, W / 210);
      for (let i = 0; i < n * n; i++) {
        const t = b.cells[i], x = (i % n) * s, y = Math.floor(i / n) * s; if (t === 'X') continue;
        if (t) { const m = shaped ? .14 : .2; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x + s * m, y + s * m, s * (1 - 2 * m), s * (1 - 2 * m), s * .14); else ctx.rect(x + s * m, y + s * m, s * (1 - 2 * m), s * (1 - 2 * m)); ctx.fill(); }
        else if (shaped) { ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * .33, 0, 7); ctx.stroke(); }
      }
      if (!shaped) { ctx.globalAlpha = .75; ctx.lineWidth *= .8; ctx.beginPath(); for (let k = 0; k <= n; k++) { const q = Math.min(W - ctx.lineWidth / 2, Math.max(ctx.lineWidth / 2, k * s)); ctx.moveTo(q, 0); ctx.lineTo(q, W); ctx.moveTo(0, q); ctx.lineTo(W, q); } ctx.stroke(); ctx.globalAlpha = 1; }
      return;
    }
    for (let i = 0; i < n * n; i++) {
      ctx.fillStyle = col[b.cells[i]] || col[''];
      const x = (i % n) * s + 0.6, y = Math.floor(i / n) * s + 0.6, c = s - 1.2;
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, c, c, c * 0.2); ctx.fill(); if (soft && !b.cells[i]) { ctx.strokeStyle = line; ctx.stroke(); } } else ctx.fillRect(x, y, c, c);
    }
  }

  $('#btnStart').onclick = async () => {
    const s = Object.assign({}, S.settings);
    store.set('cc_lastSettings', s);
    if (S.kind === 'online') {
      const name = ($('#myName').value || '').trim().slice(0, 16);
      if (!name) { toast('Choisissez un pseudo'); $('#myName').focus(); return; }
      prefs.name = name; savePrefs();
      $('#btnStart').disabled = true;
      try {
        const lobby = { status: 'lobby', settings: s, host: PID, players: [{ id: PID, name, color: S.me.color, symbol: S.me.symbol }], created: Date.now() };
        if (s.team) for (const id of ['patrice', 'gisele']) lobby.players.push(seatBot(lobby.players, id));
        const r = await Net.create(lobby);
        enterOnline(r.code, lobby, r.version);
      } catch (e) { toast('Erreur : ' + e.message, 4000); }
      $('#btnStart').disabled = false;
      return;
    }
    const players = S.players.map((p, i) => ({ name: (p.name || '').trim().slice(0, 16) || (p.bot ? 'Bot' : 'Joueur ' + (i + 1)), bot: p.bot || null, who: p.who || null, color: p.color, symbol: p.symbol }));
    if (S.kind === 'solo' && players[0].name !== 'Vous') { prefs.name = players[0].name; savePrefs(); }
    const st = CC.newGame(s, players);
    startLocal(S.kind, st);
  };

  // ---------- Parties locales ----------
  function startLocal(kind, st) {
    Net.stop();
    /* partie locale : les parties en ligne restent dans « Mes parties » */
    Object.assign(G, { kind, st, code: null, pending: [], order: [], selected: null, jv: {}, hintsUsed: {}, lastSeenMove: null, ended: false, busy: false, missed: null, ghost: null, ghostTurn: null, ghostBack: false });
    G.lastHuman = undefined; store.del(missKey());
    enterGame();
    saveLocal();
    botHello();
    nextStep();
  }
  function resumeLocal(save) {
    G.kind = save.kind; G.st = save.st;
    Object.assign(G, { missed: store.get(missKey(), null), ghost: null, ghostTurn: null, ghostBack: false, kind: save.kind, st: save.st, code: null, pending: [], order: [], selected: null, jv: {}, hintsUsed: save.hintsUsed || {}, lastSeenMove: save.st.lastMove && save.st.lastMove.turnNo, ended: false, busy: false });
    enterGame();
    nextStep(true);
  }
  const saveKey = () => G.st && G.st.cup !== undefined ? 'cc_cupSave' : 'cc_save';   // une manche de tournoi n'efface pas la partie en cours, ni l'inverse
  function saveLocal() {
    if (G.kind === 'daily') saveDaily();
    if (G.kind === 'solo' || G.kind === 'local') store.set(saveKey(), { kind: G.kind, st: G.st, hintsUsed: G.hintsUsed });
  }
  function humanCount() { return G.st.players.filter(p => !p.bot).length; }

  // Après chaque coup : robot, passage de main, fin
  function nextStep(resuming) {
    clearTimeout(G.botTimer);
    const st = G.st;
    if (st.status === 'over') { render(); setTimeout(showEnd, resuming ? 100 : 900); return; }
    const cur = st.players[st.turn];
    if (G.kind !== 'online' && cur.bot) {
      G.hidden = false;
      render();
      G.botTimer = setTimeout(botPlay, Math.max(650, (G.animUntil || 0) - Date.now() + 350));
      return;
    }
    if (G.kind === 'local' && humanCount() > 1 && !st.settings.team && (G.lastHuman !== st.turn || resuming)) {
      G.hidden = true;
      G.pending = []; G.selected = null;
      render();
      showHandoff();
      return;
    }
    G.hidden = false;
    if (st.settings.team && G.lastHuman !== st.turn) { G.pending = []; G.selected = null; toast('À ' + cur.name + ' de jouer', 1800); }
    if (G.kind === 'local') G.lastHuman = st.turn;
    render();
    maybeTutorial();
  }
  // ---------- Calculs des bots dans un Web Worker (repli : calcul direct) ----------
  let aiWorker = null, aiSeq = 0;
  const aiWait = new Map();
  function aiDirect(type, st, pIdx, opts) {
    if (type === 'daily') return CC.dailyReference(st);
    return type === 'bot' ? CC.botMove(st, pIdx) : CC.findMoves(st, pIdx, opts || {}).slice(0, 5).map(m => ({ placements: m.placements, score: m.score }));
  }
  function ai(type, st, pIdx, opts) {
    return new Promise((resolve) => {
      try {
        if (!aiWorker) {
          aiWorker = new Worker('js/worker.js?v=dev');
          aiWorker.onmessage = (e) => { const f = aiWait.get(e.data.id); if (!f) return; aiWait.delete(e.data.id); f(e.data.error ? null : e.data.res); };
          aiWorker.onerror = () => { for (const f of aiWait.values()) f(null); aiWait.clear(); aiWorker = false; };
        }
        if (aiWorker === false) throw new Error('worker indisponible');
        const id = ++aiSeq;
        aiWait.set(id, (res) => resolve(res || aiDirect(type, st, pIdx, opts)));
        aiWorker.postMessage({ id, type, st, pIdx, opts });
      } catch (e) { resolve(aiDirect(type, st, pIdx, opts)); }
    });
  }
  async function botPlay() {
    const st = G.st, i = st.turn, t0 = Date.now();
    const m = await ai('bot', st, i);
    if (G.st !== st || curScreen !== 'game') return; // partie quittée ou changée pendant la réflexion
    const wait = 500 - (Date.now() - t0);
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    if (G.st !== st) return;
    commit(botApply(st, m));
  }
  function showHandoff() {
    const p = G.st.players[G.st.turn];
    const a = $('#handoffAvatar'); a.innerHTML = ''; a.append(symSvg(p.symbol, '#fff')); a.style.background = p.color;
    $('#handoffName').textContent = 'À ' + p.name + ' de jouer';
    const lm = G.st.log[G.st.log.length - 1];
    $('#handoffMsg').textContent = (lm && G.st.turnNo > 0 ? lm.msg + ' — ' : '') + 'Vos jetons sont cachés.';
    const d = $('#ovHandoff');
    if (dlg.open) dlg.close();
    if (!d.open) d.showModal();
  }
  // le geste retour ne doit pas révéler le chevalet : on bloque la fermeture
  $('#ovHandoff').addEventListener('cancel', (e) => e.preventDefault());
  $('#btnReady').onclick = () => {
    $('#ovHandoff').close();
    G.hidden = false; G.lastHuman = G.st.turn; G.order = [];
    if (G.st.settings.timer) G.st.turnStarted = Date.now();
    render(); sfx.turn(); maybeTutorial();
  };

  // ---------- En ligne ----------
  function enterOnline(code, state, version) {
    rememberGame(code); if (state.status !== 'lobby') meet(state.players);
    store.del('cc_save');
    Object.assign(G, { missed: store.get('cc_miss_' + code, null), ghost: null, ghostTurn: null, ghostBack: false, kind: 'online', st: state, code, pending: [], order: [], selected: null, jv: {}, hintsUsed: store.get('cc_hints_' + code, {}), lastSeenMove: state.lastMove && state.lastMove.turnNo, ended: false, busy: false, hidden: false });
    chatReset();
    Net.watch(code, version, onRemote);
    setTimeout(chatFetch, 400);
    const url = location.pathname + '?join=' + code;
    const fromSetup = curScreen === 'setup';
    if (state.status === 'lobby') { renderLobby(); go('lobby', { replace: fromSetup, url }); }
    else { enterGame({ url }); nextOnline(true); }
  }
  function onRemote(state) {
    if (G.tv) { tvState(state); return; }
    const prev = G.st;
    G.st = state;
    if (prev && prev.turnNo < state.turnNo) noteMissed(prev, state);
    remoteNotice(prev, state);
    if (state.status === 'lobby') { renderLobby(); if (curScreen !== 'lobby') go('lobby', { replace: curScreen === 'game' }); return; }
    if (curScreen !== 'game') { G.ended = false; enterGame(); }
    if (prev && prev.status === 'over' && state.status === 'playing') { G.missed = null; store.del(missKey()); G.ghost = null; G.ghostTurn = null; G.ended = false; closeModal(); G.order = []; G.hintsUsed = {}; chatReset(); toast('Revanche lancée !'); }
    if (prev && prev.status !== 'over' && state.status === 'over') { if (chatOpen) closeModal(); chatReset(); }
    // garde les jetons en cours de pose s'ils sont toujours valides
    const vi = viewerIdx();
    if (vi !== null) {
      const rackIds = state.players[vi].rack.map(t => t.id);
      G.pending = G.pending.filter(p => rackIds.includes(p.id) && !state.tiles[p.i]);
    } else G.pending = [];
    nextOnline();
  }
  // ---------- Écran de télé : le plateau en grand, les téléphones servent de chevalets ----------
  const TV_KEYS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function tvHelp() {
    const addr = (location.host + location.pathname).replace(/\/$/, '');
    modal('Sur la télé', h('div', { class: 'tv-help' },
      h('p', null, 'La télé montre le plateau et les scores. Chacun garde ses jetons sur son téléphone et joue dessus.'),
      h('ol', null, h('li', null, 'Sur la télé ou l’ordinateur, ouvrez le navigateur à l’adresse ', h('b', null, addr)),
        h('li', null, 'Choisissez « Écran de télé », en bas de l’accueil.'),
        h('li', null, 'Tapez le code ', h('b', { class: 'tv-code' }, G.code || '')),
        h('li', null, G.st && G.st.status === 'lobby' ? 'Les autres flashent le QR code sur la télé, puis l’hôte lance la partie.' : 'Continuez à jouer sur les téléphones.')),
      h('p', { class: 'muted' }, 'Le lien direct ouvre l’écran de télé sans taper le code.')), [{ label: 'Fermer' }, { label: 'Copier le lien', cls: 'primary', keep: true, fn: () => copy(location.origin + location.pathname + '?tv=' + (G.code || '')) }]);
  }
  function openTv(code) {
    Net.stop(); clearTimeout(G.botTimer);
    Object.assign(G, { tv: true, kind: 'online', st: null, code: null, pending: [], order: [], selected: null, missed: null, ghost: null, ghostTurn: null, ended: false, busy: false, hidden: false, zoom: 1, lastSeenMove: null, hiddenCells: null, live: null, livePl: null });
    document.documentElement.classList.add('tv'); applyTheme(prefs.theme);
    $('#tvTargets').replaceChildren();
    $('#tvBoard').append($('#boardArea'));
    go('tv', { url: location.pathname + '?tv' + (code ? '=' + code : '') });
    G.tvTimer = setInterval(tvClock, 500);
    keepAwake(true);
    if (code) tvJoin(code); else tvAsk('');
  }
  function tvOff() {
    G.tv = false; G.live = null; clearInterval(G.tvTimer); keepAwake(false);
    document.documentElement.classList.remove('tv'); applyTheme(prefs.theme);
    document.querySelectorAll('.tv-secret').forEach(x => x.remove());
    $('#game').insertBefore($('#boardArea'), $('#info'));
    document.removeEventListener('keydown', tvKey);
  }
  let tvTyped = '';
  function tvAsk(msg) {
    tvTyped = '';
    const o = $('#tvPanel'); o.hidden = false; $('#tvTable').hidden = true;
    const keys = h('div', { class: 'tv-keys' });
    for (const k of TV_KEYS) keys.append(h('button', { type: 'button', onclick: () => tvType(k) }, k));
    keys.append(h('button', { type: 'button', class: 'wide', onclick: () => tvType('<') }, 'Effacer'));
    o.classList.add('ask');
    o.replaceChildren(h('h2', null, 'Code de la partie'), h('p', null, 'Il s’affiche sur le téléphone de celui qui a créé la partie.'), h('div', { class: 'tv-slots', id: 'tvSlots' }), h('p', { class: 'tv-msg', role: 'status' }, msg || ''), keys);
    tvSlots(); keys.firstChild.focus();
    document.removeEventListener('keydown', tvKey); document.addEventListener('keydown', tvKey);
  }
  function tvSlots() { $('#tvSlots').replaceChildren(...[0, 1, 2, 3, 4].map(i => h('span', { class: tvTyped[i] ? 'on' : '' }, tvTyped[i] || ''))); }
  function tvType(k) {
    if (k === '<') tvTyped = tvTyped.slice(0, -1); else if (tvTyped.length < 5) tvTyped += k;
    clack(.6, 1.1); tvSlots();
    if (tvTyped.length === 5) tvJoin(tvTyped);
  }
  function tvKey(e) {
    if (curScreen !== 'tv' || !$('#tvSlots') || $('#tvPanel').hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (e.key === 'Backspace') { e.preventDefault(); tvType('<'); return; }
    if (k.length === 1 && TV_KEYS.includes(k)) { e.preventDefault(); tvType(k); return; }
    // télécommande : les flèches se déplacent dans le clavier
    const B = [...document.querySelectorAll('.tv-keys button')], i = B.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[e.key];
    if (d && i >= 0) { e.preventDefault(); B[Math.max(0, Math.min(B.length - 1, i + d))].focus(); }
  }
  async function tvJoin(code) {
    code = String(code).toUpperCase();
    try {
      const g = await Net.get(code);
      if (!G.tv) return;
      if (!g) { tvAsk('Aucune partie avec le code ' + code + '.'); return; }
      document.removeEventListener('keydown', tvKey);
      G.code = code; G.lastSeenMove = g.state.lastMove ? g.state.lastMove.turnNo : null;
      try { history.replaceState(history.state, '', location.pathname + '?tv=' + code); } catch (e) {}
      Net.watch(code, g.version, onRemote);
      tvState(g.state);
    } catch (e) { if (G.tv) tvAsk('Connexion impossible : vérifiez le réseau de la télé.'); }
  }
  function tvState(state) {
    const prev = G.st; G.st = state;
    if (prev && prev.status === 'over' && state.status === 'playing') G.lastSeenMove = null;
    const o = $('#tvPanel'), lobby = state.status === 'lobby';
    o.classList.remove('ask');
    $('#tvTable').hidden = lobby;
    if (lobby) {
      o.hidden = false;
      o.replaceChildren(h('h2', null, 'Rejoignez la partie'), h('div', { class: 'tv-lobby' }, h('div', { class: 'tv-qr' }, qrSvg(inviteLink(G.code))),
        h('div', null, h('p', null, 'Flashez avec votre téléphone, ou entrez le code'), h('div', { class: 'tv-slots' }, ...[...G.code].map(c => h('span', { class: 'on' }, c))),
          h('ul', { class: 'tv-pl' }, ...state.players.map(p => h('li', null, avatar(p), p.name))), h('p', { class: 'tv-msg' }, state.players.length < 2 ? 'En attente des joueurs…' : 'L’hôte peut lancer la partie.'))));
      return;
    }
    o.hidden = true;
    if (!prev || prev.status === 'lobby' || !prev.players || prev.size !== state.size) sizeBoard();
    const lm = state.lastMove, isNew = lm && prev && prev.players && lm.turnNo !== G.lastSeenMove;
    animateLast();
    if (!prev || prev.turnNo !== state.turnNo || state.status !== 'playing') G.live = null;
    render(); tvSide(); tvLive();
    if (isNew && lm.kind === 'play') tvSecret(lm);
    if (state.status === 'over') setTimeout(() => { if (G.tv && G.st === state) tvEnd(); }, Math.max(1200, (G.animUntil || 0) - Date.now()));
  }
  function tvSide() {
    const st = G.st, lm = st.lastMove;
syncCards($('#tvTargets'), st.targets.map((t, k) => ({ k: 'c' + k, v: t, band: st.bands[k] ? st.bands[k].join('–') : '' })));
    const now = (i) => st.turn === i && st.status === 'playing';
    // en équipe : un carton par camp, avec le total en grand
    if (st.settings.team) $('#tvScores').replaceChildren(...CC.sides(st).map((g) => { const P = g.map(i => st.players[i]), on = g.find(now); return h('div', { class: 'tvp duo' + (on !== undefined ? ' turn' : ''), style: '--pc:' + P[on === undefined ? 0 : g.indexOf(on)].color }, h('div', { class: 'duo-av' }, ...P.map((p, k) => avatar(p, now(g[k]) ? 'now' : ''))),
      h('span', null, P.map(p => p.name).join(' et '), h('small', null, on !== undefined ? 'À ' + st.players[on].name + ' de jouer' : P.map(p => p.score).join(' + '))), h('b', null, String(P.reduce((a, p) => a + p.score, 0)))); }));
    else $('#tvScores').replaceChildren(...st.players.map((p, i) => h('div', { class: 'tvp' + (st.turn === i && st.status === 'playing' ? ' turn' : ''), style: '--pc:' + p.color }, avatar(p), h('span', null, p.name, h('small', null, st.turn === i && st.status === 'playing' ? 'À vous de jouer' : p.rack.length + ' jeton' + (p.rack.length > 1 ? 's' : ''))), h('b', null, String(p.score)))));
    $('#tvLast').textContent = lm && st.turnNo ? st.log.filter(e => e.p === lm.p).slice(-1).map(e => e.msg)[0] || '' : 'La partie commence !';
    const bag = $('#tvBag'), nb = String(st.bag.length);
    if (bag.lastChild.textContent !== nb) { bag.lastChild.textContent = nb; bag.classList.remove('pulse'); void bag.offsetWidth; bag.classList.add('pulse'); }
    bag.setAttribute('aria-label', nb + ' jetons dans la pioche');
    $('#tvCode').textContent = 'Partie ' + G.code;
    tvClock();
  }
  // un chiffre secret vient d'être réalisé : il se dévoile quelques secondes
  function tvSecret(lm) {
    const e = G.st.log.filter(x => x.t === 'play' && x.p === lm.p && x.n === lm.turnNo).pop(), hit = e && (e.sums || []).find(x => String(x).includes('★'));
    if (!hit) return;
    const p = G.st.players[lm.p], v = parseInt(hit, 10);
    const el = h('div', { class: 'tv-secret', role: 'status' }, h('div', { class: 'targets' }, h('div', { class: 'tcard secret' }, h('span', null, String(v)), h('small', null, '★'))), h('p', null, 'Chiffre secret de ', h('b', null, p.name)));
    setTimeout(() => { if (!G.tv) return; document.querySelectorAll('.tv-secret').forEach(x => x.remove()); $('#tv').append(el); sfx.bingo(); setTimeout(() => el.classList.add('out'), 5000); setTimeout(() => el.remove(), 5500); }, Math.max(1300, (G.animUntil || 0) - Date.now()));
  }
  // thème de la télé, indépendant de celui du téléphone
  function tvThemes() {
    const g = h('div', { class: 'themes' });
    for (const k in THEMES) if (k !== 'auto') g.append(themeCard(k, resolveTheme(prefs.tvTheme || prefs.theme) === k, (e) => {
      prefs.tvTheme = k; savePrefs(); applyTheme(k);
      g.querySelectorAll('.thcard').forEach(c => c.classList.toggle('on', c === e.currentTarget));
      if (G.st && G.st.players && G.st.status !== 'lobby') { render(); tvSide(); }
    }));
    g.addEventListener('keydown', (e) => { const L = [...g.children], i = L.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[e.key]; if (d && i >= 0) { e.preventDefault(); L[Math.max(0, Math.min(L.length - 1, i + d))].focus(); } });
    modal('Thème de la télé', g, [{ label: 'Fermer' }]);
    setTimeout(() => { const on = g.querySelector('.on'); if (on) on.focus(); }, 60);
  }
  function tvClock() {
    const st = G.st, el = $('#tvTimer'); if (!G.tv || !st || !st.settings || !st.settings.timer || st.status !== 'playing') { el.hidden = true; return; }
    const left = Math.max(0, Math.ceil(st.settings.timer - (Date.now() - st.turnStarted) / 1000));
    el.hidden = false; el.textContent = left + ' s'; el.classList.toggle('low', left <= 10);
  }
  function tvEnd() {
    const st = G.st, o = $('#tvPanel');
    const L = st.players.map((p, i) => Object.assign({ i }, p)).sort((a, b) => b.score - a.score);
    o.hidden = false;
    const quit = (p) => p.score <= -9999, even = st.winners.length === st.players.length, curve = curveBox(st);
    const rows = st.settings.team ? CC.sides(st).map(g => ({ P: g.map(i => st.players[i]), w: st.winners.includes(g[0]) })).map(x => Object.assign(x, { q: x.P.some(quit), s: x.P.reduce((a, p) => a + p.score, 0) })).sort((a, b) => b.s - a.s)
      .map(x => h('li', { class: x.w ? 'win' : '' }, h('div', { class: 'duo-av' }, ...x.P.map(p => avatar(p))), h('span', null, x.P.map(p => p.name).join(' et '), h('small', null, x.P.map(p => quit(p) ? 'abandon' : p.score).join(' + '))), h('b', null, x.q ? 'abandon' : x.s + ' pts')))
      : L.map(p => h('li', { class: st.winners.includes(p.i) ? 'win' : '' }, avatar(p), h('span', null, p.name), h('b', null, quit(p) ? 'abandon' : p.score + ' pts')));
    o.replaceChildren(h('h2', null, even ? 'Égalité !' : st.winners.map(i => st.players[i].name).join(' et ') + (st.winners.length > 1 ? ' gagnent !' : ' gagne !')),
      h('div', { class: 'tv-fin' + (curve ? ' two' : '') }, h('ol', { class: 'tv-rank' }, ...rows), curve),
      h('p', { class: 'tv-msg' }, 'Pour rejouer, touchez « Revanche » sur un téléphone.'), h('button', { class: 'btn', onclick: () => { o.hidden = true; } }, 'Revoir le plateau'));
    sfx.bingo();
  }

  // ---------- Notifications : un coup joué par un autre joueur, un ami qui rejoint ----------
  async function notify(title, body) {
    if (!prefs.notif || !('Notification' in window) || Notification.permission !== 'granted') return;
    if (!document.hidden) return; // l'appli est à l'écran : le son et l'animation suffisent
    if (prefs.push) return; // le serveur s'en charge déjà (notification push)
    const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'cc-' + (G.code || 'jeu'), renotify: true, data: { url: G.code ? inviteLink(G.code) : location.href } };
    try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, opts); }
    catch (e) { try { new Notification(title, opts); } catch (e2) {} }
  }
  function b64uToBytes(s) { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
  // abonnement aux notifications push : elles arrivent même quand le jeu est fermé
  async function ensurePush(quiet) {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || Notification.permission !== 'granted') return false;
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToBytes(Net.vapidPublic) });
      await Net.subscribePush(PID, sub.toJSON());
      prefs.push = true; savePrefs();
      return true;
    } catch (e) { if (!quiet) toast('Notifications appli fermée indisponibles ici : vous serez prévenu tant que le jeu reste ouvert.', 5000); prefs.push = false; savePrefs(); return false; }
  }
  async function dropPush() {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await Net.unsubscribePush(sub.endpoint); await sub.unsubscribe(); }
    } catch (e) {}
    prefs.push = false; savePrefs();
  }
  async function toggleNotifs() {
    if (prefs.notif) { prefs.notif = false; savePrefs(); dropPush(); toast('Notifications désactivées'); return; }
    if (!('Notification' in window)) { toast('Ce navigateur ne gère pas les notifications. Sur iPhone, installez d’abord le jeu sur l’écran d’accueil.', 5000); return; }
    let perm = Notification.permission;
    if (perm === 'default') { try { perm = await Notification.requestPermission(); } catch (e) {} }
    if (perm !== 'granted') { toast('Notifications refusées : autorisez-les dans les réglages du téléphone pour ce site.', 5000); return; }
    prefs.notif = true; savePrefs();
    const push = await ensurePush(false);
    toast(push ? 'Notifications activées, même quand le jeu est fermé.' : 'Notifications activées tant que le jeu reste ouvert.', 3800);
  }
  function remoteNotice(prev, state) {
    if (!prev || !prev.players) return;
    if (state.status === 'lobby' && prev.status === 'lobby' && state.players.length > prev.players.length) {
      const nw = state.players[state.players.length - 1];
      if (nw.id !== PID) notify('Somme Toute', nw.name + ' a rejoint la partie ' + G.code + '.');
      return;
    }
    if (prev.status === 'lobby' && state.status === 'playing') { notify('Somme Toute', 'La partie commence !'); return; }
    const lm = state.lastMove;
    if (!lm || (prev.lastMove && prev.lastMove.turnNo === lm.turnNo)) return;
    const who = state.players[lm.p], me = state.players.findIndex(p => p.id === PID);
    if (!who || lm.p === me) return;
    const what = lm.kind === 'play' ? who.name + ' a joué : +' + lm.score + ' pts' : lm.kind === 'exchange' ? who.name + ' a échangé des jetons' : who.name + ' a passé son tour';
    if (state.status === 'over') notify('Partie terminée', what);
    else notify(state.turn === me ? 'À vous de jouer !' : 'Somme Toute', what + (state.turn === me ? '. C’est votre tour.' : '.'));
  }

  function nextOnline(first) {
    const st = G.st;
    animateLast();
    render();
    if (st.status === 'over') { if (!G.ended) setTimeout(showEnd, first ? 100 : 900); return; }
    if (myTurn()) maybeTutorial();
    if (myTurn() && !first) { sfx.turn(); document.title = '▶ À vous ! — Somme Toute'; }
    else document.title = 'Somme Toute';
    botOnline();
  }
  // Bots en ligne : ils n'ont pas de téléphone, ce sont ceux des joueurs qui calculent leur coup.
  // Celui qui vient de jouer s'en charge ; les autres prennent le relais s'il s'est déconnecté. Le verrou de version évite les doublons.
  const isBotId = (id) => /^BOT_/.test(id || '');
  function botOnline() {
    clearTimeout(G.botTimer); const st = G.st, vi = viewerIdx(); if (G.kind !== 'online' || G.tv || st.status !== 'playing' || !st.players[st.turn].bot || vi === null) return;
    const last = st.log.filter(e => e.p !== undefined && !st.players[e.p].bot).pop(), lead = last ? last.p === vi : st.host === PID;
    G.botTimer = setTimeout(async () => {
      if (G.st !== st || G.kind !== 'online' || G.busy) return;
      const m = await ai('bot', st, st.turn); if (G.st !== st || G.kind !== 'online' || !Net.code) return;
      const nx = botApply(st, m); let v = null; try { v = await Net.push(nx); } catch (e) { if (G.st === st) G.botTimer = setTimeout(botOnline, 4000); return; }   // hors ligne : on réessaie
      if (v && G.st === st) onRemote(nx);
    }, lead ? Math.max(900, (G.animUntil || 0) - Date.now() + 500) : 5000 + vi * 2500);
  }
  function botApply(st, m) {
    const i = st.turn; let r = m && m.type === 'play' ? CC.play(st, i, m.placements) : m && m.type === 'exchange' ? CC.exchange(st, i, m.ids) : null;
    return (r && r.ok ? r : CC.pass(st, i)).state;
  }
  // partie en attente sur un bot alors que tout le monde a fermé le jeu : l'accueil le fait jouer
  let nudging = false;
  async function botNudge(code) {
    if (nudging) return; nudging = true;
    try { for (let k = 0; k < 3; k++) { const g = await Net.get(code); if (!g || g.state.status !== 'playing' || !g.state.players[g.state.turn].bot || Net.code === code) break;
      const nx = botApply(g.state, await ai('bot', g.state, g.state.turn)); if (await Net.update(code, nx, g.version) === -1) break; Net.notifyServer(code); if (!nx.players[nx.turn].bot) { renderMyGames(); break; } } } catch (e) {}
    nudging = false;
  }
  function inviteLink(code) { return location.origin + location.pathname + '?join=' + code; }
  // ---------- QR code d'invitation ----------
  function qrSvg(text) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'QR code du lien d’invitation');
    window.ccLoad('vendor/qrcode-2.0.4.js').then(() => drawQr(svg, text)).catch(() => {});
    return svg;
  }
  function drawQr(svg, text) {
    const NS = svg.namespaceURI, qr = window.qrcode(0, 'M');
    qr.addData(text); qr.make();
    const n = qr.getModuleCount(), q = 4, size = n + q * 2;
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z';
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('shape-rendering', 'crispEdges');
    const bg = document.createElementNS(NS, 'rect'); bg.setAttribute('width', size); bg.setAttribute('height', size); bg.setAttribute('fill', '#fff');
    const path = document.createElementNS(NS, 'path'); path.setAttribute('d', d); path.setAttribute('fill', '#1a120a');
    svg.append(bg, path);
  }
  // écran allumé tant que le QR est affiché, pour que les amis aient le temps de flasher
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); }
      if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) { wakeLock = null; }
  }
  function showQr() {
    if (!G.code) return;
    const url = inviteLink(G.code);
    const body = h('div', { class: 'qr-big' },
      h('div', { class: 'qr-frame' }, qrSvg(url)),
      h('div', { class: 'qr-code-txt' }, G.code),
      h('p', null, 'Vos amis ouvrent l’appareil photo de leur téléphone et visent ce code. La partie s’ouvre directement.'));
    modal('Flashez pour rejoindre', body, [{ label: 'Copier le lien', fn: () => copy(url) }, { label: 'Fermer', cls: 'primary' }]);
    keepAwake(true);
    dlg.addEventListener('close', () => keepAwake(false), { once: true });
  }
  $('#lobbyQr').onclick = showQr;
  function renderLobby() {
    const st = G.st;
    $('#lobbyCode').textContent = G.code;
    $('#lobbyLink').textContent = inviteLink(G.code);
    const qi = $('#lobbyQrImg');
    if (qi.dataset.code !== G.code) { qi.innerHTML = ''; qi.append(qrSvg(inviteLink(G.code))); qi.dataset.code = G.code; }
    const ul = $('#lobbyPlayers'); ul.innerHTML = '';
    st.players.forEach((p) => {
      const mine = p.id === PID;
      const av = avatar(p, '', mine ? () => pickIdentity(p, takenBy(st.players, p), (c) => mutateLobby(lb => { const me = lb.players.find(q => q.id === PID); if (me) Object.assign(me, c); prefs.color = c.color; prefs.symbol = c.symbol; savePrefs(); })) : null);
      if (p.bot) { const B = CC.BOTS[p.who], host = st.host === PID;
        ul.append(h('li', { class: 'lb-bot' }, av, h('span', null, p.name, h('small', null, 'bot · ' + LEVELS[p.bot].toLowerCase())), !host ? null : st.settings.team ? h('button', { class: 'btn small', onclick: () => pickBot(p.who, st.players.map(q => q.who).filter(Boolean), (id) => mutateLobby(lb => { const k = lb.players.findIndex(q => q.id === p.id); if (k >= 0) lb.players[k] = seatBot(lb.players.filter(q => q.id !== p.id), id); })) }, 'Changer')
          : h('button', { class: 'rm', 'aria-label': 'Retirer ' + B.name, onclick: () => mutateLobby(lb => { lb.players = lb.players.filter(q => q.id !== p.id); }) }, ico('close')))); return; }
      ul.append(h('li', null, av, p.name, p.id === st.host ? h('span', { class: 'lbl', style: 'margin-left:6px' }, 'hôte') : '', mine ? h('span', { class: 'you' }, 'vous') : null));
    });
    ul.append(h('li', { class: 'tip' }, 'Touchez votre pastille pour changer de couleur et de symbole.'));
    $('#lobbyCount').textContent = '(' + st.players.length + '/4)';
    const isHost = st.host === PID;
    $('#btnLaunch').hidden = !isHost;
    $('#btnLaunch').disabled = !lobbyReady(st); $('#btnLobbyBot').hidden = !isHost || !!st.settings.team || st.players.length >= 4;
    const lw = $('#lobbyWait'); lw.innerHTML = '';
    const ready = isHost && lobbyReady(st);
    const [title, sub] = !isHost ? ['En attente du lancement', 'L’hôte lance la partie quand tout le monde est là.']
      : ready && st.settings.team ? ['Votre équipe est prête', 'Vous jouez à deux contre les deux bots.']
      : st.settings.team ? ['En attente de votre coéquipier', 'Faites flasher le QR code ou envoyez-lui le lien.']
      : ready ? ['Tout le monde est là ?', 'Lancez la partie, ou attendez d’autres joueurs (jusqu’à 4).']
      : ['En attente des autres joueurs', 'Faites flasher le QR code ou envoyez le lien à vos amis.'];
    lw.classList.toggle('ready', ready);
    lw.append(h('span', { class: 'wait-dot', 'aria-hidden': 'true' }), h('span', { class: 'wait-txt' }, h('b', null, title), h('small', null, sub)));
    const s = st.settings;
    const ls = $('#lobbySettings'); ls.innerHTML = '';
    ls.append(h('div', null, h('b', null, 'Règles : '), (s.team ? 'En équipe contre deux bots · ' : '') + CC.MODES[s.mode].name + (s.mode === 'duel' ? ' (' + s.goal + ' pts)' : '') + ' · Plateau ' + CC.BOARDS[s.board].name + ' · Cibles ' + CC.RANGES[s.range].name.toLowerCase() + ' (' + CC.RANGES[s.range].bands.map(b => b[0] + '–' + b[1]).join(' · ') + ')'));
    ls.append(h('div', null, [s.secret ? (s.secretSpin ? 'Secret tournant' : 'Cibles secrètes') : null, s.rack !== 6 ? s.rack + ' jetons' : null, s.timer ? 'Chrono ' + s.timer + ' s' : null, s.hardcore ? 'Hardcore' : (s.hints ? 'Indices' : 'Sans indice'), s.neutral ? 'Pions neutres' : null, s.jokers ? ('2 jokers ★' + (s.jokerAuto && !s.hardcore ? ' (valeur auto)' : '')) : null].filter(Boolean).join(' · ')));
  }
  // modifie le salon en relisant la dernière version (plusieurs joueurs peuvent écrire en même temps)
  async function mutateLobby(fn) {
    try {
      for (let k = 0; k < 5; k++) {
        const g = await Net.get(G.code);
        if (!g || g.state.status !== 'lobby') return;
        fn(g.state);
        const v = await Net.update(G.code, g.state, g.version);
        if (v !== -1) { Net.version = v; G.st = g.state; renderLobby(); if (Net.channel) Net.channel.send({ type: 'broadcast', event: 'v', payload: { v } }); return; }
      }
      toast('Le salon est très demandé, réessayez.');
    } catch (e) { toast('Connexion perdue : ' + e.message, 4000); }
  }
  $('#btnShare').onclick = async () => {
    const url = inviteLink(G.code);
    const text = 'On fait une partie de Somme Toute ? Code : ' + G.code;
    if (navigator.share) { try { await navigator.share({ title: 'Somme Toute', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copy(text + '\n' + url);
  };
  $('#btnCopy').onclick = () => copy(inviteLink(G.code));
  function copy(t, done = 'Lien copié !') {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast(done), () => {
      const ta = h('textarea', null, t); document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast(done); } catch (e) { toast(t, 6000); } ta.remove();
    });
  }
  $('#lobbyBack').onclick = () => {
    modal('Quitter le salon ?', h('p', null, 'Vous pourrez revenir avec le code ' + G.code + '.'), [
      { label: 'Rester' }, { label: 'Quitter', cls: 'primary', fn: goHome }]);
  };
  const people = (lb) => lb.players.filter(p => !p.bot);
  const lobbyReady = (lb) => lb.settings.team ? people(lb).length === 2 && lb.players.length === 4 : lb.players.length >= 2;
  // en équipe : un joueur, un bot, un joueur, un bot
  function seats(lb) { const H = people(lb), B = lb.players.filter(p => p.bot); return lb.settings.team ? [H[0], B[0], H[1], B[1]] : lb.players; }
  // un bot prend la couleur et le symbole encore libres
  function seatBot(list, id) { const b = Object.assign({ id: 'BOT_' + id.toUpperCase() }, botPlayer(id)), T = takenBy(list); if (T.colors.includes(b.color)) b.color = CC.PLAYER_COLORS.find(c => !T.colors.includes(c)); if (T.symbols.includes(b.symbol)) b.symbol = CC.SYMBOLS.find(x => !T.symbols.includes(x)); return b; }
  $('#btnLobbyBot').onclick = () => pickBot(null, G.st.players.map(p => p.who).filter(Boolean), (id) => mutateLobby(lb => { if (lb.players.length < 4 && !lb.players.some(p => p.who === id)) lb.players.push(seatBot(lb.players, id)); }));
  $('#btnLaunch').onclick = async () => {
    const lb = G.st;
    if (!lobbyReady(lb)) return;
    $('#btnLaunch').disabled = true;
    const st = CC.newGame(lb.settings, seats(lb).map(p => ({ id: p.id, name: p.name, bot: p.bot, who: p.who, color: p.color, symbol: p.symbol })));
    st.host = lb.host;
    const ok = await safePush(st);
    if (ok) { G.st = st; enterGame(); nextOnline(true); sfx.turn(); }
    $('#btnLaunch').disabled = false;
  };
  async function safePush(st) {
    try {
      const ok = await Net.push(st);
      if (!ok) toast('Un autre joueur a agi en même temps, la partie a été mise à jour.');
      return ok;
    } catch (e) { toast('Connexion perdue : ' + e.message, 4000); return false; }
  }

  // Rejoindre : code + pseudo + pion, modifiables à chaque fois (pions déjà pris grisés)
  async function joinDialog(prefill) {
    let taken = { colors: [], symbols: [] }, hostName = '';
    if (prefill) {
      try {
        const g = await Net.get(prefill.toUpperCase());
        if (g && g.state) { taken = { colors: g.state.players.map(q => q.color), symbols: g.state.players.map(q => q.symbol) }; hostName = (g.state.players[0] || {}).name || ''; }
      } catch (e) {}
    }
    const code = h('input', { class: 'join-code', maxlength: 5, placeholder: 'CODE', value: prefill || '', autocapitalize: 'characters' });
    const ed = profileEditor({ name: prefs.name, color: prefs.color, symbol: prefs.symbol }, taken);
    const body = h('div', null, h('p', { class: 'muted' }, prefill ? (hostName ? hostName + ' vous invite. ' : '') + 'Choisissez votre pseudo et votre pion.' : 'Entrez le code reçu de votre ami.'), prefill ? null : code, prefill ? null : h('div', { style: 'height:10px' }), ed.el);
    modal('Rejoindre ' + (prefill ? 'la partie ' + prefill.toUpperCase() : 'une partie'), body, [{ label: 'Rejoindre', cls: 'primary', keep: true, fn: () => {
      const c = code.value.trim().toUpperCase(), p = ed.get();
      if (c.length < 4) { toast('Code incomplet'); return; }
      if (!p.name) { toast('Choisissez un pseudo'); ed.name.focus(); return; }
      saveProfile(p); closeModal(); joinFlow(c, false, true);
    } }]);
    setTimeout(() => (prefill ? ed.name : code).focus(), 100);
  }
  async function joinFlow(code, silent, confirmed) {
    code = code.toUpperCase();
    toast('Connexion à la partie ' + code + '…');
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const g = await Net.get(code);
        if (!g) { toast('Partie ' + code + ' introuvable.', 3500); forgetGame(code); refreshHome(); return; }
        const st = g.state;
        const inside = st.players.some(p => p.id === PID);
        if (inside || st.status !== 'lobby') {
          if (!inside) toast('La partie a déjà commencé : vous la suivez en spectateur.', 3500);
          enterOnline(code, st, g.version); return;
        }
        // table pleine : un joueur prend la place d'un bot, sauf en équipe où les deux bots sont les adversaires
        if (st.settings.team ? people(st).length >= 2 : st.players.length >= 4) { const k = st.settings.team ? -1 : st.players.findIndex(p => p.bot); if (k < 0) { toast(st.settings.team ? 'Cette équipe est déjà complète.' : 'Le salon est complet (4 joueurs).', 3500); return; } st.players.splice(k, 1); }
        if (!prefs.name || !confirmed) { joinDialog(code); return; }
        const usedC = st.players.map(q => q.color), usedS = st.players.map(q => q.symbol);
        const color = prefs.color && !usedC.includes(prefs.color) ? prefs.color : CC.PLAYER_COLORS.find(c => !usedC.includes(c));
        const symbol = prefs.symbol && !usedS.includes(prefs.symbol) ? prefs.symbol : CC.SYMBOLS.find(x => !usedS.includes(x));
        st.players.push({ id: PID, name: prefs.name, color, symbol });
        const v = await Net.update(code, st, g.version);
        if (v !== -1) { Net.notifyServer(code, 'join'); enterOnline(code, st, v);
          // l'hôte voit l'arrivée tout de suite, sans attendre sa prochaine relève
          for (const t of [700, 2000]) setTimeout(() => { if (Net.code === code && Net.channel && Net.live) Net.channel.send({ type: 'broadcast', event: 'v', payload: { v } }); }, t); return; }
      }
      toast('Le salon est très demandé, réessayez.');
    } catch (e) { if (!silent) toast('Erreur réseau : ' + e.message, 4000); else toast('Impossible de rejoindre : ' + e.message, 4000); }
  }

  // ---------- Écran de jeu ----------
  function enterGame(opts) {
    opts = opts || {};
    $('#targets').replaceChildren();
    G.zoom = 1; $('#btnZoom').classList.remove('show'); syncZoomBtn(); syncZoomMap();
    // « au début de la partie » : J+M ou M+J dans les joueurs → pluie de cœurs
    if (G.st && G.st.turnNo === 0 && G.st.players.some(p => isJM(p.name))) setTimeout(heartRain, 500);
    if (curScreen !== 'game') go('game', { replace: curScreen === 'setup' || curScreen === 'lobby', url: opts.url });
    else { sizeBoard(); render(); }
  }

  function sizeBoard() {
    if (!G.st || (curScreen !== 'game' && curScreen !== 'tv')) return;
    const area = $('#boardArea'), n = G.st.size;
    const w = area.clientWidth - 12, hgt = area.clientHeight - (G.tv ? 20 : 26); // place laissée à l’ombre du plateau
    if (w <= 0 || hgt <= 0) return;
    const fit = Math.max(160, Math.min(w, hgt)), px = Math.min(3, Math.max(1, Math.round(devicePixelRatio || 1))); // cases calées sur les pixels réels
    const cs = Math.max(8, Math.floor((fit * G.zoom - 23 - 2 * (n - 1)) / n * px) / px);
    const b = $('#board');
    b.style.setProperty('--cs', cs + 'px');
    setHoles();
    b.style.gridTemplateColumns = 'repeat(' + n + ',' + cs + 'px)';
    b.style.gridAutoRows = cs + 'px';
  }
  // le plateau se recalcule dès que sa zone change de taille (rotation, clavier, barre d'adresse)
  new ResizeObserver(() => sizeBoard()).observe($('#boardArea'));

  // ---------- Zoom : pincer à deux doigts, double-tap, Ctrl+molette ----------
  const ZMAX = 2.6;
  let pillT;
  function setZoom(z, cx, cy) {
    const sc = $('#boardScroll'), r = sc.getBoundingClientRect();
    z = Math.min(ZMAX, Math.max(1, z));
    const old = G.zoom;
    if (Math.abs(z - old) < 0.005) return;
    if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const px = cx - r.left + sc.scrollLeft, py = cy - r.top + sc.scrollTop;
    G.zoom = z; sizeBoard();
    const k = z / old;
    sc.scrollLeft = px * k - (cx - r.left);
    sc.scrollTop = py * k - (cy - r.top);
    // la bulle s'affiche pendant le zoom puis disparaît au bout d'une demi-seconde
    const pill = $('#btnZoom');
    pill.hidden = false;
    pill.textContent = '× ' + z.toFixed(1).replace('.', ',');
    pill.classList.add('show');
    clearTimeout(pillT);
    pillT = setTimeout(() => pill.classList.remove('show'), 500);
    syncZoomBtn();
    syncZoomMap();
  }
  // en zoom : bords du plateau en fondu + mini-carte qui montre la partie visible
  let mapT;
  function syncZoomMap() {
    const area = $('#boardArea'), sc = $('#boardScroll'), map = $('#zoomMap');
    const z = G.zoom > 1.05;
    area.classList.toggle('zoomed', z);
    map.hidden = !z;
    clearTimeout(mapT);
    if (!z) { map.classList.remove('show'); return; }
    map.classList.add('show');
    mapT = setTimeout(() => map.classList.remove('show'), 600);
    const b = $('#board'), W = b.offsetWidth, H = b.offsetHeight; if (!W) return;
    const ox = b.offsetLeft, oy = b.offsetTop;
    const x = Math.max(0, (sc.scrollLeft - ox) / W), y = Math.max(0, (sc.scrollTop - oy) / H);
    const w = Math.min(1, sc.clientWidth / W), hh = Math.min(1, sc.clientHeight / H);
    const i = map.querySelector('i');
    i.style.left = (Math.min(x, 1 - w) * 100) + '%'; i.style.top = (Math.min(y, 1 - hh) * 100) + '%';
    i.style.width = (w * 100) + '%'; i.style.height = (hh * 100) + '%';
  }
  $('#boardScroll').addEventListener('scroll', () => { if (G.zoom > 1.05) requestAnimationFrame(syncZoomMap); }, { passive: true });
  $('#zoomMap').onclick = () => setZoom(1);
  // bouton loupe au-dessus du plateau (option du menu) : zoom ×2 / plateau entier
  function syncZoomBtn() {
    const b = $('#btnZoomFix');
    b.hidden = !prefs.zoomBtn;
    b.classList.toggle('zoomed', G.zoom > 1.05);
    b.setAttribute('aria-label', G.zoom > 1.05 ? 'Revenir au plateau entier' : 'Zoomer sur le plateau');
  }
  $('#btnZoomFix').onclick = () => {
    if (G.zoom > 1.05) { setZoom(1); return; }
    const sc = $('#boardScroll'), r = sc.getBoundingClientRect();
    let cx, cy;
    // zoome là où l'on joue : jetons en cours de pose, sinon dernier coup, sinon le centre
    const focus = G.pending.length ? G.pending[0].i : (G.st.lastMove && G.st.lastMove.cells ? G.st.lastMove.cells[0] : null);
    if (focus !== null && focus !== undefined) { const cell = $('#board').children[focus].getBoundingClientRect(); cx = cell.left + cell.width / 2; cy = cell.top + cell.height / 2; }
    setZoom(2, cx, cy);
  };
  (function () {
    const sc = $('#boardScroll');
    const pts = new Map();
    let pinch = null, lastTap = null;
    sc.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, t: Date.now(), x0: e.clientX, y0: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: G.zoom };
        if (drag) { ghost.hidden = true; softEnd(); drag.el.classList.remove('dragging'); drag = null; }
      }
    });
    sc.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      p.x = e.clientX; p.y = e.clientY;
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        setZoom(pinch.z * d / pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    });
    const end = (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      pts.delete(e.pointerId);
      if (pts.size < 2) { if (pinch) lastTap = null; pinch = null; }
      // double-tap (sans jeton sélectionné) : zoom avant / retour au plateau entier
      const still = Math.hypot(p.x - p.x0, p.y - p.y0) < 12 && Date.now() - p.t < 280;
      if (!still || pts.size || G.selected !== null || e.target.closest('.tile.pending')) { lastTap = null; return; }
      if (lastTap && Date.now() - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
        setZoom(G.zoom > 1.05 ? 1 : 2, e.clientX, e.clientY); lastTap = null;
      } else lastTap = { t: Date.now(), x: e.clientX, y: e.clientY };
    };
    sc.addEventListener('pointerup', end);
    sc.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; });
    sc.addEventListener('wheel', (e) => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(G.zoom * (e.deltaY < 0 ? 1.12 : 0.89), e.clientX, e.clientY); }, { passive: false });
  })();

  function rackOf(i) { return i === null || i === undefined ? [] : G.st.players[i].rack; }
  function orderedRack() {
    const vi = viewerIdx();
    const rack = rackOf(vi);
    const ids = rack.map(t => t.id);
    G.order = G.order.filter(id => ids.includes(id));
    for (const id of ids) if (!G.order.includes(id)) G.order.push(id);
    const used = new Set(G.pending.map(p => p.id));
    return G.order.filter(id => !used.has(id)).map(id => rack.find(t => t.id === id));
  }
  function rackTile(id) { return rackOf(viewerIdx()).find(x => x.id === id); }
  function isJoker(id) { const t = rackTile(id); return !!(t && t.j); }
  function tileVal(id) { const t = rackTile(id); return t ? (t.j ? (G.jv[id] || 0) : t.v) : 0; }
  function tileLabel(id) { const t = rackTile(id); return t && t.j ? (G.jv[id] ? String(G.jv[id]) : '★') : String(tileVal(id)); }
  const jokerAuto = () => !!(G.st && G.st.settings.jokerAuto && !G.st.settings.hardcore);
  function pendingPlacements() { return G.pending.map(p => ({ i: p.i, id: p.id, v: tileVal(p.id), j: isJoker(p.id) })); }
  // sélection automatique : chaque joker posé prend la valeur qui rapporte le plus (cible secrète comprise)
  function autoJokers() {
    if (!jokerAuto() || !G.pending.some(p => isJoker(p.id))) return;
    const pl = pendingPlacements();
    const best = CC.bestJokerValues(G.st, viewerIdx(), pl);
    const jk = pl.filter(p => p.j);
    jk.forEach((p, q) => { G.jv[p.id] = best ? best.values[q] : 0; });
  }
  // choix manuel de la valeur d'un joker : grille de 1 à 20
  function pickJoker(id, isNew) {
    const grid = h('div', { class: 'jgrid' });
    let chosen = false;
    for (let v = CC.JOKER_MIN; v <= CC.JOKER_MAX; v++) grid.append(h('button', { class: 'tile' + (G.jv[id] === v ? ' on' : ''), onclick: () => { chosen = true; G.jv[id] = v; closeModal(); sfx.place(); render(); } }, String(v)));
    const body = h('div', null, h('p', { class: 'muted', style: 'margin:0 0 12px' }, 'Le joker ★ remplace n’importe quel chiffre. Quelle valeur lui donnez-vous ?'), grid);
    modal('Valeur du joker', body, [{ label: 'Reprendre le joker', fn: () => { chosen = true; recall(id); delete G.jv[id]; sfx.back(); render(); } }]);
    dlg.addEventListener('close', () => { if (!chosen && isNew && !G.jv[id]) { recall(id); render(); } }, { once: true });
  }
  function evalPending() {
    if (!G.pending.length) return null;
    const vi = viewerIdx();
    if (G.pending.some(p => isJoker(p.id) && !G.jv[p.id])) return { ok: false, error: jokerAuto() ? 'Aucune valeur du joker ne donne un coup valide ici.' : 'Choisissez la valeur du joker.', partial: jokerAuto() };
    return CC.evaluate(G.st, vi, pendingPlacements());
  }

  function render() {
    autoJokers();
    const st = G.st; if (!st || !st.players) return;
    const vi = viewerIdx();
    // scores
    const sc = $('#scores'); sc.innerHTML = '';
    const pz = G.kind === 'puzzle';
    $('#bagCount').style.display = pz ? 'none' : ''; $('#btnPzBack').hidden = !pz;
    if (pz) sc.append(h('div', { class: 'pz-goal' }, h('span', null, 'Énigme ' + G.pz), h('b', null, 'Objectif ' + PZ[G.pz - 1].m + ' pts')));
    // en équipe : deux camps, leurs totaux, et le nom de celui qui joue
    if (st.settings.team) CC.sides(st).forEach((g, k) => {
      const on = g.includes(st.turn) && st.status === 'playing', P = g.map(i => st.players[i]);
      const chip = h('div', { class: 'pchip team' + (on ? ' turn' : '') }, h('div', { class: 'duo-av' }, ...P.map((p, i) => avatar(p, on && g[i] === st.turn ? 'now' : ''))),
        h('div', { class: 'pbox' }, h('div', { class: 'pn' }, h('span', null, on ? st.players[st.turn].name : k ? 'Les bots' : 'Équipe')), h('div', { class: 'ps' }, P.reduce((a, p) => a + p.score, 0))));
      chip.onclick = () => showLog(); if (on && k) chip.append(h('span', { class: 'thinking' }, '…')); sc.append(chip);
    });
    st.players.forEach((p, i) => {
      if (pz || st.settings.team) return;
      const chip = h('div', { class: 'pchip' + (st.turn === i && st.status === 'playing' ? ' turn' : '') },
        avatar(p), h('div', { class: 'pbox' }, h('div', { class: 'pn' }, h('span', null, p.name + (i === vi && G.kind !== 'local' && p.name.toLowerCase() !== 'vous' ? ' · vous' : ''))), h('div', { class: 'ps' }, p.score)));
      chip.onclick = () => showPlayerLog(i);
      if (st.turn === i && p.bot && st.status === 'playing') chip.append(h('span', { class: 'thinking' }, '…'));
      sc.append(chip);
    });
    // défi : les coups et leurs points
    if (G.kind === 'daily') {
      const pts = dailyTurns(st), N = st.settings.maxTurns, box = h('div', { class: 'dturns' + (N > 5 ? ' wk' : ''), 'aria-label': 'Coup ' + Math.min(st.turnNo + 1, N) + ' sur ' + N });
      for (let k = 0; k < N; k++) box.append(h('i', { class: k < pts.length ? 'done' : k === pts.length ? 'now' : '' }, k < pts.length ? String(pts[k]) : ''));
      sc.append(box);
    }
    requestAnimationFrame(marqueeNames);
    $('#bagCount b').textContent = st.bag.length;
    // cibles
    const tg = $('#targets');
    const cards = st.targets.map((t, k) => ({ k: 'c' + k, v: t, band: (st.bands || [])[k] ? st.bands[k][0] + '–' + st.bands[k][1] : '' }));
    if (st.settings.secret && vi !== null && !G.hidden && st.players[vi].secret) cards.push({ k: 's' + vi, v: st.players[vi].secret, secret: true });
    syncCards(tg, cards);
    renderBoard();
    renderRack();
    renderControls();
    sendLive();
  }

  // Cartes cibles : on garde les mêmes éléments ; si un nombre change, la carte remonte puis redescend avec le nouveau.
  function syncCards(box, cards) {
    const fill = (el, c) => { el.replaceChildren(h('span', null, String(c.v)), ...(c.secret ? [h('small', null, '★')] : [h('small', null, c.band), h('small', { class: 'b' }, c.band)])); el.setAttribute('aria-label', (c.secret ? 'Cible secrète ' : 'Cible ') + c.v); };
    const key = cards.map(c => c.k).join(), old = [...box.children];
    if (box.dataset.key !== key || old.length !== cards.length) {
      box.dataset.key = key;
      box.replaceChildren(...cards.map(c => { const el = h('div', { class: 'tcard' + (c.secret ? ' secret' : ''), 'data-v': c.v }); fill(el, c); return el; }));
      return;
    }
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // la carte attend que les jetons de l'adversaire soient posés
    const wait = Math.max(0, Math.min(2600, (G.animUntil || 0) - Date.now() - 1100));
    let n = 0;
    cards.forEach((c, k) => {
      const el = old[k]; if (+el.dataset.v === c.v) return;
      el.dataset.v = c.v;
      if (calm || !el.animate) { fill(el, c); return; }
      const up = el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(12%)', opacity: 1, offset: .25 }, { transform: 'translateY(-135%)', opacity: 0 }], { duration: 420, delay: wait + n++ * 140, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
      up.onfinish = () => {
        if (+el.dataset.v === c.v) fill(el, c);
        el.animate([{ transform: 'translateY(-135%)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'translateY(7%)', offset: .72 }, { transform: 'none', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.2,.8,.3,1)' });
        up.cancel();
      };
    });
  }

  // ---------- En direct sur la télé : les jetons que le joueur pose et reprend avant de valider ----------
  let liveKey = '', liveT = 0;
  function sendLive() {
    if (G.kind !== 'online' || G.tv || G.busy || !G.st || G.st.status !== 'playing' || !myTurn()) return;
    const c = G.pending.map(p => [p.i, tileLabel(p.id), isJoker(p.id) ? 1 : 0]), key = G.code + G.st.turnNo + JSON.stringify(c);
    if (key === liveKey) return;
    clearTimeout(liveT);
    liveT = setTimeout(() => { if (G.kind === 'online' && !G.tv && Net.sendLive({ pid: PID, t: G.st.turnNo, c })) liveKey = key; }, 90);
  }
  Net.onLiveAsk = () => { liveKey = ''; sendLive(); };
  Net.onJoined = () => { if (G.tv) Net.sendLive(null); else { liveKey = ''; sendLive(); } };
  Net.onLive = (pl) => { if (!G.tv) return; G.livePl = pl; tvLive(); };
  function tvLive() {
    const st = G.st, pl = G.livePl; if (!G.tv || !pl || !st || !st.players || st.status !== 'playing' || pl.t !== st.turnNo) return;
    const cur = st.players[st.turn]; if (!cur || cur.id !== pl.pid || !Array.isArray(pl.c)) return;
    const was = G.live || new Map(), now = new Map();
    for (const [i, v, j] of pl.c.slice(0, 8)) if (Number.isInteger(i) && st.cells[i] !== undefined && !st.tiles[i]) now.set(i, { v: String(v).slice(0, 2), j: !!j });
    const cellsOf = $('#board').children;
    // un jeton repris s'envole avant de disparaître
    for (const [i] of was) if (!now.has(i)) {
      const t = cellsOf[i] && cellsOf[i].querySelector('.tile'); if (!t) continue;
      const q = t.getBoundingClientRect(), g = t.cloneNode(true), cs = getComputedStyle(t);
      g.className = 'tile tv-gone'; g.style.cssText = `left:${q.left}px;top:${q.top}px;width:${q.width}px;height:${q.height}px;font-size:${cs.fontSize};border-radius:${cs.borderRadius};background:${cs.background};color:${cs.color}`;
      document.body.append(g); setTimeout(() => g.remove(), 380);
    }
    const fresh = [...now].filter(([i, x]) => !was.has(i) || was.get(i).v !== x.v).map(([i]) => i), gone = [...was.keys()].some(i => !now.has(i));
    G.live = now; renderBoard();
    fresh.forEach(i => { const t = cellsOf[i].querySelector('.tile'); if (t) t.classList.add('dropin'); });
    if (fresh.length) sfx.land(); else if (gone) sfx.back();
  }

  function setHoles() {
    const st = G.st, b = $('#board'); if (!st) return;
    const bdef = CC.BOARDS[st.settings.board] || {};
    b.dataset.shape = bdef.shape || '';
    // jetons de fête sur les plateaux de saison
    tileEv = bdef.season || null; applyTiles();
    if (bdef.holes) {
      const cs = parseFloat(b.style.getPropertyValue('--cs')) || 20, step = cs + 2, R = (bdef.holeR + .3) * step;
      b.style.setProperty('--holes', bdef.holes.map(([r, c]) => `radial-gradient(circle ${R}px at ${9 + c * step + cs / 2}px ${9 + r * step + cs / 2}px,#0b120d ${R * .55}px,#1d2a20 ${R - 3}px,#e7dcc0 ${R - 2}px,#c9b98f ${R}px,transparent ${R + .5}px)`).join(','));
    } else b.style.removeProperty('--holes');
  }
  function renderBoard() {
    const st = G.st, n = st.size, b = $('#board');
    const ev = st.settings.hardcore ? null : evalPending();
    b.classList.toggle('neutral', !!st.settings.neutral);
    // Golf : de vrais trous ronds dessinés sous les cases bloquées
    setHoles();
    const pend = {}; G.pending.forEach(p => { pend[p.i] = p; });
    const last = new Set(st.lastMove && st.lastMove.kind === 'play' ? st.lastMove.cells : []);
    const hint = new Set(G.hintCells || []);
    if (b.children.length !== n * n) {
      b.innerHTML = '';
      for (let i = 0; i < n * n; i++) b.append(h('div', { class: 'cell', 'data-i': i }));
    }
    const labels = { R2: '×2', R3: '×3', P10: '+10', S: '★', X: '' };
    for (let i = 0; i < n * n; i++) {
      const cell = b.children[i];
      const type = st.cells[i];
      cell.className = 'cell' + (type ? ' ' + type : '') + (hint.has(i) ? ' hintc' : '');
      if (type === 'X' && b.dataset.shape === 'golf') {
        // formes libres : on arrondit les coins extérieurs et on soude les cases voisines
        const r = Math.floor(i / n), c = i % n, X = (rr, cc) => rr >= 0 && cc >= 0 && rr < n && cc < n && st.cells[rr * n + cc] === 'X';
        const up = X(r - 1, c), dn = X(r + 1, c), lf = X(r, c - 1), rt = X(r, c + 1);
        const R = 'calc(var(--cs) * .55)';
        cell.style.borderRadius = [!up && !lf ? R : '0', !up && !rt ? R : '0', !dn && !rt ? R : '0', !dn && !lf ? R : '0'].join(' ');
        cell.style.margin = [up ? '-1px' : '0', rt ? '-1px' : '0', dn ? '-1px' : '0', lf ? '-1px' : '0'].join(' ');
      } else if (cell.style.borderRadius) { cell.style.borderRadius = ''; cell.style.margin = ''; }
      cell.innerHTML = '';
      const t = st.tiles[i];
      if (t && !(G.ghostTurn != null && t.t >= G.ghostTurn)) {
        const owner = st.players[t.p] || {};
        const tile = h('div', { class: 'tile' + (last.has(i) ? ' last' : '') + (t.j ? ' joker' : '') + (G.hiddenCells && G.hiddenCells.has(i) ? ' hid' : ''), 'data-v': (i * 7 + t.v) % 3 }, String(t.v));
        if (!st.settings.neutral) { tile.append(h('i', { class: 'own', style: 'background:' + (owner.color || '#999') })); const sy = symSvg(owner.symbol, owner.color || '#999'); sy.classList.add('sym'); tile.append(sy); }
        cell.append(tile);
      } else if (G.ghost && G.ghost.has(i)) {
        cell.append(h('div', { 'data-v': i % 3, class: 'tile ghost' + (G.ghost.get(i).j ? ' joker' : '') }, String(G.ghost.get(i).v)));
      } else if (pend[i]) {
        const cls = ev ? (ev.ok ? ' okm' : (ev.partial ? ' badm' : '')) : '';
        const tile = h('div', { class: 'tile pending' + cls + (isJoker(pend[i].id) ? ' joker' : '') + (G.selected === pend[i].id ? ' sel' : ''), 'data-id': pend[i].id, 'data-v': pend[i].id % 3 }, tileLabel(pend[i].id));
        cell.append(tile);
      } else if (G.tv && G.live && G.live.has(i)) {
        cell.append(h('div', { class: 'tile pending live' + (G.live.get(i).j ? ' joker' : '') }, G.live.get(i).v));
      } else if (labels[type]) {
        cell.append(h('span', { class: 'lab' }, labels[type]));
      }
    }
  }

  function renderRack() {
    const r = $('#rack'); r.innerHTML = '';
    const vi = viewerIdx();
    r.classList.toggle('hidden-rack', G.hidden);
    r.style.setProperty('--n', Math.max(6, G.st.settings.rack || 6, rackOf(vi).length));
    if (vi === null) { r.append(h('span', { class: 'empty' }, 'Vous regardez la partie en spectateur')); return; }
    if (G.kind === 'local' && G.st.players[G.st.turn].bot) { r.append(h('span', { class: 'empty' }, G.st.players[G.st.turn].name + ' réfléchit…')); return; }
    const tiles = orderedRack();
    if (!tiles.length && !G.pending.length) r.append(h('span', { class: 'empty' }, 'Plus de jetons'));
    for (const t of tiles) r.append(h('div', { 'data-v': t.id % 3, class: 'tile' + (G.selected === t.id ? ' sel' : '') + (t.j ? ' joker' : ''), 'data-id': t.id, style: '--rot:' + tiltOf(t.id), 'aria-label': t.j ? 'Joker' : null }, t.j ? '★' : String(t.v)));
    drawFromBag(vi, tiles);
  }

  // Quand votre tour arrive : le coup de l'adversaire s'affiche quelques secondes, puis « À vous de jouer ! »
  function lastMoveText() {
    const st = G.st, lm = st.lastMove;
    if (!lm || !st.players[lm.p]) return null;
    const p = st.players[lm.p];
    if (lm.kind === 'play') return p.name + ' : +' + lm.score + ' · ' + (lm.sums || []).join(' + ') + (lm.bingo ? ' · super-bonus' : '');
    const lg = st.log[st.log.length - 1];
    return lg ? lg.msg : null;
  }
  function announceLast(force) {
    const st = G.st, lm = st.lastMove, vi = viewerIdx();
    if (!lm || lm.p === vi || lm.turnNo !== st.turnNo - 1 && !force) return null;
    if (force || G.annTurn !== st.turnNo) {
      G.annTurn = st.turnNo; G.annUntil = Math.max(Date.now(), G.animUntil || 0) + 3800;
      clearTimeout(G.annTimer); G.annTimer = setTimeout(() => { if (G.st) renderControls(); }, G.annUntil - Date.now() + 50);
    }
    return Date.now() < G.annUntil ? lastMoveText() : null;
  }
  // toucher la barre d'info réaffiche le dernier coup
  $('#infoText').addEventListener('click', () => {
    if (G.ghostBack && G.kind === 'puzzle') { startPuzzle(G.pz); return; }
    if (G.ghostBack && G.st && G.st.status === 'over') { G.ghostBack = false; showEnd(true); return; }
    if (!G.st || G.st.status !== 'playing' || G.pending.length || !G.st.lastMove) return;
    const t = lastMoveText(); if (!t) return;
    G.annTurn = null; G.annUntil = 0;
    if (myTurn() && G.st.lastMove.p !== viewerIdx()) { announceLast(true); renderControls(); }
    else toast(t, 3000);
    document.querySelectorAll('#board .tile.last').forEach(el => { el.classList.remove('flashlast'); void el.offsetWidth; el.classList.add('flashlast'); });
  });

  // jetons piochés : ils sortent du sac un par un jusqu'à votre rangée
  function drawFromBag(vi, tiles) {
    G.rackSeen = G.rackSeen || {};
    const key = (G.code || '') + ':' + G.st.players[vi].id + ':' + (G.st.created || G.st.log.length && G.st.log[0].msg);
    const seen = G.rackSeen[key] || (G.rackSeen[key] = new Set());
    const fresh = tiles.filter(t => !seen.has(t.id));
    tiles.forEach(t => seen.add(t.id));
    if (!fresh.length || G.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bag = $('#bagCount'); if (!bag) return;
    const br = bag.getBoundingClientRect();
    bag.classList.remove('pulse'); void bag.offsetWidth; bag.classList.add('pulse');
    fresh.forEach((t, k) => {
      const el = $('#rack').querySelector('[data-id="' + t.id + '"]'); if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = br.left + br.width / 2 - (r.left + r.width / 2), dy = br.top + br.height * .55 - (r.top + r.height / 2);
      el.animate([
        { transform: `translate(${dx}px,${dy}px) scale(.35) rotate(-20deg)`, opacity: 0 },
        { transform: `translate(${dx * .5}px,${dy * .5 - 40}px) scale(.8) rotate(8deg)`, opacity: 1, offset: .5 },
        { transform: 'none', opacity: 1 }
      ], { duration: 520, delay: 120 + k * 110, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    });
  }

  // toucher un joueur : tableau de ses derniers coups
  function showPlayerLog(i) {
    const st = G.st; if (!st) return;
    const p = st.players[i];
    const rows = st.log.filter(e => e.p === i && (e.t === 'play' || e.t === 'pass' || e.t === 'exchange')).slice(-12).reverse();
    const plays = st.log.filter(e => e.p === i && e.t === 'play');
    const best = plays.reduce((m, e) => Math.max(m, e.pts || 0), 0);
    const tb = h('table', { class: 'plog' }, h('thead', null, h('tr', null, h('th', null, 'Tour'), h('th', null, 'Coup'), h('th', null, 'Points'))),
      h('tbody', null, ...(rows.length ? rows.map(e => h('tr', { class: 'k-' + e.t + (e.pts && e.pts === best ? ' best' : '') },
        h('td', null, e.n != null ? String(Math.floor(e.n / st.players.length) + 1) : '·'),
        h('td', null, e.t === 'play' ? (e.sums ? e.sums.join(' + ') + (e.k ? ' · ' + e.k + ' jeton' + (e.k > 1 ? 's' : '') : '') : e.msg.replace(p.name + ' ', '')) : e.t === 'pass' ? (e.why === 'timeout' ? 'Temps écoulé' : 'Passe') : 'Échange ' + (e.k || '') + ' jeton' + (e.k > 1 ? 's' : '')),
        h('td', { class: 'pts' }, e.t === 'play' ? '+' + (e.pts != null ? e.pts : (/(\d+) pts/.exec(e.msg) || [])[1] || '') : '—'))) : [h('tr', null, h('td', { colspan: 3, class: 'muted' }, 'Pas encore de coup joué.'))])));
    const head = h('div', { class: 'plog-head' }, avatar(p), h('div', null, h('b', null, p.name), h('small', null, p.score + ' pts · ' + plays.length + ' pose' + (plays.length > 1 ? 's' : '') + (best ? ' · meilleur coup +' + best : ''))));
    modal('Derniers coups', h('div', null, head, tb), [{ label: 'Fermer' }]);
  }

  // nom trop long : il défile doucement au lieu d'être coupé
  function marqueeNames() {
    document.querySelectorAll('#scores .pn').forEach(pn => {
      const sp = pn.firstElementChild; if (!sp) return;
      const d = sp.scrollWidth - pn.clientWidth;
      pn.classList.toggle('marquee', d > 1);
      if (d > 1) { pn.style.setProperty('--d', -d + 'px'); pn.style.setProperty('--t', (2.4 + d / 18).toFixed(1) + 's'); }
    });
  }
  addEventListener('resize', () => requestAnimationFrame(marqueeNames));

  function renderControls() {
    const st = G.st, mine = myTurn(), hard = !!st.settings.hardcore;
    const ev = hard ? null : evalPending();
    const info = $('#infoText'); info.innerHTML = '';
    const vi = viewerIdx();
    if (st.status === 'over') info.append(h('span', null, st.log[st.log.length - 1].msg));
    else if (hard && G.pending.length) info.append(h('span', { class: 'muted' }, G.pending.length + ' jeton' + (G.pending.length > 1 ? 's' : '') + ' posé' + (G.pending.length > 1 ? 's' : '')));
    else if (ev) {
      if (ev.ok) info.append(h('span', { class: 'ok' }, '✓ ' + ev.runs.map(r => r.sum + (r.mult > 1 ? ' ×' + r.mult : '') + (r.secret ? ' ★' : '')).join(' + ') + (ev.flat ? ' + ' + ev.flat : '') + (ev.bingo ? ' + super-bonus' : '') + ' → ' + ev.score + ' pts'));
      else info.append(h('span', { class: ev.partial ? 'bad' : 'muted' }, ev.error));
    } else {
      const cur = st.players[st.turn];
      const lm = st.log[st.log.length - 1];
      const ann = mine && st.turnNo > 0 && !G.hidden ? announceLast() : null;
      if (ann) info.append(h('span', { class: 'last-ann' }, ann));
      else if (mine && G.kind === 'puzzle') info.append(h('span', null, 'Un seul coup : trouvez le meilleur'));
      else if (mine) info.append(h('span', null, (st.turnNo === 0 && !st.tiles.some(Boolean)) ? 'À vous ! Posez une combinaison sur la case\u00a0★' : 'À vous de jouer !' ));
      else if (G.kind === 'online' || cur.bot) info.append(h('span', { class: 'muted' }, (lm && st.turnNo > 0 ? lm.msg + ' · ' : '') + 'Au tour de ' + cur.name));
      else info.append(h('span', { class: 'muted' }, lm ? lm.msg : ''));
    }
    const play = $('#btnPlay');
    play.disabled = !(mine && (hard ? G.pending.length : ev && ev.ok)) || G.busy;
    play.innerHTML = '';
    play.append('Jouer', ev && ev.ok ? h('small', null, '+' + ev.score + ' pts') : '');
    $('#btnRecall').hidden = !G.pending.length;
    $('#btnShuffle').hidden = !!G.pending.length;
    $('#btnExchange').hidden = $('#btnPass').hidden = G.kind === 'puzzle';
    $('#btnExchange').disabled = !mine || st.bag.length === 0 || G.busy;
    $('#btnPass').disabled = !mine || G.busy;
    const hintsLeft = 3 - (G.hintsUsed[vi] || 0);
    $('#btnHint').hidden = !st.settings.hints || hard;
    $('#btnReact').hidden = !(G.kind === 'online' && vi !== null);
    $('#btnChat').hidden = !(G.kind === 'online' && vi !== null);
    $('#btnHint').disabled = !mine || hintsLeft <= 0 || G.busy;
    $('#btnHint small').textContent = 'Indice (' + Math.max(0, hintsLeft) + ')';
    $('#btnHint').dataset.n = Math.max(0, hintsLeft); $('#btnHint').classList.remove('busy');
  }

  // ---------- Glisser-déposer & tap ----------
  let drag = null;
  const ghost = $('#ghost');
  function canEdit() { const st = G.st; return st && st.status === 'playing' && viewerIdx() !== null && !G.hidden && !(G.kind !== 'online' && st.players[st.turn].bot); }
  // ---- Gomme molle : le jeton est un anneau de points reliés par des ressorts, gonflé de l'intérieur ----
  let soft = null;
  const isSoft = () => { const d = document.documentElement.dataset; return (d.soft || (d.theme === 'dieter' && !d.tiles)) && !matchMedia('(prefers-reduced-motion: reduce)').matches; };
  function jelly(el, amp) {
    if (!el || !el.animate) return; const a = amp || 1, k = (x, y, o) => ({ transform: `scale(${1 + x * a},${1 + y * a})`, offset: o });
    el.animate([k(.24, -.24, 0), k(-.15, .16, .22), k(.1, -.1, .42), k(-.06, .06, .61), k(.03, -.03, .8), k(0, 0, 1)], { duration: 620, easing: 'ease-out' });
  }
  function softStart(x, y) {
    softEnd(); if (!isSoft()) return;
    const NS = 'http://www.w3.org/2000/svg', mk = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };
    // couleurs, contour et chiffre repris du pion du thème en cours
    ghost.style.setProperty('--c', getComputedStyle(drag.el).getPropertyValue('--c'));
    const cs = getComputedStyle(ghost), flat = !/, 0\)$/.test(cs.backgroundColor), ring = /((?:rgba?|color|oklab|oklch)\([^)]*\)) 0px 0px 0px ([\d.]+)px inset/.exec(cs.boxShadow), V = n => cs.getPropertyValue(n).trim();
    const A = 32, B = 33, C = 13, svg = mk('svg', { id: 'soft' });
    const lip = flat ? null : mk('path', { transform: 'translate(0 4)', style: `fill:color-mix(in srgb,${V('--ivory-lo')} 62%,#6b4d22)` }, svg);
    if (!flat) { const gr = mk('linearGradient', { id: 'softFill', x1: .2, y1: 0, x2: .7, y2: 1 }, svg); [['--ivory-hi', 0], ['--ivory', .55], ['--ivory-lo', 1]].forEach(([n, o]) => mk('stop', { offset: o, style: 'stop-color:' + V(n) }, gr)); }
    const base = mk('path', { style: flat ? `fill:${cs.backgroundColor};stroke:${ring ? ring[1] : 'none'};stroke-width:${ring ? ring[2] : 0}px;stroke-linejoin:round` : 'fill:url(#softFill)' }, svg), g = mk('g', {}, svg);
    if (document.documentElement.dataset.theme === 'dieter' && flat) {
      const gr = mk('linearGradient', { id: 'softFace', x1: 0, y1: 0, x2: 1, y2: 1 }, svg), sk = mk('linearGradient', { id: 'softSkirt', x1: 0, y1: 0, x2: 0, y2: 1 }, svg);
      [['#f1eee6', 0], ['#dfdbd0', 1]].forEach(([c, o]) => mk('stop', { offset: o, 'stop-color': c }, gr)); [['#f1eee7', 0], ['#ddd8cd', .45], ['#b7b1a4', 1]].forEach(([c, o]) => mk('stop', { offset: o, 'stop-color': c }, sk));
      base.style.fill = 'url(#softSkirt)'; base.style.stroke = 'none'; mk('rect', { x: -A * .78, y: -B * .82, width: A * 1.56, height: B * 1.52, rx: 9, fill: 'url(#softFace)', stroke: '#fff', 'stroke-width': .8, 'stroke-opacity': .8 }, g);
    }
    if (!flat) mk('ellipse', { cx: -5, cy: -23, rx: 17, ry: 5, fill: '#fff', opacity: .55 }, g);
    const tx = mk('text', { style: `fill:${cs.color};font-family:${cs.fontFamily.replace(/"/g, "'")};font-weight:${cs.fontWeight}` }, g); tx.textContent = ghost.textContent;
    if (document.documentElement.dataset.theme === 'vice' && ring) svg.style.filter = `drop-shadow(0 0 7px ${ring[1]})`;
    // contour au repos : un carré aux coins arrondis, au même rayon que les cases
    const rest = [], arc = (cx, cy, t0) => [0, 30, 60, 90].forEach(d => { const t = (t0 + d) * Math.PI / 180; rest.push([cx + C * Math.cos(t), cy + C * Math.sin(t)]); }), a = A - C, b = B - C;
    arc(a, b, 0); rest.push([a / 3, B], [-a / 3, B]); arc(-a, b, 90); rest.push([-A, b / 3], [-A, -b / 3]); arc(-a, -b, 180); rest.push([-a / 3, -B], [a / 3, -B]); arc(a, -b, 270); rest.push([A, -b / 3], [A, b / 3]);
    const N = rest.length;
    soft = { x, y, svg, lip, base, g, rest, B, p: rest.map(([a, b]) => [x + a * .8, y - B + b * .8, 0, 0]), raf: 0, last: 0 };
    soft.area = ringArea(rest); ghost.classList.add('soft'); document.body.append(svg); softRun();
  }
  function ringArea(P) { let a = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; a += P[i][0] * q[1] - q[0] * P[i][1]; } return a / 2; }
  function softRun() { if (soft && !soft.raf) { soft.last = performance.now(); soft.raf = requestAnimationFrame(softTick); } }
  function softTick(now) {
    const S = soft; if (!S) return; S.raf = 0;
    const { p, rest, B } = S, N = p.length, cx = S.x, cy = S.y - B, dt = Math.min(.034, (now - S.last) / 1000) / 4; S.last = now;
    let mv = 0;
    for (let q = 0; q < 4; q++) {
      const press = Math.max(-2, Math.min(2, (S.area - ringArea(p)) / S.area)) * 5200;
      for (let i = 0; i < N; i++) {
        const a = p[i], l = p[(i + N - 1) % N], n = p[(i + 1) % N], R = rest[i], rl = rest[(i + N - 1) % N], rn = rest[(i + 1) % N];
        const grip = (R[1] / B + 1) / 2, k = 130 + 560 * grip * grip, d = 9 + 13 * grip;          // tenu par le bas, le haut traîne
        const nx = n[1] - l[1], ny = l[0] - n[0], m = Math.hypot(nx, ny) || 1;
        const fx = k * (cx + R[0] - a[0]) + 420 * ((l[0] + n[0] - 2 * a[0]) - (rl[0] + rn[0] - 2 * R[0])) + press * nx / m - d * a[2];
        const fy = k * (cy + R[1] - a[1]) + 420 * ((l[1] + n[1] - 2 * a[1]) - (rl[1] + rn[1] - 2 * R[1])) + press * ny / m - d * a[3];
        a[4] = fx; a[5] = fy;
      }
      for (const a of p) { a[2] += a[4] * dt; a[3] += a[5] * dt; a[0] += a[2] * dt; a[1] += a[3] * dt; }
    }
    // jamais plus de 46 px d'étirement
    p.forEach((a, i) => { const ex = a[0] - cx - rest[i][0], ey = a[1] - cy - rest[i][1], m = Math.hypot(ex, ey); if (m > 46) { a[0] -= ex * (1 - 46 / m); a[1] -= ey * (1 - 46 / m); a[2] *= .6; a[3] *= .6; } mv = Math.max(mv, Math.abs(a[2]) + Math.abs(a[3]), m * 2); });
    let D = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
    for (let i = 0; i < N; i++) { const a = p[(i + N - 1) % N], b = p[i], c = p[(i + 1) % N], d = p[(i + 2) % N]; D += 'C' + [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]].map(z => z.toFixed(1)).join(' '); }
    if (S.lip) S.lip.setAttribute('d', D); S.base.setAttribute('d', D);
    // le reflet et le chiffre suivent la déformation d'ensemble
    let mx = 0, my = 0, xx = 0, xy = 0, yx = 0, yy = 0, sx = 0, sy = 0; for (const a of p) { mx += a[0] / N; my += a[1] / N; }
    p.forEach((a, i) => { const R = rest[i]; xx += (a[0] - mx) * R[0]; xy += (a[0] - mx) * R[1]; yx += (a[1] - my) * R[0]; yy += (a[1] - my) * R[1]; sx += R[0] * R[0]; sy += R[1] * R[1]; });
    S.g.setAttribute('transform', `matrix(${[xx / sx, yx / sx, xy / sy, yy / sy, mx, my].map(z => z.toFixed(3)).join(' ')})`);
    if (mv > .6) S.raf = requestAnimationFrame(softTick);
  }
  function softEnd(id) {
    if (!soft) { if (id !== undefined && isSoft()) requestAnimationFrame(() => jelly(document.querySelector(`#board .tile[data-id="${id}"],#rack .tile[data-id="${id}"]`), .6)); return; }
    cancelAnimationFrame(soft.raf); soft.svg.remove(); soft = null; ghost.classList.remove('soft');
    if (id !== undefined) requestAnimationFrame(() => jelly(document.querySelector(`#board .tile[data-id="${id}"],#rack .tile[data-id="${id}"]`)));
  }
  function onDown(e) {
    if (!canEdit()) return;
    const tile = e.target.closest('.rack .tile, .cell .tile.pending');
    if (!tile) return;
    e.preventDefault();
    drag = { id: +tile.dataset.id, from: tile.closest('.rack') ? 'rack' : 'board', x: e.clientX, y: e.clientY, el: tile, moving: false, pid: e.pointerId };
  }
  // ---- Chevalet : on fait glisser les pions, les autres s'écartent pour leur faire place ----
  function rackTilesExcept(el) { return $$('#rack .tile').filter(t => t !== el); }
  function inRackZone(x, y) {
    const r = $('.rack-wrap').getBoundingClientRect();
    return y > r.top - 46 && y < r.bottom + 40 && x > r.left - 24 && x < r.right + 24;
  }
  // animation « FLIP » : chaque pion glisse de son ancienne place à la nouvelle
  function flipRack(mutate) {
    const r = $('#rack');
    const before = new Map($$('#rack .tile').map(e => [e.dataset.id, e.getBoundingClientRect()]));
    mutate();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const e of r.querySelectorAll('.tile')) {
      const b = before.get(e.dataset.id); if (!b) continue;
      const a = e.getBoundingClientRect();
      const dx = b.left - a.left, dy = b.top - a.top;
      if (Math.abs(dx) > .5 || Math.abs(dy) > .5) e.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.2,0,0,1)' });
    }
  }
  // place l'emplacement vide (le pion en cours de déplacement) à l'endroit visé
  function moveSlot(slot, x) {
    const r = $('#rack');
    const others = rackTilesExcept(slot);
    let i = 0;
    for (const t of others) { const b = t.getBoundingClientRect(); if (x > b.left + b.width / 2) i++; }
    const ref = others[i] || null;
    if (slot.parentNode === r && slot.nextElementSibling === ref) return;
    if (slot.parentNode === r && !ref && r.lastElementChild === slot) return;
    flipRack(() => { const empty = r.querySelector('.empty'); if (empty) empty.remove(); r.insertBefore(slot, ref); });
    if (navigator.vibrate) navigator.vibrate(4);
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
      drag.moving = true;
      ghost.textContent = isJoker(drag.id) ? '★' : String(tileVal(drag.id));
      ghost.classList.toggle('joker', isJoker(drag.id));
      ghost.dataset.v = drag.id % 3; ghost.hidden = false; softStart(e.clientX, e.clientY);
      drag.el.classList.add('dragging');
      if (G.selected !== null) { G.selected = null; $$('#rack .tile.sel').forEach(t => t.classList.remove('sel')); }
    }
    if (drag.moving) {
      e.preventDefault();
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px'; if (soft) { soft.x = e.clientX; soft.y = e.clientY; softRun(); }
      $$('.cell.drop').forEach(c => c.classList.remove('drop'));
      if (inRackZone(e.clientX, e.clientY)) {
        // pion venu du plateau : on lui crée une place vide dans le chevalet
        if (drag.from === 'board' && !drag.slot) { drag.slot = h('div', { class: 'tile gap', 'data-id': 'slot' }); }
        moveSlot(drag.from === 'rack' ? drag.el : drag.slot, e.clientX);
      } else {
        if (drag.slot && drag.slot.parentNode) { const sl = drag.slot; flipRack(() => sl.remove()); }
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const cell = el && el.closest('.cell');
        if (cell && freeCell(+cell.dataset.i)) cell.classList.add('drop');
      }
    }
  }
  // ordre du chevalet tel qu'il est affiché, l'emplacement vide valant pour le pion déplacé
  function commitRackOrder(id) {
    const shown = $$('#rack .tile').map(t => t.dataset.id === 'slot' ? id : +t.dataset.id);
    const rest = G.order.filter(k => !shown.includes(k));
    G.order = shown.concat(rest);
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag; drag = null;
    ghost.hidden = true; softEnd(d.id);
    $$('.cell.drop').forEach(c => c.classList.remove('drop'));
    d.el.classList.remove('dragging');
    if (d.moving) {
      if (inRackZone(e.clientX, e.clientY)) {
        if (d.from === 'board') recall(d.id);
        commitRackOrder(d.id);
        sfx.back(); render(); return;
      }
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell = el && el.closest('.cell');
      if (cell) {
        const i = +cell.dataset.i;
        if (freeCell(i) || (d.from === 'board' && G.pending.some(p => p.i === i && p.id === d.id))) { placeAt(i, d.id); return; }
      }
      if (d.from === 'board') recall(d.id);
      render();
    } else {
      if (d.from === 'board' && G.selected !== d.id) {
        G.selected = d.id; G.hintCells = null; render();
        if (!store.get('cc_tipMove', false)) { store.set('cc_tipMove', true); toast('Touchez une case pour déplacer ce jeton, ou retouchez-le pour le reprendre.', 3800); }
      }
      else if (d.from === 'board' && isJoker(d.id) && !jokerAuto()) { G.selected = null; pickJoker(d.id, false); }
      else if (d.from === 'board') { G.selected = null; recall(d.id); sfx.back(); render(); }
      else { G.selected = G.selected === d.id ? null : d.id; G.hintCells = null; renderRack(); }
    }
  }
  function freeCell(i) { const st = G.st; return st.cells[i] !== 'X' && !st.tiles[i] && !G.pending.some(p => p.i === i); }
  function placeAt(i, id) {
    G.pending = G.pending.filter(p => p.id !== id);
    if (!freeCell(i)) { render(); return; }
    G.pending.push({ i, id });
    G.selected = null; G.hintCells = null;
    sfx.place();
    render();
    // joker posé : valeur choisie par le joueur, ou calculée automatiquement si l'option est active
    if (isJoker(id) && !jokerAuto() && !G.jv[id]) pickJoker(id, true);
  }
  function recall(id) { G.pending = G.pending.filter(p => p.id !== id); if (jokerAuto()) delete G.jv[id]; }
  document.addEventListener('pointerdown', onDown, { passive: false });
  document.addEventListener('pointermove', onMove, { passive: false });
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', (e) => { if (drag) { ghost.hidden = true; softEnd(); drag.el.classList.remove('dragging'); drag = null; render(); } });
  // une légère inclinaison propre à chaque pion, stable quand on le déplace
  function tiltOf(id) { return (((id * 37) % 7) - 3) * 0.55 + 'deg'; }
  $('#board').addEventListener('click', (e) => {
    const cell = e.target.closest('.cell'); if (!cell || G.selected === null || !canEdit()) return;
    const i = +cell.dataset.i;
    if (freeCell(i)) placeAt(i, G.selected);
  });

  // ---------- Actions ----------
  $('#btnShuffle').onclick = () => { flipRack(() => { CC.shuffle(G.order); G.selected = null; renderRack(); }); sfx.back(); };
  $('#btnRecall').onclick = () => { G.pending = []; G.hintCells = null; render(); sfx.back(); };
  $('#btnPlay').onclick = () => {
    if (!myTurn()) return;
    const r = CC.play(G.st, G.st.turn, G.pending.map(p => ({ i: p.i, id: p.id, v: isJoker(p.id) ? G.jv[p.id] : undefined })));
    if (!r.ok) { sfx.error(); toast(G.st.settings.hardcore ? 'Coup refusé.' : r.error); return; }
    noteDaily({ p: G.pending.map(p => isJoker(p.id) ? [p.id, p.i, G.jv[p.id]] : [p.id, p.i]) }); G.pending = []; G.hintCells = null;
    commit(r.state);
  };
  $('#btnPass').onclick = () => {
    if (!myTurn()) return;
    modal('Passer votre tour ?', h('p', null, G.kind === 'daily' ? 'Passer compte comme l’un de vos ' + G.st.settings.maxTurns + ' coups.' : 'Si tous les joueurs passent deux fois de suite, la partie s’arrête.'), [
      { label: 'Annuler' }, { label: 'Passer', cls: 'primary', fn: () => { G.pending = []; noteDaily({ s: 1 }); commit(CC.pass(G.st, G.st.turn).state); } }]);
  };
  $('#btnExchange').onclick = () => {
    if (!myTurn()) return;
    const st = G.st, max = Math.min(st.settings.exchangeMax, st.bag.length);
    const sel = new Set();
    const wrap = h('div', { class: 'ex-rack' });
    const rack = st.players[st.turn].rack;
    const counter = h('p', { class: 'muted center' });
    const upd = () => { counter.textContent = sel.size + ' / ' + max + ' jeton(s) sélectionné(s)'; };
    rack.forEach(t => {
      const el = h('button', { class: 'tile' + (t.j ? ' joker' : '') }, t.j ? '★' : String(t.v));
      el.onclick = () => { if (sel.has(t.id)) sel.delete(t.id); else if (sel.size < max) sel.add(t.id); el.classList.toggle('xsel', sel.has(t.id)); upd(); };
      wrap.append(el);
    });
    upd();
    modal('Échanger des jetons', h('div', null, h('p', null, 'Choisissez de 1 à ' + max + ' jetons à remettre dans la pioche. Vous passez votre tour.'), wrap, counter), [
      { label: 'Annuler' },
      { label: 'Échanger', cls: 'primary', keep: true, fn: () => {
        if (!sel.size) { toast('Sélectionnez au moins un jeton'); return; }
        closeModal(); G.pending = [];
        const r = CC.exchange(G.st, G.st.turn, Array.from(sel));
        if (!r.ok) { toast(r.error); return; }
        noteDaily({ x: Array.from(sel) }); commit(r.state);
      } }]);
  };
  let hintBusy = false;
  $('#btnHint').onclick = async () => {
    if (!myTurn() || hintBusy) return;
    const vi = viewerIdx(), st = G.st;
    hintBusy = true; $('#btnHint').disabled = true; $('#btnHint small').textContent = 'Réflexion…'; $('#btnHint').classList.add('busy');
    const moves = await ai('moves', st, vi, { ms: 1500 });
    hintBusy = false;
    if (G.st !== st) { renderControls(); return; }
    if (!moves || !moves.length) { renderControls(); toast('Aucun coup possible : pensez à échanger des jetons.', 3500); return; }
    // propose un bon coup (pas forcément le meilleur absolu)
    const m = moves[Math.min(moves.length - 1, Math.floor(Math.random() * Math.min(3, moves.length)))];
    G.hintsUsed[vi] = (G.hintsUsed[vi] || 0) + 1;
    if (G.kind === 'online') store.set('cc_hints_' + G.code, G.hintsUsed); else saveLocal();
    G.pending = m.placements.map(p => ({ i: p.i, id: p.id }));
    m.placements.forEach(p => { if (isJoker(p.id)) G.jv[p.id] = p.v; });
    sfx.place();
    render();
    toast('Suggestion : ' + m.score + ' pts. Vous pouvez la déplacer ou jouer.');
  };

  async function commit(newState) {
    const before = G.st;
    if (G.kind === 'online') {
      G.busy = true; renderControls();
      const ok = await safePush(newState);
      G.busy = false;
      if (ok) { G.st = newState; moveAch(newState); noteMissed(before, newState); }
      nextOnline();
      return;
    }
    G.st = newState;
    moveAch(newState);
    noteMissed(before, newState);
    saveLocal();
    if (newState.status === 'over' && G.kind !== 'daily' && G.kind !== 'puzzle') { store.del(saveKey()); if (newState.cup !== undefined) cupResult(newState); }
    animateLast();
    botTalk(newState);
    nextStep();
  }

  // ---------- Répliques des bots ----------
  const TALK = {
    armand: { start: ['Doucement, on a tout le temps.', 'Une petite partie tranquille ?'], own: ['Oh ! C’est moi qui ai fait ça ?', 'J’ai presque honte.'], you: ['Ouh là, vous jouez gros !', 'Moi, je n’aurais jamais osé.', 'Quel sang-froid…'], pass: ['Je préfère attendre.', 'Dans le doute, je passe.'], win: 'Petit à petit, on y arrive !', lose: 'Bien joué. J’ai joué trop petit, comme toujours.' },
    arielle: { start: ['On joue à quoi, déjà ?', 'J’aime bien ces couleurs.'], own: ['Tiens, ça rapporte autant ?', 'Je voulais juste une jolie ligne !'], you: ['Oh, c’est joli chez vous !', 'Pardon, je regardais ailleurs…', 'Magnifique !'], pass: ['Hum… je rêvais.', 'Mes jetons ne s’entendent pas.'], win: 'J’ai gagné ? Mais c’est merveilleux !', lose: 'Bravo ! Moi, j’ai surtout aimé mes lignes.' },
    patrice: { start: ['Bonne partie.', 'Que le meilleur gagne.'], own: ['Voilà. Propre.', 'Le compte est bon.'], you: ['Pas mal, celle-là !', 'Bien vu. Vraiment.', 'Je note.'], pass: ['Rien à signaler.', 'Je passe, ça arrive.'], win: 'La régularité, il n’y a que ça de vrai.', lose: 'Belle partie. On remet ça quand vous voulez.' },
    gisele: { start: ['Pas touche aux cases rouges !', 'J’ai faim de points.'], own: ['Miam, un multiplicateur !', 'Et je me ressers !', 'Un régal.'], you: ['Hé ! C’était MA case !', 'Vous auriez pu m’en laisser…', 'Gourmand !'], pass: ['Rien à se mettre sous la dent.', 'Je garde l’appétit.'], win: 'Un festin ! Merci pour les points.', lose: 'J’ai eu les yeux plus gros que le ventre.' },
    bertrand: { start: ['J’ai déjà calculé la fin.', 'Vous commencez avec 12 % de chances.'], own: ['Optimal, évidemment.', 'Il n’y avait pas mieux. J’ai vérifié.', 'Élémentaire.'], you: ['Impossible… je recompte.', 'Statistiquement, c’est de la chance.', 'Hmm. Correct.'], pass: ['Le calcul est formel : je passe.', 'Aucune solution. Aucune.'], win: 'Résultat conforme aux prévisions.', lose: 'Il y a une erreur quelque part. Forcément.' },
    colette: { start: ['À vous de tomber dans le piège.', 'Je vous observe.'], own: ['Et rien pour vous derrière.', 'J’attendais ce moment.', 'Échec… et presque mat.'], you: ['Tiens, vous l’avez vue, celle-là.', 'Joli. Ça ne se reproduira pas.', 'Vous progressez.'], pass: ['Reculer pour mieux sauter.', 'Patience…'], win: 'Tout s’est passé comme prévu.', lose: 'Chapeau. Je ne perds pas souvent.' }
  };
  const anyOf = (a) => a[Math.floor(Math.random() * a.length)];
  function say(pIdx, text, wait) {
    const st = G.st;
    setTimeout(() => {
      if (curScreen !== 'game' || !G.st || !G.st.players[pIdx] || G.st.status !== 'playing' || dlg.open) return;
      const chip = $('#scores').children[pIdx]; if (!chip) return;
      document.querySelectorAll('.bot-say').forEach(e => e.remove());
      const r = chip.getBoundingClientRect(), x = Math.max(10, Math.min(r.left, innerWidth - 230));
      const el = h('div', { class: 'bot-say', role: 'status', style: 'left:' + x + 'px;top:' + (r.bottom + 9) + 'px;--ax:' + Math.max(16, r.left + 26 - x) + 'px' }, text);
      el.onclick = () => el.remove();
      document.body.append(el); setTimeout(() => el.classList.add('out'), 3300); setTimeout(() => el.remove(), 3600);
    }, wait || 0);
  }
  function botTalk(st) {
    if (prefs.quiet || (G.kind !== 'solo' && G.kind !== 'local') || st.status !== 'playing') return;
    const lm = st.lastMove; if (!lm) return;
    const wait = Math.max(0, (G.animUntil || 0) - Date.now()) + 250, p = st.players[lm.p], T = p.bot && TALK[p.who];
    const last = G.talkTurn == null ? -9 : G.talkTurn, big = lm.kind === 'play' && (lm.bingo || lm.score >= 80);
    if (st.turnNo - last < 2 && !(big && lm.score >= 130)) return;
    const go = (i, t) => { G.talkTurn = st.turnNo; say(i, t, wait); };
    if (T) { if (big && Math.random() < .75) go(lm.p, anyOf(T.own)); else if (lm.kind !== 'play' && Math.random() < .7) go(lm.p, anyOf(T.pass)); }
    else if (!p.bot && big) { const B = st.players.map((q, i) => q.bot && TALK[q.who] ? i : -1).filter(i => i >= 0); if (B.length) { const i = anyOf(B); go(i, anyOf(TALK[st.players[i].who].you)); } }
  }
  function botHello() {
    const st = G.st; G.talkTurn = null;
    if (prefs.quiet || st.turnNo !== 0 || (G.kind !== 'solo' && G.kind !== 'local')) return;
    const B = st.players.map((q, i) => q.bot && TALK[q.who] ? i : -1).filter(i => i >= 0);
    if (B.length) { const i = anyOf(B); say(i, anyOf(TALK[st.players[i].who].start), 700); }
  }

  function animateLast() {
    const lm = G.st.lastMove;
    if (!lm || lm.turnNo === G.lastSeenMove) return;
    G.lastSeenMove = lm.turnNo;
    if (lm.kind !== 'play') { if (G.st.players[lm.p]) toast(G.st.log[G.st.log.length - 1].msg); return; }
    const p = G.st.players[lm.p];
    // coup d'un bot ou d'un adversaire en ligne : ses pions arrivent un par un, avec un « clac »
    const seen = G.tv && G.live && lm.cells.every(i => G.live.has(i));
    const other = !seen && (p.bot || (G.kind === 'online' && lm.p !== viewerIdx()));
    const STEP = 260;
    const cells = lm.cells.slice();
    const showScore = () => {
      const pop = h('div', { class: 'big-score', style: 'color:' + p.color }, '+' + lm.score, h('small', null, lm.bingo ? 'SUPER-BONUS !' : p.name));
      document.body.append(pop); setTimeout(() => pop.remove(), 1300);
      if (lm.bingo) sfx.bingo(); else sfx.score();
    };
    if (other && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      G.hiddenCells = new Set(cells);
      G.animUntil = Date.now() + 150 + cells.length * STEP + 1300;
      cells.forEach((i, k) => setTimeout(() => {
        if (!G.hiddenCells) return;
        G.hiddenCells.delete(i);
        const c = $('#board').children[i], t = c && c.querySelector('.tile');
        if (t) { t.classList.remove('hid'); t.classList.add('dropin'); }
        sfx.land();
      }, 150 + k * STEP));
      setTimeout(showScore, 150 + cells.length * STEP + 80);
    } else {
      G.hiddenCells = null;
      showScore();
      requestAnimationFrame(() => {
        for (const i of cells) { const c = $('#board').children[i]; const t = c && c.querySelector('.tile'); if (t) t.classList.add('flash'); }
      });
    }
  }

  // ---------- Chrono ----------
  setInterval(() => {
    const st = G.st, el = $('#timer');
    if (!st || !st.settings || !st.settings.timer || st.status !== 'playing' || !$('#game').classList.contains('active')) { el.hidden = true; return; }
    if (G.hidden) { el.hidden = true; return; }
    const left = Math.ceil(st.settings.timer - (Date.now() - st.turnStarted) / 1000);
    el.hidden = false;
    el.textContent = Math.max(0, left) + ' s';
    el.classList.toggle('low', left <= 10);
    if (left <= 0 && !G.busy) {
      const cur = st.players[st.turn];
      if (G.kind !== 'online' && !cur.bot) { G.pending = []; commit(CC.pass(st, st.turn, 'timeout').state); }
      if (G.kind === 'online') {
        const vi = viewerIdx();
        if (vi === st.turn || (vi !== null && left <= -20)) { G.pending = []; G.busy = true; commit(CC.pass(st, st.turn, 'timeout').state); }
      }
    }
  }, 500);

  // ---------- Menu, fin, règles, thèmes ----------
  $('#btnMenu').onclick = () => {
    const list = h('div', { class: 'menu-list' });
    if (G.kind === 'online') list.append(
      h('button', { class: 'btn', onclick: () => { closeModal(); setTimeout(showQr, 230); } }, 'Afficher le QR code · ' + G.code),
      h('button', { class: 'btn', onclick: () => { closeModal(); copy(inviteLink(G.code)); } }, 'Copier le lien de la partie'),
      h('button', { class: 'btn', onclick: () => { closeModal(); setTimeout(tvHelp, 230); } }, 'Afficher sur une télé'));
    list.append(...[
      h('button', { class: 'btn', onclick: () => { closeModal(); setTimeout(showSettings, 230); } }, 'Paramètres de la partie'),
      h('button', { class: 'btn', onclick: () => { closeModal(); showLog(); } }, 'Historique des coups'),
      h('button', { class: 'btn', onclick: () => { closeModal(); showRules(); } }, 'Règles du jeu'),
      h('button', { class: 'btn', onclick: () => { closeModal(); setTimeout(() => startTutorial(), 250); } }, 'Revoir la visite guidée'),
      h('button', { class: 'btn', onclick: () => { closeModal(); showThemes(); } }, 'Thème'),
      G.kind !== 'online' && G.st.players.some(p => p.bot && TALK[p.who]) ? h('button', { class: 'btn', onclick: () => { prefs.quiet = !prefs.quiet; savePrefs(); closeModal(); toast(prefs.quiet ? 'Les bots se taisent' : 'Les bots parlent à nouveau'); } }, prefs.quiet ? 'Laisser parler les bots' : 'Faire taire les bots') : null,
      h('button', { class: 'btn', onclick: () => { prefs.sound = !prefs.sound; savePrefs(); closeModal(); toast(prefs.sound ? 'Son activé' : 'Son coupé'); } }, prefs.sound ? 'Couper le son' : 'Activer le son'),
      ('Notification' in window || G.kind === 'online') ? h('button', { class: 'btn', onclick: () => { closeModal(); toggleNotifs(); } }, prefs.notif ? 'Désactiver les notifications' : 'Activer les notifications de coups') : null,
      isFullscreen() ? (document.fullscreenElement ? h('button', { class: 'btn', onclick: () => { closeModal(); toggleFullscreen(); } }, 'Quitter le plein écran') : null)
        : h('button', { class: 'btn', onclick: () => { closeModal(); goFullscreen(); } }, 'Passer en plein écran'),
      h('button', { class: 'btn', onclick: () => { prefs.zoomBtn = !prefs.zoomBtn; savePrefs(); syncZoomBtn(); closeModal(); toast(prefs.zoomBtn ? 'Bouton zoom affiché sur le plateau' : 'Bouton zoom masqué : pincez ou touchez deux fois le plateau'); } }, prefs.zoomBtn ? 'Masquer le bouton zoom' : 'Afficher un bouton zoom sur le plateau'),
      h('button', { class: 'btn', onclick: () => { closeModal(); leaveGame(); } }, 'Retour à l’accueil')].filter(Boolean));
    if (G.st.status === 'playing' && viewerIdx() !== null && G.kind !== 'local' && G.kind !== 'daily' && G.kind !== 'puzzle') list.append(h('button', { class: 'btn', style: 'color:var(--bad)', onclick: () => {
      closeModal();
      modal('Abandonner ?', h('p', null, G.st.cup !== undefined ? 'La manche comptera comme une défaite.' : G.st.settings.team ? 'La partie se terminera et les bots gagneront.' : 'La partie se terminera et vous serez classé dernier.'), [{ label: 'Non' }, { label: 'Abandonner', cls: 'primary', fn: () => commit(CC.resign(G.st, viewerIdx()).state) }]);
    } }, 'Abandonner'));
    modal('Menu', list);
  };
  function showSettings() {
    const s = G.st.settings, B = CC.BOARDS[s.board], R = CC.RANGES[s.range];
    const cv = h('canvas', { width: 120, height: 120 }); drawPreview(cv, s.board);
    const dl = h('dl', { class: 'gs' });
    const row = (k, v, off) => dl.append(h('div', { class: off ? 'off' : '' }, h('dt', null, k), h('dd', null, v)));
    const opt = (k, on, v) => row(k, on ? (v || 'Oui') : 'Non', !on);
    if (G.kind === 'puzzle') row('Énigme', 'n° ' + G.pz);
    if (G.kind === 'daily') { const inf = CC.dailyInfo(G.dailyKey); row(inf.week ? 'Défi de la semaine' : 'Défi du jour', 'n° ' + inf.no + ' · ' + s.maxTurns + ' coups'); if (inf.week) row('Règle spéciale', inf.ruleName); }
    row('Cibles', R.name + ' · ' + R.bands.map(b => b[0] + '–' + b[1]).join(', '));
    row('Jetons', R.tiles + ' · ' + s.rack + ' en main');
    if (s.mode === 'duel') row('Score à atteindre', s.goal + ' pts');
    row('Chrono par tour', s.timer ? (s.timer === 90 ? '1 min 30' : s.timer >= 60 ? s.timer / 60 + ' min' : s.timer + ' s') : 'Sans', !s.timer);
    row('Échange', s.exchangeMax > 3 ? 'Tous ses jetons' : '1 à ' + s.exchangeMax + ' jetons');
    opt('Cibles secrètes', s.secret, s.secretSpin ? 'Oui, tournantes' : 'Oui');
    opt('Jokers', s.jokers, s.jokerAuto && !s.hardcore ? '2, valeur automatique' : '2, valeur au choix');
    opt('Indices', s.hints && !s.hardcore);
    opt('Pions neutres', s.neutral);
    opt('Hardcore', s.hardcore);
    const bots = G.st.players.filter(p => p.bot);
    if (bots.length) row(bots.length > 1 ? 'Bots' : 'Bot', bots.map(p => p.name + (CC.BOTS[p.who] ? ', ' + CC.BOTS[p.who].trait : '') + ' (' + ({ facile: 'facile', moyen: 'moyen', expert: 'fort' }[p.bot] || p.bot) + ')').join(', '));
    modal('Paramètres', h('div', null, h('div', { class: 'gs-top' }, cv, h('div', null, h('b', null, B.name), h('small', null, 'Mode ' + CC.MODES[s.mode].name + '. ' + CC.MODES[s.mode].desc))), dl), [{ label: 'Fermer' }]);
  }
  function leaveGame() { G.toHome = true; goHome(); }

  // ---------- Chat de la partie (messages effacés à la fin de la partie) ----------
  let chatOpen = false, chatBusy = false;
  function chatReset() { G.chat = []; G.chatLast = 0; G.chatUnread = 0; chatBadge(); }
  function chatBadge() {
    const b = $('#chatBadge'), n = G.chatUnread || 0;
    b.hidden = !n; b.textContent = n > 9 ? '9+' : String(n);
  }
  async function chatFetch() {
    if (G.kind !== 'online' || !G.code || chatBusy) return;
    chatBusy = true;
    try {
      const rows = await Net.chatList(G.code, G.chatLast || 0);
      const fresh = rows.filter(r => !(G.chat || []).some(m => m.id === r.id));
      if (fresh.length) {
        G.chat = (G.chat || []).concat(fresh);
        G.chatLast = Math.max(G.chatLast || 0, ...fresh.map(r => r.id));
        const others = fresh.filter(r => r.pid !== PID);
        if (chatOpen) renderChat();
        else if (others.length) {
          G.chatUnread = (G.chatUnread || 0) + others.length; chatBadge();
          const last = others[others.length - 1];
          toast(last.name + ' : ' + last.msg, 3200);
          clack(0.5, 1.6);
        }
      }
    } catch (e) { /* hors ligne : on réessaiera */ }
    chatBusy = false;
  }
  Net.onChat = chatFetch;
  Net.onTick = () => { if (G.kind === 'online') chatFetch(); };
  function chatTime(at) { const d = new Date(at); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function renderChat() {
    const list = $('#chatList'); if (!list) return;
    list.innerHTML = '';
    if (!(G.chat || []).length) list.append(h('p', { class: 'chat-empty' }, 'Pas encore de message. Les messages sont effacés à la fin de la partie.'));
    for (const m of G.chat || []) {
      const mine = m.pid === PID;
      const p = (G.st.players || []).find(q => q.id === m.pid) || { color: '#999', symbol: 'rond', name: m.name };
      list.append(h('div', { class: 'cm' + (mine ? ' mine' : '') },
        mine ? null : avatar(p),
        h('div', { class: 'cm-b' }, mine ? null : h('b', null, m.name), h('span', null, m.msg), h('small', null, chatTime(m.at)))));
    }
    list.scrollTop = list.scrollHeight;
  }
  async function chatSend(text) {
    text = (text || '').trim().slice(0, 200);
    if (!text) return;
    const btn = $('#chatSendBtn'); if (btn) btn.disabled = true;
    try {
      await Net.chatSend(G.code, PID, text);
      const inp = $('#chatInput'); if (inp) inp.value = '';
      await chatFetch();
    } catch (e) {
      toast(/rapide/.test(e.message) ? 'Doucement, un message à la fois.' : /fermée/.test(e.message) ? 'La partie est terminée : la discussion est close.' : 'Message non envoyé, vérifiez la connexion.', 3000);
    }
    if (btn) btn.disabled = false;
  }
  function openChat() {
    G.chatUnread = 0; chatBadge();
    const list = h('div', { class: 'chat-list', id: 'chatList' });
    const quick = h('div', { class: 'chat-quick' }, ...['Bien joué !', 'Aïe…', 'Joli coup', 'À toi !', 'Revanche ?'].map(q => h('button', { onclick: () => chatSend(q) }, q)));
    // émojis : un toucher les ajoute au message en cours
    const emo = h('div', { class: 'chat-emo' }, ...REACTIONS.map(em => h('button', { type: 'button', 'aria-label': 'Émoji ' + em, onclick: () => {
      const inp = $('#chatInput'); if (!inp) return;
      const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? inp.value.length;
      if ((inp.value.length + em.length) > 200) return;
      inp.value = inp.value.slice(0, a) + em + inp.value.slice(b); inp.focus(); inp.setSelectionRange(a + em.length, a + em.length);
    } }, em)));
    modal('Discussion', h('div', { class: 'chat-wrap' }, list, quick, emo));
    const form = h('form', { class: 'chat-form', onsubmit: (e) => { e.preventDefault(); chatSend($('#chatInput').value); } },
      h('input', { id: 'chatInput', maxlength: 200, placeholder: 'Votre message…', autocomplete: 'off', enterkeyhint: 'send' }),
      h('button', { class: 'btn primary', id: 'chatSendBtn', type: 'submit', 'aria-label': 'Envoyer' }, '➤'));
    $('#modalFoot').append(form);
    chatOpen = true;
    dlg.addEventListener('close', () => { chatOpen = false; }, { once: true });
    renderChat();
    chatFetch();
  }
  $('#btnChat').onclick = openChat;

  // ---------- Réactions emoji en ligne ----------
  const REACTIONS = ['👏', '😮', '😅', '🔥', '😂', '🤔', '😎', '🙈', '😇', '😬', '❤️', '😭'];
  let lastReact = 0;
  function showReaction(pIdx, emoji) {
    const chip = $(G.tv ? '#tvScores' : '#scores').children[pIdx];
    const r = chip ? chip.getBoundingClientRect() : { left: innerWidth / 2 - 20, bottom: 80, width: 40 };
    const el = h('div', { class: 'react-float', style: 'left:' + (r.left + r.width / 2) + 'px;top:' + (r.bottom - 6) + 'px' }, emoji);
    document.body.append(el);
    setTimeout(() => el.remove(), 2300);
    if (chip) { chip.classList.remove('bump'); void chip.offsetWidth; chip.classList.add('bump'); }
  }
  Net.onReact = (pl) => {
    if (!G.st || !G.st.players || !REACTIONS.includes(pl.e)) return;
    const i = G.st.players.findIndex(p => p.id === pl.pid);
    if (i < 0 || pl.pid === PID) return;
    showReaction(i, pl.e);
    clack(0.4, 1.4);
  };
  $('#btnReact').onclick = (e) => {
    e.stopPropagation();
    let pop = $('.react-pop');
    if (pop) { pop.remove(); return; }
    pop = h('div', { class: 'react-pop', role: 'menu' }, ...REACTIONS.map(em => h('button', { role: 'menuitem', 'aria-label': 'Réaction ' + em, onclick: () => {
      pop.remove();
      if (Date.now() - lastReact < 1200) return;
      lastReact = Date.now();
      const vi = viewerIdx();
      if (vi === null) return;
      Net.react({ pid: PID, e: em });
      showReaction(vi, em);
    } }, em)));
    $('#info').append(pop);
    setTimeout(() => document.addEventListener('click', function off(ev) { if (!ev.target.closest('.react-pop')) { const p2 = $('.react-pop'); if (p2) p2.remove(); } document.removeEventListener('click', off); }), 0);
  };

  // ---------- Première partie guidée : bulles sur les éléments du jeu ----------
  let coach = null;
  function maybeTutorial() { if (!prefs.tutoDone && !coach && myTurn() && curScreen === 'game') setTimeout(() => { if (myTurn() && !coach) startTutorial(); }, 500); }
  function startTutorial() {
    if (coach || curScreen !== 'game') return;
    const st = G.st;
    const first = !st.tiles.some(Boolean);
    const steps = [
      { el: '#targets', title: 'Les cartes cibles', text: 'Chaque ligne ou colonne de jetons que vous formez doit faire exactement l’une de ces sommes. Une carte par dizaine.' },
      { el: '#rack', fit: '.tile', title: 'Vos jetons', text: 'Faites glisser un jeton sur le plateau, ou touchez-le puis touchez une case. Glissez-le le long de la rangée pour ranger vos jetons.' },
      first
        ? { el: '#board .cell.S', title: 'Le premier coup', text: 'Posez au moins 2 jetons côte à côte, en ligne ou en colonne, en couvrant l’étoile. Leur somme doit tomber sur une cible.' }
        : { el: '#board', title: 'Croisez les lignes', text: 'Vos jetons doivent toucher ceux déjà posés. Chaque alignement que vous formez, dans les deux sens, doit tomber sur une cible.' },
      { el: '#infoText', pad: 10, title: 'Le calcul en direct', text: 'Ici s’affichent la somme et les points de votre coup. Les cases ×2, ×3 et +10 font grimper le score.' },
      { el: '#btnPlay', title: 'À vous de jouer', text: 'Quand le coup est valide, le bouton Jouer s’allume. Bloqué ? Échangez des jetons ou passez votre tour.' }
    ];
    let k = 0;
    const root = h('div', { class: 'coach', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Visite guidée' });
    const spot = h('div', { class: 'coach-spot' });
    const bubble = h('div', { class: 'coach-bubble' });
    root.append(spot, bubble);
    document.body.append(root);
    coach = root;
    const end = () => { prefs.tutoDone = true; savePrefs(); root.remove(); coach = null; window.removeEventListener('resize', place); };
    function place() {
      const s = steps[k], el = $(s.el);
      if (!el) { next(); return; }
      // le projecteur épouse l'élément : pour les jetons, seulement la rangée de jetons
      let r = el.getBoundingClientRect();
      const kids = s.fit ? [...el.querySelectorAll(s.fit)] : [];
      if (kids.length) {
        const rs = kids.map(c => c.getBoundingClientRect());
        const L = Math.min(...rs.map(q => q.left)), T = Math.min(...rs.map(q => q.top)), R = Math.max(...rs.map(q => q.right)), B = Math.max(...rs.map(q => q.bottom));
        r = { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
      }
      const pad = s.pad || 6;
      // le cadre reste entier à l'écran : jamais coupé sur les côtés
      { const L = Math.max(r.left, pad + 8), R = Math.min(r.right, innerWidth - pad - 8); r = { left: L, right: R, top: r.top, bottom: r.bottom, width: R - L, height: r.height }; }
      const rad = (parseFloat(getComputedStyle(kids[0] || el).borderRadius) || 10) + pad;
      Object.assign(spot.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px', borderRadius: Math.min(rad, 28) + 'px' });
      bubble.innerHTML = '';
      bubble.append(h('div', { class: 'coach-step' }, (k + 1) + ' / ' + steps.length), h('h3', null, s.title), h('p', null, s.text),
        h('div', { class: 'coach-btns' },
          h('button', { class: 'btn small ghost-ink', onclick: end }, 'Passer'),
          h('button', { class: 'btn small primary', onclick: next }, k === steps.length - 1 ? 'C’est parti !' : 'Suivant')));
      // la bulle se place sous l'élément s'il est en haut de l'écran, au-dessus sinon
      const below = r.top + r.height / 2 < innerHeight / 2;
      bubble.style.top = below ? Math.min(innerHeight - 200, r.bottom + pad + 12) + 'px' : '';
      bubble.style.bottom = below ? '' : Math.max(12, innerHeight - r.top + pad + 12) + 'px';
      bubble.classList.remove('in'); void bubble.offsetWidth; bubble.classList.add('in');
    }
    function next() { k++; if (k >= steps.length) end(); else place(); }
    window.addEventListener('resize', place);
    place();
  }
  // plein écran : vrai plein écran, appli installée en plein écran, ou appli iPhone installée (déjà sans barres)
  function isFullscreen() {
    return !!document.fullscreenElement || matchMedia('(display-mode: fullscreen)').matches || ((matchMedia('(display-mode: standalone)').matches || navigator.standalone) && !document.fullscreenEnabled);
  }
  function goFullscreen() {
    if (document.fullscreenEnabled) { toggleFullscreen(); return; }
    // iPhone : Safari ne permet le plein écran qu'une fois le jeu ajouté à l'écran d'accueil
    modal('Plein écran', h('div', { class: 'rules' }, h('p', null, 'Sur iPhone, le jeu passe en plein écran une fois ajouté à l’écran d’accueil :'),
      h('ul', null, h('li', null, 'dans Safari, touchez Partager (le carré avec une flèche) ;'), h('li', null, 'choisissez « Sur l’écran d’accueil » ;'), h('li', null, 'ouvrez Somme Toute depuis sa nouvelle icône.'))), [{ label: 'Compris', cls: 'primary' }]);
  }
  let fsLeaving = false;
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) { fsLeaving = true; prefs.fsWant = false; savePrefs(); await document.exitFullscreen(); }
      else { prefs.fsWant = true; savePrefs(); await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); }
    } catch (e) { fsLeaving = false; toast('Le plein écran n’est pas disponible ici.'); }
  }
  // Le navigateur quitte le plein écran dès qu'on change d'appli, et n'y revient que sur un toucher :
  // on le redemande donc au premier toucher (appli installée, ou plein écran déjà choisi dans le menu).
  const installed = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  function restoreFullscreen() {
    if (!document.fullscreenEnabled || document.fullscreenElement || prefs.fsWant === false) return;
    if (!installed() && prefs.fsWant !== true) return;
    if (/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) return;
    // clavier ouvert ou fenêtre affichée : ce n'est pas le moment
    const gap = screen.height - innerHeight;
    if (dlg.open || gap > 220) return;
    // appli installée, déjà ouverte en plein écran par le téléphone : on ne redemande rien, sinon le message du
    // navigateur revient. Seule exception : des bandes restent visibles alors que fixTopGap a déjà tout essayé.
    if (matchMedia('(display-mode: fullscreen)').matches && (gap < 20 || gapBusy)) return;
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }
  addEventListener('click', restoreFullscreen);
  // Android laisse parfois une bande vide en haut à l'ouverture, jusqu'à ce qu'on tire la barre de notifications.
  // Changer un instant le réglage « viewport-fit » lui fait recalculer la fenêtre sans rien toucher.
  var gapT, gapBusy = false;
  function fixTopGap(tries) {
    clearTimeout(gapT); gapBusy = true;
    gapT = setTimeout(() => {
      if (document.hidden || document.fullscreenElement || !matchMedia('(display-mode: fullscreen)').matches || screen.height - innerHeight < 20) { gapBusy = false; return; }
      const mv = $('meta[name=viewport]'), c = mv.content;
      if (!c.includes('viewport-fit=cover')) { gapBusy = false; return; }
      mv.content = c.replace('viewport-fit=cover', 'viewport-fit=auto');
      setTimeout(() => { mv.content = c; if (tries > 1) fixTopGap(tries - 1); else gapBusy = false; }, 150);
    }, 500);
  }
  fixTopGap(3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fixTopGap(3); });
  // en plein écran, Android utilise le geste « retour » pour en sortir : on fait aussi le retour demandé
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) return;
    if (fsLeaving) { fsLeaving = false; return; }
    setTimeout(() => {
      if (document.visibilityState !== 'visible' || !document.hasFocus() || document.fullscreenElement) return;
      if (dlg.open) closeModal(); else if (curScreen !== 'home') history.back();
    }, 350);
  });
  function showLog() {
    const ul = h('ul', { class: 'log' });
    G.st.log.slice().reverse().forEach(l => ul.append(h('li', null, l.msg)));
    modal('Historique', ul);
  }
  // Après chaque tour d'un humain, on cherche en arrière-plan le meilleur coup possible ; on garde le plus gros écart de la partie.
  // Rien ne s'affiche avant la fin.
  const missKey = () => 'cc_miss_' + (G.kind === 'online' ? G.code : G.kind === 'daily' ? missD(G.dailyKey) : G.st && G.st.cup !== undefined ? 'C' : 'L');
  let missJobs = 0;
  async function noteMissed(a, b) {
    if (!a || !b || G.tv || G.kind === 'puzzle' || a.status !== 'playing' || !a.players || b.turnNo - a.turnNo > 1 || b.turnNo < a.turnNo) return;
    const i = a.turn, p = a.players[i], lm = b.lastMove; if (!p || p.bot || (b.players[i] || {}).resigned) return;
    const got = lm && lm.p === i && lm.kind === 'play' && lm.turnNo === a.turnNo ? lm.score : 0;
    if (b.turnNo === a.turnNo && !got && b.status !== 'over') return;
    const bag = G.missed || (G.missed = {}), key = missKey();
    missJobs++;
    try {
      const L = await ai('hint', a, i, { max: 6000 }), m = L && L[0], gain = m ? m.score - got : 0;
      if (G.missed !== bag) return;
      const old = bag[i];
      if (!old || gain > old.gain) bag[i] = gain > 0 ? { gain, got, score: m.score, turn: a.turnNo, placements: m.placements.map(x => ({ i: x.i, v: x.v, j: x.j })) } : { gain: 0 };
      // de quoi donner un conseil à la fin : ce que valait chaque tour, et ce qu'il aurait pu valoir
      if (m) { const mult = (L) => L.some(c => a.cells[c] === 'R2' || a.cells[c] === 'R3'), T = bag['t' + i] || (bag['t' + i] = []); if (T.length < 60) T.push([got, Math.max(got, m.score), got ? lm.cells.length : 0, m.placements.length, got && mult(lm.cells) ? 1 : 0, mult(m.placements.map(x => x.i)) ? 1 : 0]); }
      store.set(key, bag);
    } finally { missJobs--; if (!missJobs && G.missed === bag && G.ended && dlg.open && $('#missBox')) $('#missBox').replaceWith(missBox()); }
  }
  function missBox() {
    const st = G.st, vi = viewerIdx(), box = h('div', { id: 'missBox', class: 'missed' }), M = G.missed || {};
    const L = st.players.map((p, i) => i).filter(i => M[i]);
    if (!L.length && !missJobs) return box;
    box.append(h('span', { class: 'lbl' }, 'Les plus beaux coups manqués'));
    if (missJobs) { box.append(h('p', { class: 'muted' }, 'Recherche des coups manqués…')); return box; }
    for (const i of L) {
      const m = M[i], p = st.players[i], me = i === vi && G.kind !== 'local';
      box.append(h('div', { class: 'miss-row' }, avatar(p), m.gain
        ? h('span', null, h('b', null, (me ? 'Vous pouviez' : p.name + ' pouvait') + ' marquer +' + m.score), h('small', null, 'Tour ' + (Math.floor(m.turn / st.players.length) + 1) + ' · ' + (m.got ? 'au lieu de +' + m.got : 'au lieu de rien') + ' · ' + m.placements.length + ' jeton' + (m.placements.length > 1 ? 's' : '')))
        : h('span', null, h('b', null, me ? 'Vous n’avez rien manqué' : p.name + ' n’a rien manqué'), h('small', null, 'Le meilleur coup à chaque tour')),
        m.gain ? h('button', { class: 'btn small', onclick: () => showMissed(i) }, 'Voir') : null));
    }
    const tip = G.kind !== 'local' && vi !== null && st.status === 'over' ? tipFor(st, vi, M) : '';
    if (tip) box.append(h('span', { class: 'lbl' }, 'Un conseil'), h('p', { class: 'tip' }, tip));
    return box;
  }
  // Un seul conseil, tiré des coups de la partie : celui qui coûtait le plus de points, sans répéter celui de la fois d'avant
  function tipFor(st, i, M) {
    if (M.tip) return M.tip;
    const T = M['t' + i] || [], P = st.players[i]; if (T.length < 4 || P.resigned) return '';
    const plays = st.log.filter(e => e.p === i && e.t === 'play'), sum = (L, f) => L.reduce((a, x) => a + f(x), 0), pc = (L) => Math.round(100 * sum(L, x => x[0]) / Math.max(1, sum(L, x => x[1]))), C = [];
    const add = (id, cost, text) => C.push({ id, cost, text });
    if (P.rack.some(t => t.j) && !st.settings.maxTurns) add('joker', 60, 'Il vous restait un joker à la fin. Posez-le dès qu’il permet un bon coup : il vaut n’importe quel chiffre de 1 à 20.');
    const mu = T.filter(x => x[5] && !x[4] && x[1] - x[0] >= 10); if (mu.length > 1) add('mult', sum(mu, x => x[1] - x[0]) * .8, 'À ' + mu.length + ' tours, le meilleur coup passait par une case ×2 ou ×3 que vous n’avez pas prise. Regardez d’abord ces cases, puis cherchez la somme.');
    const ps = T.filter(x => !x[0] && x[1]); if (ps.length) add('pass', sum(ps, x => x[1]), 'Vous avez passé ou échangé ' + ps.length + ' fois alors qu’un coup existait, jusqu’à +' + Math.max(...ps.map(x => x[1])) + '. Avant d’échanger, essayez de prolonger une ligne par ses deux bouts.');
    const pl = T.filter(x => x[0]), my = sum(pl, x => x[2]) / (pl.length || 1), hi = sum(pl, x => x[3]) / (pl.length || 1), f1 = (x) => x.toFixed(1).replace('.', ',').replace(',0', '');
    if (pl.length > 3 && hi - my >= 1.2) add('long', sum(pl, x => x[1] - x[0]) * .6, 'Vous posez ' + f1(my) + ' jeton' + (my >= 2 ? 's' : '') + ' par coup en moyenne, les meilleurs coups en posaient ' + f1(hi) + '. Cherchez les lignes plus longues : chaque jeton compte.');
    if (plays.length > 5 && !plays.some(e => (e.sums || []).length > 1)) add('cross', 45, 'Aucun de vos coups n’a formé deux lignes à la fois. Un jeton placé au croisement compte dans les deux.');
    if (plays.length > 5 && st.settings.mode !== 'tournantes') { const no = st.targets.filter(t => !plays.some(e => (e.sums || []).some(x => parseInt(x, 10) === t))); if (no.length) add('cible', 30, 'Vous n’avez jamais réalisé le ' + no[no.length - 1] + '. Gardez les trois cibles en tête : une ligne trop courte pour l’une convient souvent à une autre.'); }
    if (P.leftover >= 20) add('reste', P.leftover, 'Vos derniers jetons vous ont coûté ' + P.leftover + ' points. Quand la pioche se vide, posez d’abord les plus gros.');
    if (T.length > 7) { const k = T.length >> 1, a = pc(T.slice(0, k)), b = pc(T.slice(k)); if (a - b >= 20) add('fin', 40, 'Vous preniez ' + a + ' % des points possibles en première moitié de partie, puis ' + b + ' %. Sur un plateau chargé, cherchez aussi les petits espaces entre deux lignes.'); }
    const all = pc(T); if (all >= 85) { C.length = 0; add('bravo', 1, 'Rien à corriger : vous avez pris ' + all + ' % des points possibles sur la partie.'); }
    if (!C.length) return '';
    C.sort((a, b) => b.cost - a.cost); const was = store.get('cc_tip', ''), c = C.length > 1 && C[0].id === was ? C[1] : C[0];
    store.set('cc_tip', c.id); M.tip = c.text; store.set(missKey(), M); return c.text;
  }
  function showMissed(i) {
    const m = G.missed && G.missed[i]; if (!m || !m.gain) return;
    closeModal();
    // le plateau tel qu'il était à ce tour, avec le coup en pointillés
    G.ghost = new Map(m.placements.map(x => [x.i, { v: x.v, j: x.j }])); G.ghostTurn = m.turn;
    renderBoard();
    const info = $('#infoText'); info.innerHTML = '';
    info.append(h('span', { class: 'ok' }, G.st.players[i].name + ' : +' + m.score + ' possibles ici · toucher pour les résultats'));
    G.ghostBack = true;
  }

  function showEnd(force) {
    if (G.ended && !force) return;
    if (!G.ended) { recordGame(); if (G.kind === 'local') { prefs.played = (prefs.played || 0) + 1; savePrefs(); } }
    G.ended = true;
    if (G.ghostTurn != null) { G.ghost = null; G.ghostTurn = null; renderBoard(); }
    if (G.kind === 'daily') { showDailyResult(isWk(G.dailyKey)); return; }
    if (G.kind === 'puzzle') { showPuzzleResult(); return; }
    if (G.ghost) { G.ghost = null; renderBoard(); }
    const st = G.st;
    const ranked = st.players.map((p, i) => Object.assign({ i }, p)).sort((a, b) => b.score - a.score);
    const ol = h('ol', { class: 'rank' });
    ranked.forEach((p, k) => ol.append(h('li', { class: st.winners.includes(p.i) ? 'win' : '' }, h('span', { class: 'mono', style: 'width:22px' }, String(k + 1)), avatar(p), h('span', null, p.name, p.leftover ? h('small', { class: 'muted', style: 'display:block;font-weight:600' }, '−' + p.leftover + ' (jetons restants)') : ''), h('span', { class: 'sc' }, p.resigned ? 'abandon' : p.score))));
    const vi = viewerIdx(), team = st.settings.team, cup = st.cup !== undefined ? store.get('cc_cup', {}) : null;
    if (team) { ol.replaceChildren(...CC.sides(st).map((g, k) => ({ k, P: g.map(i => st.players[i]), w: st.winners.includes(g[0]) })).map(x => Object.assign(x, { q: x.P.some(p => p.resigned), sum: x.P.reduce((a, p) => a + p.score, 0) })).sort((a, b) => b.sum - a.sum)
      .map((x, n) => h('li', { class: x.w ? 'win' : '' }, h('span', { class: 'mono', style: 'width:22px' }, String(n + 1)), h('div', { class: 'duo-av' }, ...x.P.map(p => avatar(p))), h('span', null, x.k ? 'Les bots' : 'Votre équipe', h('small', { class: 'muted', style: 'display:block;font-weight:600' }, x.P.map(p => p.name + (p.resigned ? '' : ' ' + p.score)).join(' · '))), h('span', { class: 'sc' }, x.q ? 'abandon' : x.sum)))); }
    const ours = team && st.winners.length === 2 && !st.players[st.winners[0]].bot;
    const title = cup ? cupTitle(cup) : team ? (ours ? 'Votre équipe gagne' : st.winners.length === 2 ? 'Les bots gagnent' : 'Égalité') : (G.kind === 'online' || G.kind === 'solo') && st.winners.includes(vi) ? 'Victoire' : 'Partie terminée';
    if (ours || (st.winners.includes(vi) && G.kind !== 'local')) sfx.bingo();
    const btns = [{ label: 'Accueil', fn: leaveGame }];
    if (cup) btns.push({ label: cup.last === 'champion' || cup.last === 'out' ? 'Voir le tournoi' : cup.last === 'win' ? 'Manche suivante' : 'Rejouer la manche', cls: 'primary', keep: true, fn: () => cup.last === 'champion' || cup.last === 'out' ? showCup() : (closeModal(), startCup()) });
    else if (G.kind !== 'online' || viewerIdx() !== null) btns.push({ label: 'Revanche', cls: 'primary', fn: rematch });
    // le mot de la fin d'un bot
    const tb = !prefs.quiet && (G.kind === 'solo' || G.kind === 'local') ? st.players.filter(p => p.bot && TALK[p.who]) : [];
    const talker = tb.find(p => st.winners.includes(st.players.indexOf(p))) || tb[0];
    const quote = talker ? h('div', { class: 'bot-quote' }, avatar(talker), h('p', null, '« ' + TALK[talker.who][st.winners.includes(st.players.indexOf(talker)) ? 'win' : 'lose'] + ' »')) : null;
    modal(title, h('div', null, cup ? cupLine(cup) : null, ol, quote, curveBox(st), missBox()), btns);
  }
  // ---------- La partie en courbe : les scores coup par coup, et le moment où elle a basculé ----------
  function curveBox(st) {
    const Y = CC.story(st), N = Y.S.length - 1; if (st.players.length < 2 || N < 4) return null;
    const vi = viewerIdx(), team = st.settings.team, isMe = (i) => i === vi && G.kind !== 'local', whoP = (i) => isMe(i) ? 'vous' : st.players[i].name;
    const C = Y.sides.map((g, k) => team ? { name: G.tv ? g.map(i => st.players[i].name).join(' et ') : k ? 'les bots' : 'votre équipe', color: st.players[g[0]].color, symbol: st.players[g[0]].symbol, me: !k, pl: k === 1 || !!G.tv } : Object.assign({ me: isMe(g[0]), you: isMe(g[0]) }, st.players[g[0]])), mine = (i) => !!C[i].me, who = (i) => C[i].you ? 'vous' : C[i].name, say3 = (i, v, il, ils) => who(i) + ' ' + (C[i].you ? v : C[i].pl ? ils : il), cap = (t) => t[0].toUpperCase() + t.slice(1);
    const W = 340, H = 176, L = 30, R = 24, T = 20, B = 20, all = Y.S.flat(), lo = Math.min(0, ...all), top = Math.max(10, ...all), step = [10, 20, 25, 50, 100, 200, 250, 500, 1000].find(x => top / x <= 4) || 2000;
    const x = (k) => L + (W - L - R) * k / N, y = (v) => T + (H - T - B) * (1 - (v - lo) / (top * 1.04 - lo));
    const NS = 'http://www.w3.org/2000/svg', el = (n, a, ...c) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); e.append(...c); return e; };
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'gc', role: 'img', tabindex: 0 });
    for (let v = 0; v <= top; v += step) svg.append(el('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v ? 'gc-g' : 'gc-0' }), el('text', { x: L - 6, y: y(v) + 3.5, class: 'gc-t', 'text-anchor': 'end' }, String(v)));
    const tours = Y.ev.filter(e => !e.end), lastT = tours[tours.length - 1].tour;
    svg.append(el('text', { x: L, y: H - 4, class: 'gc-t' }, 'Tour 1'), el('text', { x: W - R, y: H - 4, class: 'gc-t', 'text-anchor': 'end' }, 'Tour ' + lastT));
    if (Y.k && !Y.wire) svg.append(el('line', { x1: x(Y.k), x2: x(Y.k), y1: T - 4, y2: H - B, class: 'gc-k' }), el('text', { x: Math.max(L + 24, Math.min(W - R - 24, x(Y.k))), y: 11, class: 'gc-b', 'text-anchor': 'middle' }, 'Bascule'));
    // une couleur et un tracé par joueur, son symbole au bout : jamais la couleur seule
    const DASH = ['', '7 4', '2 4', '10 4 2 4'], order = C.map((p, i) => i).sort((a, b) => mine(a) - mine(b)); let d = 1;
    const g = el('g', { class: 'gc-in' }), ends = order.map(i => ({ i, y: y(Y.S[N][i]) })).sort((a, b) => a.y - b.y);
    for (const i of order) { const me = mine(i) || !C.some(c => c.me) && i === 0; g.append(el('polyline', { points: Y.S.map((r, k) => x(k).toFixed(1) + ',' + y(r[i]).toFixed(1)).join(' '), class: 'gc-l' + (me ? ' me' : ''), style: '--c:' + C[i].color, 'stroke-dasharray': me ? '' : DASH[d++ % 4] })); }
    ends.forEach((e, k) => { if (k) e.y = Math.max(e.y, ends[k - 1].y + 16); }); for (let k = ends.length - 1, m = H - B + 4; k >= 0; k--) { ends[k].y = Math.min(ends[k].y, m); m = ends[k].y - 16; }
    for (const e of ends) { const s = symSvg(C[e.i].symbol); s.setAttribute('x', W - R + 7); s.setAttribute('y', e.y - 7); s.setAttribute('width', 14); s.setAttribute('height', 14); s.setAttribute('class', 'gc-s' + (mine(e.i) ? ' me' : '')); s.style.setProperty('--c', C[e.i].color); svg.append(s); }
    svg.append(g); if (Y.k && !Y.wire) svg.append(el('circle', { cx: x(Y.k), cy: y(Y.S[Y.k][Y.w]), r: 4.5, class: 'gc-d' }));
    const cur = el('line', { y1: T, y2: H - B, class: 'gc-c', visibility: 'hidden' }); svg.append(cur);
    // la phrase
    const t = Y.k ? Y.ev[Y.k - 1] : null; let say = '';
    if (Y.w !== null) say = Y.wire ? cap(say3(Y.w, 'avez', 'a', 'ont')) + ' mené du début à la fin.'
      : t.end ? 'Tout s’est joué au décompte des jetons restants : ' + say3(Y.w, 'passez', 'passe', 'passent') + ' devant.'
      : 'Tour ' + t.tour + ' : ' + say3(Y.w, 'passez', 'passe', 'passent') + ' devant avec +' + t.pts + ', et ' + (C[Y.w].you ? 'vous y restez.' : C[Y.w].pl ? 'y restent.' : 'y reste.');
    else if (!Y.quit) say = 'Égalité parfaite.';
    const b = Y.best, facts = [b ? 'Plus gros coup : ' + whoP(b.p) + ', +' + b.pts + ' au tour ' + b.tour : '', Y.changes ? Y.changes + '\u00a0changement' + (Y.changes > 1 ? 's' : '') + '\u00a0de\u00a0meneur' : ''].filter(Boolean).join(' · ');
    svg.setAttribute('aria-label', 'Courbe des scores. ' + say + ' ' + facts);
    const read = h('p', { class: 'gc-read', 'aria-live': 'polite' }, facts); let at = null;
    // un doigt sur la courbe : les scores à ce moment-là
    const look = (k) => { at = k; if (k === null) { cur.setAttribute('visibility', 'hidden'); read.textContent = facts; return; }
      cur.setAttribute('visibility', 'visible'); cur.setAttribute('x1', x(k)); cur.setAttribute('x2', x(k)); const e = k ? Y.ev[k - 1] : null;
      read.replaceChildren(h('b', null, !e ? 'Départ' : e.end ? 'Jetons restants' : 'Tour ' + e.tour + ' · ' + cap(whoP(e.p)) + (e.t === 'play' ? ' +' + e.pts : e.t === 'pass' ? ' passe' : ' échange')), h('br'), C.map((p, i) => cap(who(i)) + ' ' + Y.S[k][i]).join(' · ')); };
    const from = (e) => { const r = svg.getBoundingClientRect(); look(Math.max(0, Math.min(N, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * N)))); };
    svg.addEventListener('pointerdown', from); svg.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) from(e); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => svg.addEventListener(n, () => look(null)));
    svg.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); look(Math.max(0, Math.min(N, (at === null ? (s > 0 ? -1 : N + 1) : at) + s))); } }); svg.addEventListener('blur', () => look(null));
    return h('div', { class: 'gc-box' }, h('span', { class: 'lbl' }, 'La partie en courbe'), say ? h('p', { class: 'gc-say' }, say) : null, svg, read);
  }
  // ---------- Tournoi : les six bots à la suite ----------
  // i : manche en cours ; miss : défaites (trois et l'on repart du début) ; won : tournois gagnés ; clean : sans défaite
  const CUP = [['armand', 'express', 'facile'], ['arielle', 'classique', 'facile'], ['patrice', 'coeur', 'normal'], ['gisele', 'croix', 'normal'], ['bertrand', 'archipel', 'normal', .55], ['colette', 'original', 'normal', .55]];
  const getCup = () => Object.assign({ i: 0, miss: 0, won: 0, clean: 0 }, store.get('cc_cup', {}));
  const cupSave = () => { const v = store.get('cc_cupSave', null), c = getCup(); return v && v.st && v.st.status === 'playing' && v.st.cup === c.i ? v : null; };
  function renderCup() { const c = getCup(), on = c.i || c.miss || cupSave(); $('#cupSub').textContent = on ? 'Manche ' + (c.i + 1) + ' sur 6 · ' + CC.BOTS[CUP[c.i][0]].name : c.won ? 'Gagné ' + c.won + ' fois' : 'Du plus doux au plus fort'; }
  function startCup() {
    const v = cupSave(); if (v) { resumeLocal(v); return; }
    const c = getCup(), [id, board, range, slip] = CUP[c.i], me = { name: prefs.name || 'Vous', color: prefs.color, symbol: prefs.symbol }, B = botPlayer(id);
    if (B.color === (me.color || CC.PLAYER_COLORS[0])) delete B.color; if (B.symbol === (me.symbol || CC.SYMBOLS[0])) delete B.symbol;
    const st = CC.newGame({ board, range }, [me, B]); st.cup = c.i; if (slip) st.players.find(p => p.bot).slip = slip; startLocal('solo', st);
  }
  function cupResult(st) {
    const c = getCup(), me = st.players.findIndex(p => !p.bot); if (st.cup !== c.i) return; c.t = Date.now(); c.n = c.i;
    if (st.winners.length > 1) c.last = 'tie';
    else if (st.winners[0] !== me) { c.miss++; c.last = 'loss'; if (c.miss >= 3) { c.i = 0; c.miss = 0; c.last = 'out'; } }
    else { c.i++; c.last = 'win'; if (c.i >= CUP.length) { c.won++; if (!c.miss) c.clean++; c.i = 0; c.miss = 0; c.last = 'champion'; } }
    store.set('cc_cup', c); setTimeout(checkAch, 1500);
  }
  const cupTitle = (c) => ({ win: 'Manche ' + (c.n + 1) + ' gagnée', loss: 'Manche perdue', tie: 'Égalité', out: 'Tournoi perdu', champion: 'Tournoi gagné !' }[c.last]);
  function cupLine(c) {
    const nx = CC.BOTS[CUP[c.i][0]];
    return h('p', { class: 'cup-line' }, { win: 'Prochain adversaire : ' + nx.name + ', ' + nx.trait + '.', loss: 'Même adversaire, nouveau tirage. ' + (c.miss === 2 ? 'Attention : à la prochaine défaite, tout recommence.' : 'Encore deux défaites et tout recommence.'), tie: 'La manche se rejoue, sans défaite comptée.', out: 'Trois défaites : le tournoi repart d’Armand.', champion: 'Les six bots sont battus.' + (c.won === 1 ? ' Vous gagnez les pions Laurier.' : '') }[c.last]);
  }
  function showCup() {
    const c = getCup(), v = cupSave(), going = c.i || c.miss || v;
    const list = h('ol', { class: 'cup-list' }, ...CUP.map(([id, b], k) => { const B = CC.BOTS[id], done = k < c.i; return h('li', { class: done ? 'done' : k === c.i ? 'now' : '' }, avatar(B), h('span', null, h('b', null, B.name + ', ' + B.trait), h('small', null, 'Plateau ' + CC.BOARDS[b].name)), done ? ico('check', 22) : h('span', { class: 'bot-lv l-' + B.level }, LEVELS[B.level])); }));
    const box = h('div', { class: 'cup' }, h('p', { class: 'muted' }, 'Battez les six bots à la suite, chacun sur son plateau. À la troisième défaite, tout recommence. Bertrand et Colette y sont un peu plus distraits que d’habitude.'),
      h('div', { class: 'cup-miss' }, h('span', null, 'Défaites'), ...[0, 1, 2].map(k => h('i', { class: k < c.miss ? 'on' : '' })), h('span', { class: 'cup-won' }, c.won ? 'Tournois gagnés : ' + c.won : 'À gagner : pions Laurier')), list);
    modal('Tournoi des bots', box, [{ label: 'Plus tard' }, { label: v ? 'Reprendre la manche' : (going ? 'Affronter ' : 'Commencer contre ') + CC.BOTS[CUP[c.i][0]].name, cls: 'primary', fn: startCup }]);
  }
  $('#btnCup').onclick = showCup;
  // ---------- Événements de saison ----------
  const SEASONS = {
    noel: { board: 'sapin', em: 'sapin', title: 'Plateau Sapin', won: 'Jetons en or gagnés ✓', todo: 'Gagnez-y une partie : jetons en or', until: 'jusqu’au 6 janvier' },
    halloween: { board: 'citrouille', em: '🎃', title: 'Plateau Citrouille', won: 'Jetons potiron gagnés ✓', todo: 'Gagnez-y une partie : jetons potiron', until: 'jusqu’au 2 novembre' }
  };
  function renderSeason() {
    const k = CC.season(), E = SEASONS[k], b = $('#btnSeason'), f = $('#fall');
    b.hidden = !E;
    if (!E) { f.innerHTML = ''; return; }
    b.replaceChildren(h('span', { class: 'ico' }, E.em === 'sapin' ? treeIco() : E.em), h('span', null, E.title + ' · ' + E.until, h('small', null, gotAch()[k === 'noel' ? 'noel' : 'hallo'] ? E.won : E.todo)));
    b.onclick = () => { openSetup('solo'); S.settings.board = E.board; renderSetup(); };
    // neige de Noël, ou chauves-souris, sur l'accueil seulement
    if (f.dataset.k === k && f.children.length) return;
    f.dataset.k = k; f.innerHTML = '';
    const n = k === 'noel' ? 26 : 7;
    for (let i = 0; i < n; i++) {
      const z = 3 + Math.random() * 5, el = h('i', { style: k === 'noel' ? `left:${(Math.random() * 100).toFixed(1)}%;width:${z.toFixed(1)}px;height:${z.toFixed(1)}px;animation-duration:${(9 + Math.random() * 9).toFixed(1)}s;animation-delay:-${(Math.random() * 18).toFixed(1)}s;--sw:${(Math.random() * 60 - 30).toFixed(0)}px`
        : `top:${(8 + Math.random() * 60).toFixed(0)}%;animation-duration:${(12 + Math.random() * 12).toFixed(0)}s;animation-delay:-${(Math.random() * 20).toFixed(0)}s;scale:${(.6 + Math.random() * .7).toFixed(2)}` });
      if (k !== 'noel') el.innerHTML = '<svg viewBox="0 0 48 20" width="40"><path fill="currentColor" d="M24 6l2-4 2 4c6-5 13-5 19-2-4 2-5 6-5 9-4-3-8-2-10 1-3-2-6-1-8 5-2-6-5-7-8-5-2-3-6-4-10-1 0-3-1-7-5-9 6-3 13-3 19 2l2-4z"/></svg>';
      f.append(el);
    }
  }

  // ---------- Défi du jour et défi de la semaine ----------
  // un seul essai par jour ou par semaine ; le tirage dépend de la date du téléphone
  // Les deux partagent le même code : la clé dit lequel (« 2026-12-30 », ou « S2026-12-28 » pour la semaine du lundi 28)
  const isWk = (key) => String(key)[0] === 'S', dStore = (w) => w ? 'cc_week' : 'cc_daily', dHistKey = (key) => isWk(key) ? 'cc_weekHist' : 'cc_dailyHist', missD = (key) => isWk(key) ? 'W' : 'D';
  const weekKey = () => { const k = dayKey(); return 'S' + dayShift(k, -((new Date(k + 'T12:00:00').getDay() + 6) % 7)); }, nowKey = (w) => w ? weekKey() : dayKey();
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function dayShift(key, n) { const d = new Date(key + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d); }
  const dayName = (key) => new Date(key + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const dailyTurns = (st) => st.log.filter(e => e.p === 0 && (e.t === 'play' || e.t === 'pass' || e.t === 'exchange')).map(e => e.pts || 0);
  function getDaily(w) { const d = store.get(dStore(w), null); return d && d.key === nowKey(w) ? d : null; }
  function dailyHist() { return store.get('cc_dailyHist', {}); }
  function dailyStreak() {
    const H = dailyHist(); let k = dayKey(), n = 0;
    if (!H[k]) k = dayShift(k, -1);
    while (H[k]) { n++; k = dayShift(k, -1); }
    return n;
  }
  function saveDaily() {
    const sk = dStore(isWk(G.dailyKey)), hk = dHistKey(G.dailyKey), old = store.get(sk, null) || {}, over = G.st.status === 'over';
    const d = { key: G.dailyKey, st: G.st, ref: old.key === G.dailyKey ? old.ref : null, mv: G.mv, sent: old.key === G.dailyKey ? old.sent : 0, bad: old.key === G.dailyKey ? old.bad : undefined };
    if (over) { d.done = true; d.score = G.st.players[0].score; d.pts = dailyTurns(G.st); const H = store.get(hk, {}); if (!H[d.key]) { H[d.key] = { s: d.score }; store.set(hk, H); setTimeout(checkAch, 1200); } }
    store.set(sk, d); if (over && !d.sent) sendDaily();
  }
  // les coups joués, tels que le serveur les rejouera pour recalculer le score
  function noteDaily(m) { if (G.kind === 'daily' && G.mv) G.mv.push(m); }
  // score du bot Fort sur le même tirage, calculé en arrière-plan puis gardé
  let refBusy = null;
  function dailyRef(key) {
    const sk = dStore(isWk(key)), d = store.get(sk, null);
    if (d && d.key === key && d.ref != null) return Promise.resolve(d.ref);
    if (refBusy && refBusy.key === key) return refBusy.p;
    const p = ai('daily', key).then(ref => {
      refBusy = null;
      const c = store.get(sk, null); if (c && c.key === key) { c.ref = ref; store.set(sk, c); }
      const hk = dHistKey(key), H = store.get(hk, {}); if (H[key]) { H[key].r = ref; store.set(hk, H); checkAch(); }
      return ref;
    });
    refBusy = { key, p };
    return p;
  }
  // l'accueil annonce toujours ce qui reste à faire : le jour d'abord, puis la semaine
  const dailyNext = () => { const d = getDaily(); return !!(d && d.done && !(getDaily(true) || {}).done); };
  function renderDaily() {
    const d = getDaily(), w = getDaily(true), n = dailyStreak(), left = (x) => 'coup ' + (x.st.turnNo + 1) + ' sur ' + x.st.settings.maxTurns;
    $('#dailyDay').textContent = String(new Date().getDate());
    $('#dailySub').textContent = dailyNext() ? (w ? 'Semaine : ' + left(w) : 'Reste la semaine') : d && d.done ? d.score + ' pts' + (n > 1 ? ' · ' + n + ' jours' : ' · fait ✓')
      : d ? 'Jour : ' + left(d) : w && w.done ? 'Reste celui du jour' : 'Jour et semaine';
    $('#btnDaily').classList.toggle('done', !!(d && d.done));
  }
  const dailyTabs = (w) => { const box = h('div', { class: 'chips three two seg dy-tabs' }); segments(box, [[false, 'Du jour'], [true, 'De la semaine']], !!w, (v) => { if (v !== !!w) openDaily(v); }); return box; };
  function openDaily(w) {
    w = !!w; const d = getDaily(w), key = nowKey(w), inf = CC.dailyInfo(key), N = inf.turns;
    if (d && d.done) { showDailyResult(w); return; }
    const start = () => {
      const me = { name: prefs.name || 'Vous', color: prefs.color, symbol: prefs.symbol };
      const st = d ? d.st : CC.newDaily(key, me), mk = 'cc_miss_' + missD(key);
      if (!d) store.del(mk); G.mv = d ? d.mv : [];
      Net.stop();
      Object.assign(G, { kind: 'daily', dailyKey: key, st, code: null, pending: [], order: [], selected: null, jv: {}, hintsUsed: {}, lastSeenMove: st.lastMove && st.lastMove.turnNo, ended: false, busy: false, missed: store.get(mk, null), ghost: null, ghostTurn: null, ghostBack: false, lastHuman: undefined });
      enterGame(); saveLocal(); nextStep(!!d); dailyRef(key);
    };
    const plan = 'Plateau ' + CC.BOARDS[inf.board].name + ' · ' + N + ' coups';
    modal('Défis', h('div', { class: 'daily-intro' }, dailyTabs(w), h('b', null, 'n° ' + inf.no + ' · ' + (w ? 'jusqu’au ' + dayName(dayShift(key.slice(1), 6)) : dayName(key))),
      w ? h('div', { class: 'wk-rule' }, h('b', null, inf.ruleName), h('span', null, inf.ruleDesc)) : null,
      h('p', null, 'Marquez le plus de points. Tout le monde a le même plateau, les mêmes cibles et la même pioche.'),
      h('p', { class: 'muted' }, d ? plan + '. Coup ' + (d.st.turnNo + 1) + ' à jouer, ' + d.st.players[0].score + ' pts.' : plan + '. ' + (w ? 'Un seul essai, en une ou plusieurs fois.' : 'Un seul essai, sans indice.') + ' Échanger ou passer compte comme un coup.')), [{ label: 'Plus tard' }, { label: d ? 'Reprendre' : 'Jouer', cls: 'primary', fn: start }]);
  }
  function medal(score, ref) { return ref ? (score >= ref ? ['🏆', 'Vous avez égalé ou battu le bot Fort !'] : score >= ref * .75 ? ['🥇', 'Médaille d’or'] : score >= ref * .5 ? ['🥈', 'Médaille d’argent'] : ['🥉', 'Médaille de bronze']) : null; }
  function showDailyResult(w) {
    const d = getDaily(w) || store.get(dStore(w), null); if (!d || !d.done) return;
    const inf = CC.dailyInfo(d.key), m = medal(d.score, d.ref), n = dailyStreak();
    const body = h('div', { class: 'daily-end', 'data-k': d.key }, curScreen === 'home' ? dailyTabs(w) : null, inf.week ? h('p', { class: 'muted' }, inf.ruleName + ' · Plateau ' + CC.BOARDS[inf.board].name) : null,
      h('div', { class: 'de-score' }, m ? h('span', { class: 'de-medal' }, m[0]) : null, h('b', null, String(d.score)), h('span', null, 'pts')),
      h('p', null, m ? m[1] : 'Calcul du score du bot Fort…'),
      h('div', { class: 'dturns big' + (inf.week ? ' wk' : '') }, ...d.pts.map(p => h('i', { class: 'done' }, String(p)))),
      h('dl', { class: 'gs' }, h('div', null, h('dt', null, 'Bot Fort, même tirage'), h('dd', null, d.ref != null ? d.ref + ' pts' : '…')),
        inf.week ? null : h('div', null, h('dt', null, 'Jours de suite'), h('dd', null, String(n))),
        h('div', null, h('dt', null, 'Prochain défi'), h('dd', null, inf.week ? 'lundi' : 'à minuit'))),
      rankBox(d),
      G.kind === 'daily' && curScreen === 'game' && G.st ? missBox() : null);
    modal((inf.week ? 'Semaine n° ' : 'Défi n° ') + inf.no, body, [{ label: 'Accueil', fn: () => { if (curScreen !== 'home') leaveGame(); } }, { label: 'Partager', cls: 'primary', keep: true, fn: () => shareDaily(d) }]);
    if (d.ref == null) dailyRef(d.key).then(() => { if (dlg.open && dlg.querySelector(`.daily-end[data-k="${d.key}"]`)) showDailyResult(w); });
  }
  // ---------- Classement du défi ----------
  let sending = null;
  // envoie les coups (jamais le score) ; sans réseau, on réessaie plus tard
  function sendDaily() { return sending = sending || Promise.all(['cc_daily', 'cc_week'].map(sendOne)).then(() => { sending = null; }); }
  async function sendOne(sk) {
    const d = store.get(sk, null); if (!prefs.rank || !prefs.name || !d || !d.done || (d.sent && !(d.sent === -2 && d.bad !== prefs.name)) || !d.mv) return;
    try {
      const r = await Net.dailySend({ day: d.key, pid: PID, key: KEY, name: prefs.name, color: prefs.color, symbol: prefs.symbol, mv: d.mv });
      const c = store.get(sk, null); if (c && c.key === d.key) { c.sent = r.ok ? 1 : r.why === 'pseudo' ? -2 : -1; c.bad = r.why === 'pseudo' ? prefs.name : undefined; store.set(sk, c); }
    } catch (e) {}
  }
  function rankBox(d) {
    const list = h('ol', { class: 'dr-list' }), tabs = h('div', { class: 'chips row3 dr-tabs' }), note = h('p', { class: 'muted dr-note' }), act = h('div'), box = h('div', { class: 'dr' }, h('span', { class: 'lbl' }, CC.dailyInfo(d.key).week ? 'Classement de la semaine' : 'Classement du jour'), tabs, list, note, act);
    let data = null, err = false; const wk = isWk(d.key), sk = dStore(wk), when = wk ? 'cette semaine' : 'aujourd’hui';
    const mute = store.get('cc_mute', []), hid = (p) => !p.me && (!p.name || mute.includes(p.name));
    const row = (p) => h('li', { class: p.me ? 'me' : hid(p) ? 'hid' : '', onclick: p.me || hid(p) || !p.id ? null : () => report(p) }, h('b', { class: 'dr-n' }, String(p.r)), avatar({ color: CC.PLAYER_COLORS.includes(p.color) ? p.color : '#777', symbol: CC.SYMBOLS.includes(p.symbol) ? p.symbol : CC.SYMBOLS[0] }), h('span', { class: 'dr-p' }, hid(p) ? 'Pseudo masqué' : p.name), h('b', { class: 'dr-s' }, String(p.score)));
    const draw = () => {
      const fr = prefs.rankTab === 'amis', L = data ? (fr ? data.friends : data.top) : [];
      tabs.replaceChildren(...[['tous', 'Tout le monde'], ['amis', 'Mes amis']].map(([k, t]) => h('button', { type: 'button', class: 'chip' + ((k === 'amis') === fr ? ' on' : ''), 'aria-pressed': (k === 'amis') === fr ? 'true' : 'false', onclick: () => { prefs.rankTab = k; savePrefs(); draw(); } }, t)));
      list.replaceChildren(...L.map((p, i) => row(fr ? Object.assign({}, p, { r: 1 + L.filter(q => q.score > p.score).length }) : p)), ...(!fr && data && data.me && !L.some(p => p.me) ? [row(data.me)] : []));
      const alone = !L.some(p => !p.me), c = store.get(sk, null) || {};
      note.textContent = err ? 'Classement indisponible sans connexion.' : !data ? 'Chargement…' : c.key === d.key && c.sent === -2 ? 'Votre pseudo ne peut pas être affiché dans le classement. Changez-le dans « Mon profil » : votre score partira ensuite.' : c.key === d.key && c.sent === -1 ? 'Votre score n’a pas pu être vérifié : il n’est pas classé.' : !d.mv ? 'Ce défi a été joué avant l’arrivée du classement : il n’est pas classé.'
        : fr && alone ? 'Vos amis sont les personnes avec qui vous avez joué en ligne. Personne d’autre n’est encore classé ' + when + '.' : !fr && !L.length ? 'Personne n’est encore classé ' + when + '.' : !fr && data.n > 1 ? data.n + ' joueurs classés' : '';
      act.replaceChildren(prefs.rank ? h('button', { type: 'button', class: 'link st-del', onclick: leave }, 'Me retirer du classement')
        : h('div', null, h('p', { class: 'muted' }, 'Votre pseudo, votre pion et votre score seront visibles de tous. Vous pourrez vous retirer quand vous voulez.'), h('button', { type: 'button', class: 'btn primary dr-go', onclick: join }, 'Participer au classement')));
    };
    // un pseudo déplacé : masqué tout de suite sur ce téléphone, et pour tous à trois signalements
    const report = (p) => modal('Signaler « ' + p.name + ' » ?', h('p', null, 'Ce pseudo sera masqué sur votre téléphone. Si trois joueurs le signalent, il le sera pour tout le monde.'), [{ label: 'Annuler', keep: true, fn: () => showDailyResult(wk) }, { label: 'Signaler', cls: 'primary', keep: true, fn: async () => {
      store.set('cc_mute', mute.concat(p.name).slice(-50)); try { const r = await Net.call('cc_daily_report', { p_day: d.key, p_id: p.id, p_pid: PID, p_key: KEY }); toast(r === 'inconnu' ? 'Pseudo masqué ici. Participez au classement pour que votre signalement compte.' : 'Merci, c’est signalé', 3500); } catch (e) { toast('Masqué ici, mais le signalement n’est pas parti'); } showDailyResult(wk); } }]);
    const load = async () => { try { await sendDaily(); data = await Net.call('cc_daily_board', { p_day: d.key, p_pid: PID, p_friends: Object.entries(store.get('cc_friends', {})).filter(([, f]) => !f.x).map(([id]) => id) }); err = false; } catch (e) { err = true; } draw(); };
    const join = () => { if (!prefs.name) { toast('Choisissez d’abord un pseudo'); openProfile(); return; } prefs.rank = 1; savePrefs(); draw(); load(); };
    const leave = async () => { try { await Net.call('cc_daily_leave', { p_pid: PID, p_key: KEY }); } catch (e) { toast('Connexion au serveur impossible. Réessayez.'); return; } prefs.rank = 0; savePrefs(); for (const k of ['cc_daily', 'cc_week']) { const c = store.get(k, null); if (c) { c.sent = 0; store.set(k, c); } } toast('Vos scores ont été retirés'); load(); };
    draw(); load(); return box;
  }
  async function shareDaily(d) {
    const m = medal(d.score, d.ref), url = location.origin + location.pathname + (isWk(d.key) ? '?defi=semaine' : '?defi'), inf = CC.dailyInfo(d.key);
    const text = 'Somme Toute · ' + (inf.week ? 'Défi de la semaine n° ' + inf.no + ' (' + inf.ruleName + ')' : 'Défi n° ' + inf.no + ' (' + dayName(d.key) + ')') + '\n' + (m ? m[0] + ' ' : '') + d.score + ' pts en ' + d.pts.length + ' coups : ' + d.pts.join(' · ') + '\nÀ toi de faire mieux !';
    if (navigator.share) { try { await navigator.share({ title: 'Somme Toute', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copy(text + '\n' + url);
  }

  // ---------- Énigmes : un coup à trouver ----------
  const PZ = window.CC_PUZZLES || [];
  const CHAPTERS = ['Échauffement', 'Malin', 'Coriace', 'Casse-tête'];
  const pzSave = () => store.get('cc_puz', {});
  const pzStars = (n) => (pzSave()[n] || {}).s || 0;
  const pzDone = () => Object.values(pzSave()).filter(x => x.s).length;
  // on peut toujours laisser jusqu'à deux énigmes de côté
  const pzOpen = (n) => n <= pzDone() + 3;
  function starRow(s) { const r = h('span', { class: 'stars', 'aria-label': s + ' étoile' + (s > 1 ? 's' : '') + ' sur 3' }); r.innerHTML = [1, 2, 3].map(k => '<svg viewBox="0 0 24 24" class="' + (k <= s ? 'on' : '') + '"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.200l-5.700 3.100 1.200-6.400L2.800 9.500l6.400-.8z"/></svg>').join(''); return r; }
  function renderPuzzles() {
    const n = pzDone(), S = pzSave(), st = Object.values(S).reduce((a, x) => a + (x.s || 0), 0);
    $('#puzzleSub').textContent = n ? n + ' sur ' + PZ.length + ' · ' + st + ' ★' : PZ.length + ' à résoudre';
  }
  function showPuzzles() {
    const box = h('div', { class: 'pz-list' }, h('p', { class: 'muted' }, 'Un plateau, 6 jetons, un seul coup : trouvez celui qui rapporte le plus.'));
    let next = null;
    for (let c = 0; c * 15 < PZ.length; c++) {
      const g = h('div', { class: 'pz-grid' }); let got = 0;
      for (let n = c * 15 + 1; n <= Math.min(PZ.length, c * 15 + 15); n++) {
        const s = pzStars(n), open = pzOpen(n); got += s;
        if (open && !s && !next) next = n;
        g.append(h('button', { class: (s ? 'done' : '') + (open ? '' : ' locked') + (next === n ? ' next' : ''), 'aria-label': 'Énigme ' + n + (open ? '' : ', verrouillée'), onclick: () => { if (!open) { toast('Résolvez d’abord les énigmes précédentes.'); return; } closeModal(); startPuzzle(n); } }, h('b', null, String(n)), s ? starRow(s) : null));
      }
      box.append(h('div', { class: 'pz-ch' }, h('b', null, CHAPTERS[c] || 'Suite'), h('span', null, got + ' / 45 ★')), g);
    }
    modal('Énigmes', box, next ? [{ label: pzDone() ? 'Continuer · n° ' + next : 'Commencer', cls: 'primary', fn: () => startPuzzle(next) }] : []);
    const el = box.querySelector('.next'); if (el && next > 15) el.scrollIntoView({ block: 'center' });
  }
  function puzzleState(n) {
    const p = PZ[n - 1];
    const st = CC.newGame({ board: p.b, range: p.r, hints: false, maxTurns: 1 }, [{ name: prefs.name || 'Vous', color: prefs.color, symbol: prefs.symbol }, { name: 'Autre' }]);
    st.turn = 0; st.targets = p.t.slice(); st.bag = []; st.log = [{ t: 'start', msg: 'Énigme ' + n }];
    p.g.split(' ').forEach((x) => { const [i, v, q] = x.split('.').map(Number); st.tiles[i] = { v, p: q, t: -1 }; });
    st.players[0].rack = p.h.map((v, k) => ({ id: n * 100 + k, v }));
    return st;
  }
  function startPuzzle(n) {
    Net.stop(); clearTimeout(G.botTimer);
    Object.assign(G, { kind: 'puzzle', pz: n, st: puzzleState(n), code: null, pending: [], order: [], selected: null, jv: {}, hintsUsed: {}, lastSeenMove: null, ended: false, busy: false, missed: null, ghost: null, ghostTurn: null, ghostBack: false, lastHuman: undefined, hidden: false });
    enterGame(); nextStep();
  }
  function showPuzzleResult() {
    const n = G.pz, max = PZ[n - 1].m, pts = G.st.players[0].score, S = pzSave(), old = S[n] || {};
    let s = pts >= max ? 3 : pts >= max * .75 ? 2 : pts >= max * .5 ? 1 : 0;
    if (old.see) s = Math.min(s, 1);
    if (s > (old.s || 0)) { S[n] = Object.assign(old, { s, d: old.d || dayKey() }); store.set('cc_puz', S); checkAch(); }
    if (s === 3) sfx.bingo(); else if (s) sfx.score(); else sfx.back();
    const nx = [n + 1, n + 2, n + 3].find(k => k <= PZ.length && pzOpen(k) && !pzStars(k)) || (n < PZ.length && pzOpen(n + 1) ? n + 1 : null);
    const body = h('div', { class: 'daily-end' }, h('div', { class: 'pz-stars' }, starRow(s)),
      h('div', { class: 'de-score' }, h('b', null, String(pts)), h('span', null, 'pts sur ' + max)),
      h('p', null, pts >= max ? (old.see ? 'C’est bien ce coup-là !' : 'Meilleur coup trouvé !') : s ? 'Bien joué, mais il y a encore mieux.' : 'Il y a beaucoup mieux à trouver.'),
      pts >= max ? null : h('button', { class: 'link pz-sol', onclick: () => showSolution(n) }, 'Voir la solution'));
    const btns = [{ label: 'Énigmes', keep: true, fn: showPuzzles }];
    if (pts < max) btns.push({ label: 'Réessayer', cls: s ? '' : 'primary', fn: () => startPuzzle(n) });
    if (nx && (s || pzStars(n))) btns.push({ label: 'Suivante', cls: 'primary', fn: () => startPuzzle(nx) });
    modal('Énigme ' + n, body, btns);
  }
  function showSolution(n) {
    const S = pzSave(); S[n] = Object.assign(S[n] || {}, { see: 1 }); store.set('cc_puz', S);
    closeModal(); startPuzzle(n);
    G.st.status = 'over'; G.ended = true; G.ghostBack = true;
    G.ghost = new Map(PZ[n - 1].s.map(([i, v]) => [i, { v }]));
    render();
    const info = $('#infoText'); info.innerHTML = ''; info.append(h('span', { class: 'ok' }, 'Solution : +' + PZ[n - 1].m + ' · toucher ici pour rejouer'));
  }

  // ---------- Succès ----------
  // d : [actuel, objectif] ; r : récompense [type, clé]
  const MED = { cup: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5H4.500c0 3 1.200 4.500 3.700 4.800M16 5h3.500c0 3-1.200 4.500-3.700 4.800M12 13v4M8.500 20h7M10 17h4v3h-4z', star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1.100 5.900L12 16.900l-5.300 2.800 1.100-5.900L3.500 9.700l5.900-.8z', fire: 'M12 3c1 4 5.500 5.500 5.500 10.500a5.500 5.500 0 0 1-11 0c0-2.500 1.500-3.500 2-5.500 1.500.5 2.300 1.500 2.500 3C12.500 9 12.500 6 12 3z', bolt: 'M13 3 5.500 13.500H11L10 21l8-11h-5.500z', target: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7', cross: 'M9.500 4h5v5.500H20v5h-5.500V20h-5v-5.500H4v-5h5.500z', map: 'M4 6.500 9.500 4l5 2.500L20 4v13.500L14.500 20l-5-2.500L4 20zM9.500 4v13.500M14.500 6.500V20', cal: 'M5 6h14v14H5zM5 10.500h14M9 3.500V7M15 3.500V7', q: 'M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1.200-1.500 2.300M12 18.500h.01', crown: 'M4 8l4 4 4-7 4 7 4-4-1.500 10h-13z', people: 'M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M3 19c0-3.500 2.500-5.500 5.500-5.500S14 15.500 14 19M15.500 11a2.500 2.500 0 1 0 0-5M17 13.500c2.500.3 4 2.300 4 5.500' };
  const CATS = ['Parties', 'Coups', 'Exploration', 'Défi du jour', 'Énigmes', 'Événements'];
  const ACH = [
    { id: 'p1', c: 0, i: 'star', t: 1, n: 'Premier pas', d: 'Terminer une partie', f: D => [D.L.length, 1] },
    { id: 'v1', c: 0, i: 'cup', t: 1, n: 'Première victoire', d: 'Gagner une partie', f: D => [D.W.length, 1], r: ['rack', 'liege'] },
    { id: 'v10', c: 0, i: 'cup', t: 2, n: 'Habitué', d: 'Gagner 10 parties', f: D => [D.W.length, 10], r: ['rack', 'skai'] },
    { id: 'v50', c: 0, i: 'crown', t: 3, n: 'Maître de la table', d: 'Gagner 50 parties', f: D => [D.W.length, 50] },
    { id: 's3', c: 0, i: 'fire', t: 1, n: 'Sur la lancée', d: 'Gagner 3 parties de suite', f: D => [D.run, 3] },
    { id: 's7', c: 0, i: 'fire', t: 3, n: 'Intouchable', d: 'Gagner 7 parties de suite', f: D => [D.run, 7] },
    { id: 'bf', c: 0, i: 'bolt', t: 2, n: 'Tombeur de bot', d: 'Battre un bot Fort', f: D => [D.W.filter(g => g.lv === 'expert').length, 1], r: ['rack', 'chrome'] },
    { id: 'bfo', c: 0, i: 'crown', t: 3, n: 'La boîte de 1975', d: 'Battre un bot Fort sur le plateau Original', f: D => [D.W.filter(g => g.lv === 'expert' && g.b === 'original').length, 1], r: ['rack', 'velours'] },
    { id: 'hc', c: 0, i: 'bolt', t: 2, n: 'Sans filet', d: 'Gagner une partie en Hardcore', f: D => [D.W.filter(g => g.hc).length, 1] },
    { id: 'on', c: 0, i: 'people', t: 1, n: 'Entre amis', d: 'Gagner une partie en ligne', f: D => [D.W.filter(g => g.k === 'online').length, 1] },
    { id: 'q4', c: 0, i: 'people', t: 2, n: 'Seul contre tous', d: 'Gagner une partie à 4 joueurs', f: D => [D.W.filter(g => g.np >= 4).length, 1] },
    { id: 'sb', c: 1, i: 'star', t: 2, n: 'Table rase', d: 'Poser ses 6 jetons d’un coup', f: D => [D.sb, 1] },
    { id: 'c100', c: 1, i: 'bolt', t: 1, n: 'Centurion', d: 'Marquer 100 points en un coup', f: D => [D.bp, 100] },
    { id: 'c200', c: 1, i: 'bolt', t: 3, n: 'Coup de tonnerre', d: 'Marquer 200 points en un coup', f: D => [D.bp, 200] },
    { id: 'x3', c: 1, i: 'cross', t: 2, n: 'Carrefour', d: 'Former 3 lignes en un seul coup', f: D => [D.mv.runs, 3] },
    { id: 'm4', c: 1, i: 'cross', t: 2, n: 'Effet multiplicateur', d: 'Multiplier une ligne par 4 ou plus', f: D => [D.mult, 4] },
    { id: 't3', c: 1, i: 'target', t: 1, n: 'Trois sur trois', d: 'Toucher les trois dizaines dans la même partie', f: D => [Math.max(0, ...D.L.map(g => g.hit || 0)), 3] },
    { id: 's500', c: 1, i: 'crown', t: 2, n: 'Demi-millier', d: 'Marquer 500 points dans une partie', f: D => [Math.max(0, ...D.L.map(g => g.s)), 500] },
    { id: 'b9', c: 2, i: 'map', t: 2, n: 'Explorateur', d: 'Terminer une partie sur chacun des 9 plateaux', f: D => [new Set(D.L.map(g => g.b).filter(b => CC.BOARDS[b] && !CC.BOARDS[b].hidden)).size, 9], r: ['tiles', 'ebene'] },
    { id: 'm3', c: 2, i: 'map', t: 2, n: 'Tout-terrain', d: 'Gagner dans chacun des 3 modes de jeu', f: D => [new Set(D.W.map(g => g.md).filter(Boolean)).size, 3] },
    { id: 'd1', c: 3, i: 'cal', t: 1, n: 'Rendez-vous', d: 'Terminer un défi du jour', f: D => [D.H.length, 1] },
    { id: 'd7', c: 3, i: 'fire', t: 2, n: 'Une semaine pleine', d: 'Faire le défi 7 jours de suite', f: () => [dailyStreak(), 7] },
    { id: 'db', c: 3, i: 'cup', t: 3, n: 'Plus fort que Fort', d: 'Égaler ou battre le bot Fort au défi du jour', f: D => [D.H.filter(x => x[1].r && x[1].s >= x[1].r).length, 1] },
    { id: 'e10', c: 4, i: 'q', t: 1, n: 'Curieux', d: 'Résoudre 10 énigmes', f: D => [D.P.filter(x => x.s).length, 10], r: ['rack', 'formica'] },
    { id: 'e30', c: 4, i: 'q', t: 3, n: 'Œil de lynx', d: 'Obtenir 3 étoiles à 30 énigmes', f: D => [D.P.filter(x => x.s === 3).length, 30], r: ['rack', 'neon'] },
    { id: 'e60', c: 4, i: 'crown', t: 3, n: 'Plus rien à résoudre', d: 'Résoudre les ' + PZ.length + ' énigmes', f: D => [D.P.filter(x => x.s).length, PZ.length] },
    { id: 'b6', c: 0, i: 'people', t: 3, n: 'Tour de table', d: 'Battre les six bots', f: D => [new Set(D.W.flatMap(g => g.wh || [])).size, 6] },
    { id: 'cup', c: 0, i: 'crown', t: 3, n: 'Champion', d: 'Gagner le tournoi des bots', f: () => [getCup().won, 1], r: ['tiles', 'laurier'] },
    { id: 'cup0', c: 0, i: 'crown', t: 3, n: 'Invaincu', d: 'Gagner le tournoi sans une seule défaite', f: () => [getCup().clean, 1] },
    { id: 'noel', c: 5, i: 'star', t: 3, season: 'noel', n: 'Sous le sapin', d: 'Gagner une partie sur le plateau Sapin, du 1er décembre au 6 janvier', f: D => [D.W.filter(g => g.b === 'sapin' && CC.season(new Date(g.d)) === 'noel').length, 1], r: ['tiles', 'or'] },
    { id: 'hallo', c: 5, i: 'fire', t: 3, season: 'halloween', n: 'Même pas peur', d: 'Gagner une partie sur le plateau Citrouille, du 17 octobre au 2 novembre', f: D => [D.W.filter(g => g.b === 'citrouille' && CC.season(new Date(g.d)) === 'halloween').length, 1], r: ['tiles', 'potiron'] }
  ];
  // un succès de saison ne s'affiche que pendant son événement, ou une fois gagné
  const achSeen = (a) => !a.season || a.season === CC.season() || !!gotAch()[a.id];
  // défis du mois : trois tirés de cette liste, les mêmes pour tout le monde
  const MONTHLY = [
    { id: 'w', i: 'cup', n: 'Gagner 8 parties', f: D => [D.W.length, 8] },
    { id: 'g', i: 'star', n: 'Terminer 15 parties', f: D => [D.L.length, 15] },
    { id: 'd', i: 'cal', n: 'Faire 7 défis du jour', f: D => [D.H.length, 7] },
    { id: 'f', i: 'bolt', n: 'Battre 3 fois un bot Fort', f: D => [D.W.filter(g => g.lv === 'expert').length, 3] },
    { id: 'e', i: 'q', n: 'Résoudre 10 nouvelles énigmes', f: D => [D.P.filter(x => x.s).length, 10], ok: (k) => PZ.length - Object.values(pzSave()).filter(x => x.s && !(x.d || '').startsWith(k)).length >= 10 },
    { id: 's', i: 'star', n: 'Réussir 2 super-bonus', f: D => [D.L.reduce((a, g) => a + g.sb, 0), 2] },
    { id: 'c', i: 'bolt', n: 'Marquer 100 points d’un coup dans 3 parties', f: D => [D.L.filter(g => g.bp >= 100).length, 3] },
    { id: 'b', i: 'map', n: 'Jouer sur 5 plateaux différents', f: D => [new Set(D.L.map(g => g.b)).size, 5] },
    { id: 't', i: 'target', n: 'Toucher les trois dizaines dans 5 parties', f: D => [D.L.filter(g => g.hit >= 3).length, 5] }
  ];
  const monthKey = () => dayKey().slice(0, 7);
  function monthly() { const k = monthKey(); return CC.shuffle(MONTHLY.slice(), CC.seeded('mois:' + k)).filter(m => !m.ok || m.ok(k)).slice(0, 3); }
  const NOMOVE = { runs: 0, mult: 0, pts: 0, k: 0 };
  function achData(mv, month) {
    let L = store.get('cc_stats', []), H = Object.entries(dailyHist()), P = Object.values(pzSave());
    if (month) { L = L.filter(g => dayKey(new Date(g.d)).startsWith(month)); H = H.filter(x => x[0].startsWith(month)); P = P.filter(x => (x.d || '').startsWith(month)); }
    mv = mv || NOMOVE;
    let run = 0, best = 0; L.forEach(g => { run = g.w ? run + 1 : 0; best = Math.max(best, run); });
    return { L, W: L.filter(g => g.w), H, P, mv, run: best, sb: L.reduce((a, g) => a + g.sb, 0) + (mv.k >= 6 ? 1 : 0), bp: Math.max(mv.pts, 0, ...L.map(g => g.bp)),
      mult: Math.max(mv.mult, 0, ...L.map(g => Math.max(0, ...g.bs.map(x => +(String(x).split('×')[1] || '').replace('★', '') || 0)))) };
  }
  const gotAch = () => store.get('cc_ach', {});
  function checkAch(mv) {
    const got = gotAch(), D = achData(mv && mv.pts !== undefined ? mv : null), news = [];
    for (const a of ACH) if (!got[a.id]) { const [c, g] = a.f(D); if (c >= g) { got[a.id] = Date.now(); news.push(a); } }
    const k = monthKey(), M = achData(null, k);
    for (const m of monthly()) { const id = 'm:' + k + ':' + m.id; if (!got[id]) { const [c, g] = m.f(M); if (c >= g) { got[id] = Date.now(); news.push({ n: m.n, i: m.i, t: 3, month: true }); } } }
    if (news.length) { store.set('cc_ach', got); news.forEach(a => achQ.push(a)); nextAch(); }
  }
  // après un coup du joueur (bots, en ligne, défi) : les succès tombent tout de suite
  function moveAch(st) {
    const lm = st.lastMove;
    if (!lm || lm.kind !== 'play' || lm.p !== viewerIdx() || !['solo', 'online', 'daily'].includes(G.kind)) return;
    const e = st.log.filter(x => x.t === 'play' && x.p === lm.p).pop(); if (!e || !e.sums) return;
    checkAch({ pts: e.pts || 0, k: e.k || 0, runs: e.sums.length, mult: Math.max(0, ...e.sums.map(x => +(String(x).split('×')[1] || '').replace('★', '') || 0)) });
  }
  function medalEl(a, on) { const m = h('span', { class: 'med t' + a.t + (on ? '' : ' off'), 'aria-hidden': 'true' }); m.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><path d="' + MED[a.i] + '"/></svg>'; return m; }
  const rewardName = (r) => r[0] === 'rack' ? 'chevalet ' + RACKS[r[1]] : 'pions ' + TILES[r[1]];
  function rewardLock(kind, key) { const a = ACH.find(x => x.r && x.r[0] === kind && x.r[1] === key); return a && !gotAch()[a.id] ? a : null; }
  const achQ = []; let achOn = false;
  function nextAch() {
    if (achOn || !achQ.length) return;
    achOn = true;
    const a = achQ.shift();
    const el = h('div', { class: 'ach-pop', popover: 'manual', role: 'status' }, medalEl(a, true), h('div', null, h('small', null, a.month ? 'Défi du mois réussi' : 'Succès débloqué'), h('b', null, a.n), a.r ? h('span', null, 'Gagné : ' + rewardName(a.r)) : null));
    document.body.append(el);
    try { el.showPopover(); } catch (e) {}
    beep([659, 880, 1175], 0.1);
    let done = false;
    const end = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => { el.remove(); achOn = false; nextAch(); }, 260); };
    el.onclick = end; setTimeout(end, a.r ? 4200 : 3200);
  }
  function statTabs(on) { return h('div', { class: 'chips st-tabs', role: 'tablist' }, ...['Statistiques', 'Succès', 'Amis'].map((t, k) => h('button', { class: 'chip' + (k === on ? ' on' : ''), role: 'tab', 'aria-selected': k === on ? 'true' : 'false', onclick: () => [showStats, showAch, showFriends][k]() }, t))); }
  // ---------- Face-à-face : le bilan contre chaque personne rencontrée en ligne ----------
  function duels(id) { return store.get('cc_stats', []).filter(g => g.vs).map(g => { const v = g.vs.find(x => x[0] === id); return v && { d: g.d, b: g.b, me: g.s, him: v[1], w: v[2], bp: g.bp }; }).filter(Boolean); }
  const friendAv = (f) => avatar({ color: CC.PLAYER_COLORS.includes(f.c) ? f.c : '#777', symbol: CC.SYMBOLS.includes(f.s) ? f.s : CC.SYMBOLS[0] });
  const tally = (L) => [L.filter(g => g.w > 0).length, L.filter(g => g.w < 0).length];
  function showFriends() {
    const F = store.get('cc_friends', {}), L = Object.entries(F).filter(([, f]) => !f.x).map(([id, f]) => ({ id, f, g: duels(id) })).sort((a, b) => b.g.length - a.g.length || b.f.t - a.f.t), out = Object.values(F).filter(f => f.x).length;
    const box = h('div', { class: 'stats' }, statTabs(2));
    if (!L.length) box.append(h('p', { class: 'muted fr-none' }, 'Jouez une partie en ligne : les personnes que vous rencontrez apparaîtront ici, avec votre bilan contre chacune.'), h('button', { class: 'btn primary fr-go', onclick: () => { closeModal(); openSetup('online'); } }, 'Inviter quelqu’un'));
    else box.append(h('div', { class: 'fr-list' }, ...L.map(({ id, f, g }) => { const [a, b] = tally(g); return h('button', { class: 'botcard', onclick: () => showFriend(id) }, friendAv(f), h('span', null, h('b', null, f.n), h('small', null, g.length ? (a > b ? 'Vous menez' : a < b ? f.n + ' mène' : 'À égalité') + ' · ' + g.length + ' partie' + (g.length > 1 ? 's' : '') : 'Aucune partie terminée depuis l’arrivée du bilan')), g.length ? h('b', { class: 'fr-sc' }, a + ' – ' + b) : null); })));
    if (out) box.append(h('button', { class: 'link st-del', onclick: () => { for (const k in F) if (F[k].x) { delete F[k].x; F[k].t = Date.now(); } store.set('cc_friends', F); showFriends(); } }, 'Réafficher ' + (out > 1 ? 'les ' + out + ' personnes retirées' : 'la personne retirée')));
    modal('Amis', box);
  }
  function showFriend(id) {
    const F = store.get('cc_friends', {}), f = F[id]; if (!f) return; const g = duels(id), [a, b] = tally(g), n = g.length, avg = (x) => { const v = g.map(x).filter(y => y !== null && y > -9000); return v.length ? Math.round(v.reduce((p, q) => p + q, 0) / v.length) + ' pts' : '–'; };
    let run = 0; for (let i = n - 1; i >= 0 && g[i].w && g[i].w === g[n - 1].w; i--) run += g[i].w; const best = Math.max(0, ...g.map(x => x.bp || 0));
    const row = (t, v) => h('div', null, h('dt', null, t), h('dd', null, v));
    const box = h('div', { class: 'fr' }, h('div', { class: 'fr-top' }, h('div', null, avatar({ color: prefs.color || CC.PLAYER_COLORS[0], symbol: prefs.symbol || CC.SYMBOLS[0] }), h('small', null, prefs.name || 'Vous')), h('b', null, a + ' – ' + b), h('div', null, friendAv(f), h('small', null, f.n))),
      n ? h('dl', { class: 'gs' }, row('Parties jouées', String(n)), n - a - b ? row('Égalités', String(n - a - b)) : null, row('Série en cours', !run ? '–' : Math.abs(run) + ' victoire' + (Math.abs(run) > 1 ? 's' : '') + ' pour ' + (run > 0 ? 'vous' : f.n)), row('Votre score moyen', avg(x => x.me)), row('Son score moyen', avg(x => x.him)), row('Votre meilleur coup', '+' + best)) : h('p', { class: 'muted center' }, 'Le bilan commence avec votre prochaine partie terminée.'),
      n ? h('span', { class: 'lbl' }, 'Dernières parties') : null,
      n ? h('ul', { class: 'fr-last' }, ...g.slice(-6).reverse().map(x => h('li', { class: x.w > 0 ? 'w' : '' }, h('span', null, new Date(x.d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }), h('small', null, (CC.BOARDS[x.b] || {}).name || '')), h('b', null, (x.me === null || x.me < -9000 ? 'abandon' : x.me) + ' – ' + (x.him === null ? 'abandon' : x.him)), h('em', null, x.w > 0 ? 'Gagnée' : x.w < 0 ? 'Perdue' : 'Égalité')))) : null,
      h('button', { class: 'link st-del', onclick: () => { F[id] = Object.assign({}, f, { x: 1, t: Date.now() }); store.set('cc_friends', F); toast(f.n + ' n’est plus dans vos amis'); showFriends(); } }, 'Retirer de mes amis'));
    modal('Vous et ' + f.n, box, [{ label: 'Retour', keep: true, fn: showFriends }, { label: 'Créer une partie', cls: 'primary', fn: () => openSetup('online') }]);
  }
  function showAch() {
    const got = gotAch(), D = achData(), k = monthKey(), M = achData(null, k), V = ACH.filter(achSeen), n = V.filter(a => got[a.id]).length;
    const bar = (c, g) => h('span', { class: 'ach-bar' }, h('i', { style: 'width:' + Math.min(100, c / g * 100) + '%' }));
    const months = Object.keys(got).filter(x => x.startsWith('m:')).length;
    const box = h('div', { class: 'stats' }, statTabs(1),
      h('div', { class: 'pz-ch' }, h('b', null, 'Défis du mois'), h('span', null, new Date().toLocaleDateString('fr-FR', { month: 'long' }))));
    monthly().forEach(m => { const id = 'm:' + k + ':' + m.id, [c0, g] = m.f(M), c = got[id] ? g : Math.min(c0, g); box.append(h('div', { class: 'ach' + (got[id] ? ' got' : '') }, medalEl({ i: m.i, t: 3 }, !!got[id]), h('div', null, h('b', null, m.n), bar(c, g)), h('em', null, got[id] ? '✓' : c + ' / ' + g))); });
    if (months) box.append(h('p', { class: 'muted st-leg' }, months + ' défi' + (months > 1 ? 's' : '') + ' du mois réussi' + (months > 1 ? 's' : '') + ' au total'));
    box.append(h('div', { class: 'pz-ch' }, h('b', null, 'Succès'), h('span', null, n + ' sur ' + V.length)));
    CATS.forEach((cat, c) => {
      if (!V.some(a => a.c === c)) return;
      box.append(h('span', { class: 'lbl' }, cat));
      V.filter(a => a.c === c).forEach(a => {
        const on = !!got[a.id], [cur, goal] = a.f(D), v = Math.min(cur, goal);
        box.append(h('div', { class: 'ach' + (on ? ' got' : '') }, medalEl(a, on), h('div', null, h('b', null, a.n), h('small', null, a.d), a.r ? h('small', { class: 'rw' }, (on ? 'Gagné : ' : 'À gagner : ') + rewardName(a.r)) : null, !on && goal > 1 ? bar(v, goal) : null), h('em', null, on ? '✓' : goal > 1 ? v + ' / ' + goal : '')));
      });
    });
    modal('Succès', box);
  }

  // ---------- Statistiques (gardées sur ce téléphone) ----------
  // une ligne par partie terminée contre des bots ou en ligne
  function recordGame() {
    const st = G.st, vi = viewerIdx();
    if (vi === null || vi < 0 || (G.kind !== 'solo' && G.kind !== 'online')) return;
    if (G.kind === 'online') meet(st.players);
    const me = st.players[vi], plays = st.log.filter(e => e.p === vi && e.t === 'play');
    const sig = (G.code || 'solo') + ':' + st.targets.join('-') + ':' + st.turnNo + ':' + st.players.map(p => p.score).join('-');
    const L = store.get('cc_stats', []);
    if (L.some(g => g.id === sig)) return;
    const best = plays.reduce((m, e) => (e.pts || 0) > (m.pts || 0) ? e : m, {});
    const bots = st.players.filter(p => p.bot).map(p => p.bot);
    const lv = bots.includes('expert') ? 'expert' : bots.includes('moyen') ? 'moyen' : bots.length ? 'facile' : null;
    L.push({ id: sig, d: Date.now(), k: G.kind, lv, b: st.settings.board, w: !me.resigned && st.winners.includes(vi) ? 1 : 0,
      s: me.resigned ? plays.reduce((a, e) => a + (e.pts || 0), 0) : me.score, n: plays.length, md: st.settings.mode, hc: st.settings.hardcore ? 1 : 0, np: st.players.length,
      hit: st.bands.filter(b => plays.some(e => (e.sums || []).some(x => parseInt(x, 10) >= b[0] && parseInt(x, 10) <= b[1]))).length, wh: st.players.filter(p => p.bot && p.who).map(p => p.who), vs: G.kind === 'online' && !st.settings.team ? st.players.filter(p => p.id !== me.id && !p.bot).map(p => [p.id, p.resigned ? null : p.score, me.resigned ? -1 : p.resigned ? 1 : Math.sign(me.score - p.score)]) : undefined, bp: best.pts || 0, bs: best.sums || [], sb: plays.filter(e => e.k === 6).length });
    store.set('cc_stats', L.slice(-1000));
    checkAch();
  }
  function showStats(filter) {
    filter = filter || 'tout';
    const all = store.get('cc_stats', []), L = all.filter(g => filter === 'tout' || g.k === filter);
    const chips = h('div', { class: 'chips row3 st-f' }, ...[['tout', 'Tout'], ['solo', 'Bots'], ['online', 'En ligne']].map(([k, t]) => h('button', { class: 'chip' + (k === filter ? ' on' : ''), 'aria-pressed': k === filter ? 'true' : 'false', onclick: () => showStats(k) }, t)));
    const box = h('div', { class: 'stats' }, statTabs(0), chips);
    if (!L.length) box.append(h('p', { class: 'st-empty' }, all.length ? 'Pas encore de partie terminée ici.' : 'Vos parties contre les bots et en ligne seront comptées à partir de maintenant.'));
    else {
      const wins = L.filter(g => g.w).length, sum = L.reduce((a, g) => a + g.s, 0), top = L.reduce((m, g) => g.s > m.s ? g : m), bp = L.reduce((m, g) => g.bp > m.bp ? g : m);
      let cur = 0, mx = 0, run = 0; L.forEach(g => { run = g.w ? run + 1 : 0; mx = Math.max(mx, run); }); cur = run;
      const tile = (v, t, sub) => h('div', { class: 'st-t' }, h('b', null, String(v)), h('span', null, t), sub ? h('small', null, sub) : null);
      box.append(h('div', { class: 'st-g' },
        tile(L.length, L.length > 1 ? 'parties' : 'partie', wins + ' gagnée' + (wins > 1 ? 's' : '')),
        tile(Math.round(wins / L.length * 100) + ' %', 'de victoires'),
        tile(cur, cur > 1 ? 'victoires de suite' : 'victoire de suite', 'record : ' + mx),
        tile(top.s, 'meilleur score', CC.BOARDS[top.b] ? CC.BOARDS[top.b].name : ''),
        tile(Math.round(sum / L.length), 'score moyen'),
        tile('+' + bp.bp, 'meilleur coup', bp.bs.join(' + '))));
      const last = L.slice(-10), hi = Math.max(1, ...last.map(g => g.s));
      box.append(h('span', { class: 'lbl' }, last.length > 1 ? 'Vos ' + last.length + ' dernières parties' : 'Votre dernière partie'),
        h('div', { class: 'st-bars' }, ...last.map(g => h('div', { class: g.w ? 'w' : '', 'aria-label': g.s + ' pts, ' + (g.w ? 'gagnée' : 'perdue') }, h('b', null, String(g.s)), h('i', { style: 'height:' + Math.max(4, Math.round(Math.max(0, g.s) / hi * 84)) + 'px' }), h('small', null, g.w ? '✓' : '·')))),
        h('p', { class: 'muted st-leg' }, '✓ et couleur pleine : partie gagnée'));
      const lv = [['facile', 'Bot Facile'], ['moyen', 'Bot Moyen'], ['expert', 'Bot Fort'], [null, 'En ligne']].map(([k, t]) => [t, L.filter(g => k ? g.k === 'solo' && g.lv === k : g.k === 'online')]).filter(r => r[1].length);
      const sb = L.reduce((a, g) => a + g.sb, 0);
      const vs = Object.keys(CC.BOTS).map(id => [CC.BOTS[id], L.filter(g => (g.wh || []).includes(id))]).filter(x => x[1].length);
      if (vs.length) box.append(h('span', { class: 'lbl' }, 'Contre chaque bot'), h('div', { class: 'vs' }, ...vs.map(([B, a]) => h('div', null, avatar(B), h('b', null, B.name), h('small', null, a.filter(g => g.w).length + ' / ' + a.length)))));
      box.append(h('dl', { class: 'gs' }, ...lv.map(([t, a]) => { const w = a.filter(g => g.w).length; return h('div', null, h('dt', null, t), h('dd', null, w + ' gagnée' + (w > 1 ? 's' : '') + ' sur ' + a.length)); }),
        h('div', null, h('dt', null, 'Super-bonus (6 jetons d’un coup)'), h('dd', null, String(sb)))));
    }
    const D = Object.values(dailyHist());
    if (D.length && filter === 'tout') {
      box.append(h('span', { class: 'lbl' }, 'Défi du jour'), h('dl', { class: 'gs' },
        h('div', null, h('dt', null, 'Défis joués'), h('dd', null, String(D.length))), h('div', null, h('dt', null, 'Jours de suite'), h('dd', null, String(dailyStreak()))),
        h('div', null, h('dt', null, 'Meilleur score'), h('dd', null, Math.max(...D.map(x => x.s)) + ' pts')), h('div', null, h('dt', null, 'Bot Fort égalé ou battu'), h('dd', null, D.filter(x => x.r && x.s >= x.r).length + ' fois'))));
    }
    if (all.length) box.append(h('button', { class: 'link st-del', onclick: () => modal('Tout effacer ?', h('p', null, 'Vos statistiques de parties seront effacées' + (BK.code ? ', y compris de votre sauvegarde' : ' de ce téléphone') + '. Les résultats du défi du jour sont gardés.'), [{ label: 'Annuler', keep: true, fn: () => showStats(filter) }, { label: 'Effacer', cls: 'primary', keep: true, fn: () => { store.del('cc_stats'); store.set('cc_clr', Date.now()); BK.later(); showStats(); } }]) }, 'Effacer mes statistiques'));
    modal('Statistiques', box);
  }

  function rematch() {
    const st = G.st;
    const players = st.players.map(p => ({ id: p.id, name: p.name, bot: p.bot, who: p.who, color: p.color, symbol: p.symbol }));
    const ns = CC.newGame(st.settings, players);
    G.missed = null; store.del(missKey()); G.ghost = null; G.ghostTurn = null; G.ghostBack = false;
    if (G.kind === 'online') { ns.host = st.host; G.hintsUsed = {}; store.set('cc_hints_' + G.code, {}); G.ended = false; commit(ns); }
    else { G.lastHuman = undefined; startLocal(G.kind, ns); }
  }

  function showRules() {
    const R = h('div', { class: 'rules' });
    // chapitres repliables
    accordion(R);
    R.innerHTML = `
<p class="rules-intro">Posez des jetons numérotés sur le plateau pour que chaque ligne ou colonne formée tombe pile sur un <b>nombre cible</b>.</p>
<details open><summary><span class="no">1</span>But du jeu</summary>
<p>Marquer le plus de points. Chaque ligne ou colonne de jetons que vous formez doit avoir pour <b>somme</b> l’un des nombres cibles affichés sur les cartes.</p>
</details>
<details><summary><span class="no">2</span>Mise en place</summary>
<ul>
<li>On tire <b>3 cartes cibles, une par dizaine</b> (par exemple 23, 37 et 44).</li>
<li>Chaque joueur prend <b>6 jetons</b> dans la pioche et les garde cachés devant lui.</li>
<li>Le premier joueur est tiré au sort.</li>
</ul>
<table class="rt"><thead><tr><th>Niveau</th><th>Cibles</th><th>Jetons</th></tr></thead><tbody>
<tr><td>Facile</td><td>10–19 · 20–29 · 30–39</td><td>1 à 12</td></tr>
<tr><td>Normal</td><td>20–29 · 30–39 · 40–50</td><td>1 à 20</td></tr>
<tr><td>Expert</td><td>10–19 · 20–29 · 30–39</td><td>1 à 20, surtout des grands</td></tr>
</tbody></table>
<p class="note">Avec de petites cibles, les grands jetons sont difficiles à placer : c’est ce qui rend le niveau Expert redoutable.</p>
</details>
<details><summary><span class="no">3</span>Jouer un coup</summary>
<ul>
<li>Posez un ou plusieurs jetons <b>sur une même ligne ou une même colonne</b>, sans laisser de trou.</li>
<li>Le premier coup couvre la case centrale <span class="legend ls" style="background:var(--start)">★</span> et aligne au moins 2 jetons.</li>
<li>Ensuite, vos jetons doivent <b>toucher</b> des jetons déjà posés.</li>
<li>Tous les alignements de 2 jetons ou plus que vous créez ou prolongez, en ligne comme en colonne, doivent tomber sur une cible. Sinon le coup est refusé.</li>
<li>Vous reprenez ensuite dans la pioche de quoi revenir à 6 jetons.</li>
</ul>
</details>
<details><summary><span class="no">4</span>Compter les points</summary>
<ul>
<li>Chaque combinaison rapporte <b>la valeur de la cible + le nombre de jetons</b> qui la composent.</li>
<li><span class="legend l2" style="background:var(--r2);color:var(--ink)">×2</span> et <span class="legend l3" style="background:var(--r3)">×3</span> multiplient la combinaison qui passe par la case, si vous y posez un jeton.</li>
<li><span class="legend l10" style="background:var(--p10)">+10</span> ajoute 10 points.</li>
<li>Un coup qui forme plusieurs combinaisons les additionne toutes.</li>
<li><b>Super-bonus</b> : +10 si vous posez vos 6 jetons en un seul coup.</li>
</ul>
</details>
<details><summary><span class="no">5</span>Bloqué ?</summary>
<ul>
<li><b>Échanger</b> : remettez 1 à 3 jetons dans la pioche et piochez-en autant. Vous passez votre tour.</li>
<li><b>Passer</b> : vous ne jouez pas ce tour-ci.</li>
</ul>
</details>
<details><summary><span class="no">6</span>Fin de partie</summary>
<p>La partie s’arrête quand la pioche est vide et qu’un joueur a posé tous ses jetons, ou quand plus personne ne peut jouer. Chacun retire la valeur des jetons qu’il lui reste ; celui qui a tout posé récupère ces points.</p>
</details>
<details><summary><span class="no">7</span>Modes de jeu</summary>
<ul>
<li><b>Classique</b> : les 3 cibles restent les mêmes toute la partie.</li>
<li><b>Tournantes</b> : une cible atteinte est remplacée aussitôt par une carte de la même dizaine.</li>
<li><b>Course</b> : le premier à 300, 500 ou 800 points gagne.</li>
<li><b>En équipe</b> : à deux contre deux bots, sur le même téléphone ou en ligne. Les scores de chaque camp s’additionnent.</li>
<li><b>Tournoi</b> : les six bots à la suite, chacun sur son plateau. À la troisième défaite, on repart du début.</li>
</ul>
</details>
<details><summary><span class="no">8</span>Options</summary>
<ul>
<li><b>Cibles secrètes</b> : chacun reçoit une cible cachée en plus, valable pour lui seul (+15 points).</li>
<li><b>Chiffre secret tournant</b> : une fois réalisé, votre chiffre secret passe à la dizaine suivante. En mode Tournantes, il change de dizaine à chaque tour.</li>
<li><b>Chrono</b> par tour, <b>indices</b> (3 par joueur) et <b>échange libre</b>.</li>
<li><b>Pions neutres</b> : les jetons posés ne montrent plus qui les a joués.</li>
<li><b>Jokers ★</b> : deux jetons étoile dans la pioche. Un joker remplace n’importe quel chiffre de 1 à 20 : à la pose, vous choisissez sa valeur. Avec la <b>valeur automatique</b>, le jeu lui donne la valeur qui rapporte le plus de points (cible secrète comprise). Touchez un joker posé pour changer sa valeur. Resté en main en fin de partie, il vaut 0.</li>
<li><b>Hardcore</b> : aucune aide. Pas de somme, pas de score annoncé, pas d’indice, et un coup faux est simplement refusé.</li>
</ul>
</details>
<details><summary><span class="no">9</span>Sur le téléphone</summary>
<ul>
<li>Touchez un jeton puis une case, ou faites-le glisser sur le plateau.</li>
<li>Faites glisser un jeton le long de votre rangée pour le ranger : les autres s’écartent.</li>
<li>Touchez un jeton que vous venez de poser pour le sélectionner, puis une autre case pour le déplacer. Retouchez-le pour le reprendre en main.</li>
<li>Pincez le plateau à deux doigts, ou touchez-le deux fois, pour zoomer. Une loupe sous le plateau peut être affichée depuis le menu ☰.</li>
<li>En ligne, activez les notifications dans le menu ☰ : vous êtes prévenu quand un joueur a joué, même jeu fermé (sur iPhone, une fois le jeu installé sur l’écran d’accueil).</li>
<li>Le bouton souriant sous le plateau envoie une réaction aux autres joueurs, et la bulle à gauche de Jouer ouvre la discussion. Les messages sont effacés à la fin de la partie.</li>
<li>Le geste retour ferme les fenêtres et revient à l’écran précédent.</li>
<li>Touchez la pastille d’un joueur pour choisir sa couleur et son symbole.</li>
<li>Une visite guidée s’affiche à la première partie ; revoyez-la depuis le menu ☰.</li>
</ul>
</details>
<details><summary><span class="no">10</span>À plusieurs et en ligne</summary>
<ul>
<li><b>Contre des bots</b> : jusqu’à 3 bots, du niveau facile à fort.</li>
<li><b>Sur un seul téléphone</b> : jusqu’à 4 joueurs, bots compris. Les jetons sont cachés entre deux tours.</li>
<li><b>En ligne</b> : créez une partie, puis faites flasher le QR code ou envoyez le lien. Jusqu’à 4 joueurs, chacun sur son téléphone, sans compte.</li>
<li>Vous pouvez mener <b>plusieurs parties en ligne</b> à la fois : elles s’affichent sur l’accueil, celles où c’est votre tour en premier.</li>
</ul>
</details>
<details><summary><span class="no">11</span>Défi, énigmes et succès</summary>
<ul>
<li><b>Défi du jour</b> : le plus de points en 5 coups. Tout le monde a le même tirage, et un seul essai par jour.</li>
<li><b>Défi de la semaine</b> : 10 coups, une règle spéciale qui change chaque lundi, et un seul essai, à jouer en plusieurs fois si vous voulez.</li>
<li><b>Énigmes</b> : un plateau déjà rempli, 6 jetons, un seul coup. Il faut trouver celui qui rapporte le plus. Vous pouvez recommencer autant que vous voulez.</li>
<li><b>Étoiles</b> : 3 pour le meilleur coup, 2 à partir des trois quarts de l’objectif, 1 à partir de la moitié. Si vous regardez la solution, l’énigme rapporte 1 étoile au plus.</li>
<li><b>Succès</b> : gagnés pour toujours, ils débloquent des chevalets et des pions. Trois <b>défis du mois</b> changent le 1er de chaque mois.</li>
</ul>
</details>
<details><summary><span class="no">12</span>Les bots et la télé</summary>
<ul>
<li><b>Six bots</b>, chacun son caractère : Armand et Arielle sont faciles, Patrice et Gisèle moyens, Bertrand et Colette redoutables. Ils commentent la partie ; le menu permet de les faire taire.</li>
<li><b>Écran de télé</b> : en ligne, une télé ou un ordinateur peut montrer le plateau et les scores en grand pendant que chacun joue depuis son téléphone. Menu de la partie, « Afficher sur une télé ».</li>
<li><b>Événements</b> : à Noël et à Halloween, un plateau spécial apparaît, avec des jetons à gagner.</li>
</ul>
</details>
<details><summary><span class="no">i</span>À propos</summary>
<p><b>Somme Toute</b> s’inspire des <b>Chiffres Croisés</b> d’Armand Jammot, créateur de « Des chiffres et des lettres », Jeux Robert Laffont, 1975. La boîte d’origine contenait un plateau de 17×17 cases, 90 jetons de 1 à 20 et 36 cartes de 15 à 50.</p>
<p>Adaptation libre et non officielle.</p>
<p class="version">Version ${VERSION}</p>
</details>`;
    modal('Règles du jeu', R);
  }
  // un doigt posé et ses ondes : le thème réagit au toucher
  function liveIco() { const e = h('span', { class: 'th-live', role: 'img', 'aria-label': 'thème animé' }); e.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9.500 13V7.200a1.900 1.900 0 0 1 3.800 0V12l4.300 1a2.300 2.300 0 0 1 1.700 2.600l-.9 5.400H10l-4-5.200a1.700 1.700 0 0 1 2.500-2.200z"/><path d="M6 9.300a5.800 5.800 0 1 1 10.800-.2"/></svg>'; return e; }
  function themeCard(k, on, fn) {
    const root = document.documentElement, prev = root.dataset.theme;
    setTheme(resolveTheme(k));
    const v = (n) => getComputedStyle(root).getPropertyValue(n).trim();
    const COL = { papier: '#f7f0e1', dieter: '#1a1a19', encre: '#1b4636', aube: 'radial-gradient(120% 130% at 8% 20%,#a0c9cb,transparent 58%),radial-gradient(90% 120% at 70% 118%,#ffb39b,transparent 62%),#f5f4ed', chantier: '#f2c04a', plan: '#1d4069', vice: 'linear-gradient(180deg,#19102f,#5b2656 45%,#c8455f 78%,#f47e64)', synth: '#06070a' }, bg = COL[k === 'auto' ? 'papier' : k];
    const sw = h('div', { class: 'sw', style: 'background:' + bg }, k === 'auto' ? h('span', { class: 'half', style: 'background:' + COL.encre }) : null,
      h('i', { style: 'background:' + v('--ivory') + ';color:' + v('--ivory-ink') }, k === 'auto' ? '☀' : '7'),
      h('i', { style: 'background:' + v('--frame') + ';color:' + v('--frame-ink') }, '×2'),
      h('i', { style: 'background:' + v('--rack-a') }),
      h('i', { style: 'background:' + v('--accent') + ';color:' + v('--accent-ink') }, k === 'auto' ? '☾' : '★'));
    setTheme(prev);
    return h('button', { class: 'thcard' + (on ? ' on' : ''), onclick: fn }, sw, h('b', null, THEMES[k][0], LIVE_THEMES.includes(k) ? liveIco() : null, h('small', null, THEMES[k][1])));
  }
  function showThemes() {
    const g = h('div', { class: 'themes' });
    for (const k in THEMES) {
      g.append(themeCard(k, prefs.theme === k, (e) => {
        if (prefs.theme === k) return;
        // la fenêtre reste ouverte : seules les couleurs changent
        prefs.theme = k; savePrefs(); applyTheme(k);
        g.querySelectorAll('.thcard').forEach(c => c.classList.toggle('on', c === e.currentTarget));
        rk.firstElementChild.dataset.rackPrev = rackMat('theme'); showDemo(prefs.rack || 'theme');
        if ($('#setup').classList.contains('active')) renderSetup();
        if (G.st && $('#game').classList.contains('active')) render();
      }));
    }
    // style du chevalet, indépendant des couleurs
    const rk = h('div', { class: 'rack-styles' });
    // le chevalet choisi en grand, y compris ceux qui restent à gagner
    const lockIco = () => { const e = h('span', { class: 'rk-lock' }); e.innerHTML = LOCK; return e; };
    const LOCK = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
    const dRack = h('div', { class: 'rack' }, ...[8, 18].map(n => h('span', { class: 'tile' }, String(n)))), dCap = h('p');
    const demo = h('div', { class: 'rk-demo' }, dRack, dCap);
    const showDemo = (k, lock) => { demo.dataset.rackPrev = rackMat(k);
      dCap.replaceChildren(h('b', null, RACKS[k]), lock ? ' · à gagner avec le succès «\u00a0' + lock.n + '\u00a0» : ' + lock.d : ''); return true; };
    showDemo(prefs.rack || 'theme');
    // certains styles se gagnent avec les succès
    const styleCard = (box, kind, k, name, on, attrs, sw, pick) => {
      const lock = rewardLock(kind, k);
      if (lock && !achSeen(lock)) return;
      box.append(h('button', Object.assign({ class: 'rkcard' + (on ? ' on' : '') + (lock ? ' locked' : ''), onclick: (e) => {
        const rackDemo = kind === 'rack' && showDemo(k, lock);
        box.querySelectorAll('.rkcard').forEach(b => b.classList.toggle('seen', !!lock && b === e.currentTarget));
        if (lock) { if (!rackDemo) toast('À gagner avec le succès « ' + lock.n + ' » : ' + lock.d, 4200); return; }
        pick(); savePrefs(); applyRack(); box.querySelectorAll('.rkcard').forEach(b => b.classList.toggle('on', b === e.currentTarget));
      } }, attrs), sw, h('b', null, name), lock ? h('small', null, 'À gagner') : null, lock ? lockIco() : null));
    };
    const three = () => h('span', { class: 'rk-sw' }, h('i'), h('i'), h('i'));
    for (const k in RACKS) styleCard(rk, 'rack', k, RACKS[k], (prefs.rack || 'theme') === k, { 'data-rack-prev': rackMat(k) }, three(), () => { prefs.rack = k; });
    const tk = h('div', { class: 'rack-styles' });
    for (const k in TILES) styleCard(tk, 'tiles', k, TILES[k], (prefs.tiles || 'ivoire') === k, {}, h('span', { class: 'tl-sw', 'data-tiles': k }, h('span', { class: 'tile', 'data-v': 1 }, '7'), h('span', { class: 'tile', 'data-v': 2 }, '12')), () => { prefs.tiles = k; });
    const BIG = [[0, 'Normale'], [1, 'Confort']], bg = h('div', { class: 'chips three two seg' }); segments(bg, BIG, prefs.big ? 1 : 0, (v) => { segments(bg, BIG, v); prefs.big = v; savePrefs(); applyBig(); });
    // sons : un toucher choisit et fait écouter
    const sl = h('div', { class: 'sound-list' });
    for (const k in SOUNDS) sl.append(h('button', { class: 'sdcard' + ((prefs.sounds || 'plastique') === k ? ' on' : ''), onclick: (e) => {
      prefs.sounds = k; savePrefs(); sl.querySelectorAll('.sdcard').forEach(b => b.classList.toggle('on', b === e.currentTarget)); previewSound();
    } }, h('span', { class: 'sd-play', 'aria-hidden': 'true' }, '▶'), h('b', null, SOUNDS[k].name)));
    const note = prefs.sound ? null : h('p', { class: 'muted' }, 'Le son est coupé : l’écoute marche quand même, mais le jeu restera muet.');
    modal('Thème', h('div', null, h('span', { class: 'lbl' }, 'Couleurs'), g, h('p', { class: 'th-key' }, liveIco(), 'Thèmes animés : les boutons se remplissent sous le doigt. Dans Dieter, ils se tordent aussi : tirez, défilez vite, secouez le téléphone.'), h('span', { class: 'lbl' }, 'Chevalet'), demo, rk, h('span', { class: 'lbl' }, 'Pions'), tk, h('span', { class: 'lbl' }, 'Lecture'), bg, h('p', { class: 'th-key' }, 'Confort : des chiffres plus grands et des textes plus contrastés.'), h('span', { class: 'lbl' }, 'Sons'), note, sl));
  }
  function previewSound() {
    clack(1, 1, true);
    setTimeout(() => clack(.9, 1.06, true), 170);
    setTimeout(() => clack(.8, .94, true), 300);
    setTimeout(() => beep([523, 659, 784], 0.1, null, true), 560);
  }
  const RACKS = { theme: 'Selon le thème', chene: 'Chêne clair', noyer: 'Noyer', ardoise: 'Ardoise', feutre: 'Feutrine', plexi: 'Plexi', laiton: 'Laiton',
    liege: 'Liège', formica: 'Formica', skai: 'Skaï', chrome: 'Chrome', velours: 'Velours rouge', neon: 'Néon' };
  const TILES = { ivoire: 'Selon le thème', gomme: 'Gomme molle', lumiere: 'Lumineux', ebene: 'Bois noir', clavier: 'Clavier', or: 'Or', laurier: 'Laurier', potiron: 'Potiron' };
  { const old = { bakelite: 'ivoire', raku: 'ivoire', metal: 'ivoire', bois: 'ebene' }[prefs.tiles]; if (old) { prefs.tiles = old; savePrefs(); } }
  // sapin dessiné, dans le style des autres icônes
  function treeIco() { const e = h('span', { class: 'tree-ico' }); e.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 2 6.5 9H9l-4 5h3l-4 5.500h16L16 14h3l-4-5h2.500z" style="fill:var(--tree,#1d4636)"/><path d="M10.700 19.500h2.600V23h-2.600z" style="fill:var(--trunk,#8a5a2b)"/></svg>'; return e; }
  function applyRack() { document.documentElement.dataset.rack = rackMat(prefs.rack);
applyTiles(); }
  // les plateaux de saison ont leurs propres jetons
  var tileEv; // var : applyTheme passe ici avant la fin du chargement
  function applyTiles() { const t = tileEv === 'noel' ? 'or' : tileEv === 'halloween' ? 'potiron' : prefs.tiles && prefs.tiles !== 'ivoire' ? prefs.tiles : '', d = document.documentElement.dataset;
    // la gomme garde le dessin des pions du thème : seule la matière change
    if (t === 'gomme') { delete d.tiles; d.soft = '1'; return; } delete d.soft;
    if ((d.tiles || '') === t) return; if (t) d.tiles = t; else delete d.tiles; }
  // lecture « Confort » : chiffres plus grands, textes plus contrastés
  function applyBig() { const d = document.documentElement.dataset; if (prefs.big) d.big = '1'; else delete d.big; }
  applyRack(); applyBig();

  // ---------- Installation sur l'écran d'accueil ----------
  let deferredInstall = null;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; if (!standalone) $('#btnInstall').hidden = false; });
  window.addEventListener('appinstalled', () => { $('#btnInstall').hidden = true; toast('Application installée'); });
  if (!standalone && ('install' in navigator || isIOS)) $('#btnInstall').hidden = false;
  $('#btnInstall').onclick = async () => {
    try {
      if ('install' in navigator) { await navigator.install(); return; }
      if (deferredInstall) { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; $('#btnInstall').hidden = true; return; }
    } catch (e) { /* refus ou annulation */ return; }
    modal('Installer l’application', h('div', { class: 'rules' }, h('p', null, 'Sur iPhone ou iPad, dans Safari :'), h('ul', null, h('li', null, 'touchez le bouton Partager (le carré avec une flèche),'), h('li', null, 'choisissez « Sur l’écran d’accueil »,'), h('li', null, 'puis « Ajouter ».')), h('p', null, 'Le jeu s’ouvre ensuite en plein écran, comme une application.')));
  };

  // ---------- Démarrage ----------
  history.replaceState({ screen: 'home', depth: 0 }, '', location.pathname + location.search);
  if (prefs.version && prefs.lv === undefined) prefs.all = 1;   // joueurs d'avant l'accueil progressif : rien ne disparaît
  renderMe();
  $('#meChip').onclick = openProfile;
  $('#btnStats').onclick = () => showStats();
  $('#btnDaily').onclick = () => openDaily(dailyNext());
  $('#btnTv').onclick = () => openTv();
  $('#tvQuit').onclick = $('#tvBack').onclick = goHome;
  $('#tvTheme').onclick = tvThemes;
  addEventListener('resize', () => { if (G.tv && G.st && G.st.status !== 'lobby' && G.st.players) { sizeBoard(); renderBoard(); } });
  $('#btnLobbyTv').onclick = tvHelp;
  $('#btnPuzzles').onclick = showPuzzles;
  $('#btnPzBack').onclick = () => { G.toHome = false; goHome(); };
  setTimeout(() => checkAch(), 1500);
  // au lancement, puis au retour du réseau : on récupère ce que l'autre téléphone a pu ajouter
  setTimeout(() => { if (BK.code) BK.sync(true); }, 3200); addEventListener('online', () => { if (BK.code) BK.sync(true); sendDaily(); }); setTimeout(sendDaily, 2600);
  document.addEventListener('visibilitychange', () => { if (document.hidden && BK.code) BK.sync(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && curScreen === 'home') renderDaily(); });
  $('#myName').addEventListener('input', (e) => easterCheck(e.target.value));
  refreshHome();
  // nouvelle version : un petit mot pour savoir que la mise à jour est arrivée
  if (prefs.version !== VERSION) { if (prefs.version) setTimeout(() => toast('Mise à jour installée · version ' + VERSION, 3500), 600); prefs.version = VERSION; savePrefs(); }
  const qp = new URLSearchParams(location.search);
  const jc = qp.get('join');
  if (qp.has('tv')) setTimeout(() => openTv(qp.get('tv')), 60);
  if (qp.has('defi') && !jc) setTimeout(() => openDaily(qp.get('defi') === 'semaine'), 300);
  if (jc) {
    if (myGames().includes(jc.toUpperCase())) joinFlow(jc, true);
    else if (prefs.name) joinFlow(jc);
    else joinDialog(jc.toUpperCase());
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(() => { if (prefs.notif) ensurePush(true); }).catch(() => {});
    // notification touchée alors que le jeu est ouvert : on va directement à la partie
    navigator.serviceWorker.addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.type === 'open' && /^[A-Z0-9]{4,8}$/.test(d.code || '')) { if (!(G.kind === 'online' && G.code === d.code && curScreen !== 'home')) joinFlow(d.code, true); }
    });
  }
  setInterval(() => { if (curScreen === 'home' && !document.hidden) renderMyGames(); }, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && curScreen === 'home') renderMyGames(); });
})();
