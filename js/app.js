/* Chiffres Croisés — interface */
(function () {
  'use strict';
  const CC = window.CC, Net = window.Net;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  // ---------- Préférences ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const prefs = Object.assign({ theme: 'auto', sound: true, name: '' }, store.get('cc_prefs', {}));
  if (!['auto','papier','encre','beton','chantier','plan'].includes(prefs.theme)) prefs.theme = 'auto';
  const savePrefs = () => store.set('cc_prefs', prefs);
  let PID = store.get('cc_pid', null);
  if (!PID) { PID = CC.uid(10); store.set('cc_pid', PID); }

  const THEMES = {
    auto: ['Automatique', 'Suit le réglage clair / sombre du téléphone'],
    papier: ['Papier', 'Papier, encre et orange technique'],
    encre: ['Encre', 'La version sombre'],
    beton: ['Béton', 'Gris ciment et vert'],
    chantier: ['Chantier', 'Jaune signalisation et noir'],
    plan: ['Plan bleu', 'Calque d’architecte']
  };
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  function resolveTheme(t) { return t === 'auto' ? (darkMq.matches ? 'encre' : 'papier') : t; }
  function applyTheme(t) {
    document.documentElement.dataset.theme = resolveTheme(t);
    const c = getComputedStyle(document.documentElement).getPropertyValue('--paper').trim();
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = c || '#151515';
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
  function show(id) { $$('.screen').forEach(s => s.classList.toggle('active', s.id === id)); }
  let toastT;
  function toast(msg, ms) {
    const t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }
  function modal(title, body, buttons) {
    $('#modalTitle').textContent = title;
    const b = $('#modalBody'); b.innerHTML = ''; b.append(body);
    const f = $('#modalFoot'); f.innerHTML = '';
    (buttons || []).forEach(x => f.append(h('button', { class: 'btn ' + (x.cls || ''), onclick: () => { if (x.keep !== true) closeModal(); x.fn && x.fn(); } }, x.label)));
    $('#ovModal').hidden = false;
  }
  function closeModal() { $('#ovModal').hidden = true; }
  $('#modalClose').onclick = closeModal;
  $('#ovModal').addEventListener('click', (e) => { if (e.target.id === 'ovModal') closeModal(); });
  function avatar(p, cls) { return h('div', { class: 'avatar ' + (cls || ''), style: 'background:' + p.color }, (p.name || '?').trim().charAt(0).toUpperCase() || '?'); }

  // ---------- Sons ----------
  let actx = null;
  function beep(freqs, dur, type) {
    if (!prefs.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      let t = actx.currentTime;
      for (const f of freqs) {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type || 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
        t += dur * 0.7;
      }
    } catch (e) {}
  }
  const sfx = {
    place() { beep([660], 0.07); if (navigator.vibrate) navigator.vibrate(8); },
    back() { beep([420], 0.06); },
    score() { beep([523, 659, 784, 1046], 0.12); },
    bingo() { beep([523, 659, 784, 1046, 1318, 1568], 0.11, 'square'); },
    error() { beep([200, 160], 0.12, 'sawtooth'); if (navigator.vibrate) navigator.vibrate([30, 40, 30]); },
    turn() { beep([784, 988], 0.1); }
  };

  // ---------- État de l'application ----------
  const G = {
    kind: null, st: null, code: null, pending: [], order: [], selected: null, zoom: 1,
    hidden: false, hintsUsed: {}, busy: false, botTimer: null, lastSeenMove: null, ended: false
  };

  function viewerIdx() {
    const st = G.st; if (!st || !st.players) return null;
    if (G.kind === 'online') { const i = st.players.findIndex(p => p.id === PID); return i < 0 ? null : i; }
    if (G.kind === 'solo') return st.players.findIndex(p => !p.bot);
    // local : celui dont c'est le tour (s'il est humain), sinon le dernier humain affiché
    if (!st.players[st.turn].bot) return st.turn;
    return G.lastHuman !== undefined ? G.lastHuman : st.players.findIndex(p => !p.bot);
  }
  const myTurn = () => G.st && G.st.status === 'playing' && viewerIdx() === G.st.turn && !G.st.players[G.st.turn].bot && !G.hidden;

  // ---------- Accueil ----------
  function refreshHome() {
    const save = store.get('cc_save', null);
    const on = store.get('cc_online', null);
    const b = $('#btnResume');
    if (save && save.st && save.st.status === 'playing') { b.hidden = false; b.textContent = 'Reprendre la partie ' + (save.kind === 'solo' ? 'contre l’ordinateur' : 'à plusieurs'); b.onclick = () => resumeLocal(save); }
    else if (on && on.code) { b.hidden = false; b.textContent = 'Revenir à la partie ' + on.code; b.onclick = () => joinFlow(on.code, true); }
    else b.hidden = true;
    $('#btnSound').textContent = prefs.sound ? 'Son : oui' : 'Son : non';
  }
  $$('[data-go]').forEach(b => b.onclick = () => openSetup(b.dataset.go));
  $$('[data-back]').forEach(b => b.onclick = () => { show('home'); refreshHome(); });
  $('#btnRules').onclick = showRules;
  $('#btnThemes').onclick = showThemes;
  $('#btnSound').onclick = () => { prefs.sound = !prefs.sound; savePrefs(); refreshHome(); if (prefs.sound) sfx.place(); };
  $('#btnJoinOpen').onclick = () => joinDialog();

  // ---------- Configuration ----------
  const S = { kind: 'solo', settings: Object.assign({}, CC.DEFAULT_SETTINGS), players: [] };
  function openSetup(kind) {
    S.kind = kind;
    S.settings = Object.assign({}, CC.DEFAULT_SETTINGS, store.get('cc_lastSettings', {}));
    $('#setupTitle').textContent = kind === 'solo' ? 'Contre l’ordinateur' : kind === 'local' ? 'Partie à plusieurs' : 'Partie en ligne';
    $('#btnStart').textContent = kind === 'online' ? 'Créer la partie et inviter' : 'Commencer';
    $('#fPlayers').hidden = kind === 'online';
    $('#fMyName').hidden = kind !== 'online';
    $('#myName').value = prefs.name || '';
    if (kind === 'solo') S.players = [{ name: prefs.name || 'Vous', bot: null }, { name: 'Ordinateur', bot: 'moyen' }];
    if (kind === 'local') S.players = [{ name: prefs.name || 'Joueur 1' }, { name: 'Joueur 2' }];
    renderSetup();
    show('setup');
  }
  const BOT_NAMES = ['Armand', 'Patrice', 'Bertrand', 'Arielle'];
  function renderSetup() {
    const s = S.settings;
    // joueurs
    const pl = $('#playersList'); pl.innerHTML = '';
    S.players.forEach((p, i) => {
      const row = h('div', { class: 'prow' }, h('span', { class: 'dot', style: 'background:' + CC.PLAYER_COLORS[i] }));
      if (p.bot) {
        row.append(h('input', { value: p.name, maxlength: 16, oninput: (e) => { p.name = e.target.value; } }));
        const sel = h('select', { onchange: (e) => { p.bot = e.target.value; } },
          ...['facile', 'moyen', 'expert'].map(l => h('option', { value: l, selected: p.bot === l }, 'IA ' + l)));
        row.append(sel);
      } else {
        row.append(h('input', { value: p.name, maxlength: 16, placeholder: 'Pseudo', oninput: (e) => { p.name = e.target.value; } }));
      }
      if (i > 0 && S.players.length > 2) row.append(h('button', { class: 'rm', onclick: () => { S.players.splice(i, 1); renderSetup(); } }, '✕'));
      pl.append(row);
    });
    $('#btnAddPlayer').hidden = S.players.length >= 4;
    $('#btnAddPlayer').textContent = S.kind === 'solo' ? '＋ Ajouter un ordinateur' : '＋ Ajouter un joueur';
    $('#btnAddPlayer').onclick = () => {
      if (S.kind === 'solo') S.players.push({ name: BOT_NAMES[S.players.length - 1] || 'Ordi', bot: 'moyen' });
      else S.players.push({ name: 'Joueur ' + (S.players.length + 1) });
      renderSetup();
    };
    // modes
    const mc = $('#modeChips'); mc.innerHTML = '';
    for (const k in CC.MODES) mc.append(h('button', { class: 'chip' + (s.mode === k ? ' on' : ''), onclick: () => { s.mode = k; renderSetup(); } }, CC.MODES[k].name));
    $('#modeDesc').textContent = CC.MODES[s.mode].desc;
    $('#fGoal').hidden = s.mode !== 'duel';
    const gc = $('#goalChips'); gc.innerHTML = '';
    for (const g of [300, 500, 800]) gc.append(h('button', { class: 'chip' + (s.goal === g ? ' on' : ''), onclick: () => { s.goal = g; renderSetup(); } }, g + ' pts'));
    // plateaux
    const bc = $('#boardCards'); bc.innerHTML = '';
    for (const k in CC.BOARDS) {
      const B = CC.BOARDS[k];
      const cv = h('canvas', { width: 120, height: 120 });
      drawPreview(cv, k);
      bc.append(h('button', { class: 'bcard' + (s.board === k ? ' on' : ''), onclick: () => { s.board = k; if (k === 'express' && s.range === 'normal') s.range = 'facile'; renderSetup(); } }, cv, B.name, h('small', null, B.desc)));
    }
    const rc = $('#rangeChips'); rc.innerHTML = '';
    for (const k in CC.RANGES) { const R = CC.RANGES[k]; rc.append(h('button', { class: 'chip' + (s.range === k ? ' on' : ''), onclick: () => { s.range = k; renderSetup(); } }, R.name + ' · ' + R.min + '–' + R.max)); }
    $('#optSecret').checked = !!s.secret;
    $('#optRack7').checked = s.rack === 7;
    $('#optHints').checked = !!s.hints;
    $('#optExchange').checked = s.exchangeMax > 3;
    $('#optTimer').value = String(s.timer || 0);
  }
  $('#optSecret').onchange = (e) => { S.settings.secret = e.target.checked; };
  $('#optRack7').onchange = (e) => { S.settings.rack = e.target.checked ? 7 : 6; };
  $('#optHints').onchange = (e) => { S.settings.hints = e.target.checked; };
  $('#optExchange').onchange = (e) => { S.settings.exchangeMax = e.target.checked ? 7 : 3; };
  $('#optTimer').onchange = (e) => { S.settings.timer = +e.target.value; };

  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function drawPreview(cv, key) {
    const b = CC.buildCells(key), n = b.size, ctx = cv.getContext('2d');
    const W = cv.width, s = W / n;
    ctx.fillStyle = cssVar('--board'); ctx.fillRect(0, 0, W, W);
    const col = { '': cssVar('--cell'), R2: cssVar('--r2'), R3: cssVar('--r3'), P10: cssVar('--p10'), S: cssVar('--start'), X: cssVar('--blocked') };
    for (let i = 0; i < n * n; i++) {
      ctx.fillStyle = col[b.cells[i]] || col[''];
      ctx.fillRect((i % n) * s + 0.6, Math.floor(i / n) * s + 0.6, s - 1.2, s - 1.2);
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
        const lobby = { status: 'lobby', settings: s, host: PID, players: [{ id: PID, name, color: CC.PLAYER_COLORS[0] }], created: Date.now() };
        const r = await Net.create(lobby);
        enterOnline(r.code, lobby, r.version);
      } catch (e) { toast('Erreur : ' + e.message, 4000); }
      $('#btnStart').disabled = false;
      return;
    }
    const players = S.players.map((p, i) => ({ name: (p.name || '').trim().slice(0, 16) || (p.bot ? 'Ordinateur' : 'Joueur ' + (i + 1)), bot: p.bot || null }));
    if (S.kind === 'solo' && players[0].name !== 'Vous') { prefs.name = players[0].name; savePrefs(); }
    const st = CC.newGame(s, players);
    startLocal(S.kind, st);
  };

  // ---------- Parties locales ----------
  function startLocal(kind, st) {
    Net.stop();
    store.del('cc_online');
    Object.assign(G, { kind, st, code: null, pending: [], order: [], selected: null, hintsUsed: {}, lastSeenMove: null, ended: false, busy: false });
    G.lastHuman = undefined;
    enterGame();
    saveLocal();
    nextStep();
  }
  function resumeLocal(save) {
    Object.assign(G, { kind: save.kind, st: save.st, code: null, pending: [], order: [], selected: null, hintsUsed: save.hintsUsed || {}, lastSeenMove: save.st.lastMove && save.st.lastMove.turnNo, ended: false, busy: false });
    enterGame();
    nextStep(true);
  }
  function saveLocal() {
    if (G.kind === 'solo' || G.kind === 'local') store.set('cc_save', { kind: G.kind, st: G.st, hintsUsed: G.hintsUsed });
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
      G.botTimer = setTimeout(botPlay, 650);
      return;
    }
    if (G.kind === 'local' && humanCount() > 1 && (G.lastHuman !== st.turn || resuming)) {
      G.hidden = true;
      G.pending = []; G.selected = null;
      render();
      showHandoff();
      return;
    }
    G.hidden = false;
    if (G.kind === 'local') G.lastHuman = st.turn;
    render();
  }
  function botPlay() {
    const st = G.st, i = st.turn;
    const m = CC.botMove(st, i);
    let r;
    if (m.type === 'play') r = CC.play(st, i, m.placements);
    else if (m.type === 'exchange') r = CC.exchange(st, i, m.ids);
    else r = CC.pass(st, i);
    if (!r.ok) r = CC.pass(st, i);
    commit(r.state);
  }
  function showHandoff() {
    const p = G.st.players[G.st.turn];
    const a = $('#handoffAvatar'); a.textContent = p.name.charAt(0).toUpperCase(); a.style.background = p.color;
    $('#handoffName').textContent = 'À ' + p.name + ' de jouer';
    const lm = G.st.log[G.st.log.length - 1];
    $('#handoffMsg').textContent = (lm && G.st.turnNo > 0 ? lm.msg + ' — ' : '') + 'Votre chevalet est caché.';
    $('#ovHandoff').hidden = false;
  }
  $('#btnReady').onclick = () => {
    $('#ovHandoff').hidden = true;
    G.hidden = false; G.lastHuman = G.st.turn; G.order = [];
    if (G.st.settings.timer) G.st.turnStarted = Date.now();
    render(); sfx.turn();
  };

  // ---------- En ligne ----------
  function enterOnline(code, state, version) {
    store.set('cc_online', { code });
    store.del('cc_save');
    Object.assign(G, { kind: 'online', st: state, code, pending: [], order: [], selected: null, hintsUsed: store.get('cc_hints_' + code, {}), lastSeenMove: state.lastMove && state.lastMove.turnNo, ended: false, busy: false, hidden: false });
    Net.watch(code, version, onRemote);
    try { history.replaceState(null, '', location.pathname + '?join=' + code); } catch (e) {}
    if (state.status === 'lobby') { renderLobby(); show('lobby'); }
    else { enterGame(); nextOnline(true); }
  }
  function onRemote(state) {
    const prev = G.st;
    G.st = state;
    if (state.status === 'lobby') { renderLobby(); if (!$('#lobby').classList.contains('active')) show('lobby'); return; }
    if (!$('#game').classList.contains('active')) { G.ended = false; enterGame(); }
    if (prev && prev.status === 'over' && state.status === 'playing') { G.ended = false; closeModal(); G.order = []; G.hintsUsed = {}; toast('Revanche lancée !'); }
    // garde les jetons en cours de pose s'ils sont toujours valides
    const vi = viewerIdx();
    if (vi !== null) {
      const rackIds = state.players[vi].rack.map(t => t.id);
      G.pending = G.pending.filter(p => rackIds.includes(p.id) && !state.tiles[p.i]);
    } else G.pending = [];
    nextOnline();
  }
  function nextOnline(first) {
    const st = G.st;
    animateLast();
    render();
    if (st.status === 'over') { if (!G.ended) setTimeout(showEnd, first ? 100 : 900); return; }
    if (myTurn() && !first) { sfx.turn(); document.title = '▶ À vous ! — Chiffres Croisés'; }
    else document.title = 'Chiffres Croisés';
  }
  function inviteLink(code) { return location.origin + location.pathname + '?join=' + code; }
  function renderLobby() {
    const st = G.st;
    $('#lobbyCode').textContent = G.code;
    $('#lobbyLink').textContent = inviteLink(G.code);
    const ul = $('#lobbyPlayers'); ul.innerHTML = '';
    st.players.forEach((p, i) => ul.append(h('li', null, avatar(Object.assign({}, p, { color: CC.PLAYER_COLORS[i] })), p.name, p.id === st.host ? h('span', { class: 'lbl', style: 'margin-left:6px' }, 'hôte') : '', p.id === PID ? h('span', { class: 'you' }, 'vous') : null)));
    $('#lobbyCount').textContent = '(' + st.players.length + '/4)';
    const isHost = st.host === PID;
    $('#btnLaunch').hidden = !isHost;
    $('#btnLaunch').disabled = st.players.length < 2;
    $('#lobbyWait').textContent = isHost
      ? (st.players.length < 2 ? 'Envoyez le code ou le lien à vos amis (jusqu’à 4 joueurs).' : 'Tout le monde est là ? Lancez la partie !')
      : 'En attente du lancement par l’hôte…';
    const s = st.settings;
    const ls = $('#lobbySettings'); ls.innerHTML = '';
    ls.append(h('div', null, h('b', null, 'Règles : '), CC.MODES[s.mode].name + (s.mode === 'duel' ? ' (' + s.goal + ' pts)' : '') + ' · Plateau ' + CC.BOARDS[s.board].name + ' · Cibles ' + CC.RANGES[s.range].min + '–' + CC.RANGES[s.range].max));
    ls.append(h('div', null, [s.secret ? 'Cibles secrètes' : null, 'Chevalet ' + s.rack, s.timer ? 'Chrono ' + s.timer + ' s' : null, s.hints ? 'Indices' : 'Sans indice'].filter(Boolean).join(' · ')));
  }
  $('#btnShare').onclick = async () => {
    const url = inviteLink(G.code);
    const text = 'On fait une partie de Chiffres Croisés ? Code : ' + G.code;
    if (navigator.share) { try { await navigator.share({ title: 'Chiffres Croisés', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    copy(text + '\n' + url);
  };
  $('#btnCopy').onclick = () => copy(inviteLink(G.code));
  function copy(t) {
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Lien copié !'), () => {
      const ta = h('textarea', null, t); document.body.append(ta); ta.select(); try { document.execCommand('copy'); toast('Lien copié !'); } catch (e) { toast(t, 6000); } ta.remove();
    });
  }
  $('#lobbyBack').onclick = () => {
    modal('Quitter le salon ?', h('p', null, 'Vous pourrez revenir avec le code ' + G.code + '.'), [
      { label: 'Rester' }, { label: 'Quitter', cls: 'primary', fn: () => { Net.stop(); show('home'); refreshHome(); } }]);
  };
  $('#btnLaunch').onclick = async () => {
    const lb = G.st;
    if (lb.players.length < 2) return;
    $('#btnLaunch').disabled = true;
    const st = CC.newGame(lb.settings, lb.players.map(p => ({ id: p.id, name: p.name })));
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

  function joinDialog(prefill) {
    const code = h('input', { class: 'join-code', maxlength: 5, placeholder: 'CODE', value: prefill || '', autocapitalize: 'characters' });
    const name = h('input', { maxlength: 16, placeholder: 'Votre pseudo', value: prefs.name || '' });
    const body = h('div', null, h('p', { class: 'muted' }, 'Entrez le code reçu de votre ami.'), code, h('div', { style: 'height:10px' }), name);
    modal('Rejoindre une partie', body, [{ label: 'Rejoindre', cls: 'primary', keep: true, fn: () => {
      const c = code.value.trim().toUpperCase(), n = name.value.trim().slice(0, 16);
      if (c.length < 4) { toast('Code incomplet'); return; }
      if (!n) { toast('Choisissez un pseudo'); name.focus(); return; }
      prefs.name = n; savePrefs(); closeModal(); joinFlow(c);
    } }]);
    setTimeout(() => (prefill ? name : code).focus(), 100);
  }
  async function joinFlow(code, silent) {
    code = code.toUpperCase();
    toast('Connexion à la partie ' + code + '…');
    try {
      for (let attempt = 0; attempt < 5; attempt++) {
        const g = await Net.get(code);
        if (!g) { toast('Partie ' + code + ' introuvable.', 3500); store.del('cc_online'); refreshHome(); return; }
        const st = g.state;
        const inside = st.players.some(p => p.id === PID);
        if (inside || st.status !== 'lobby') {
          if (!inside) toast('La partie a déjà commencé : vous la suivez en spectateur.', 3500);
          enterOnline(code, st, g.version); return;
        }
        if (st.players.length >= 4) { toast('Le salon est complet (4 joueurs).', 3500); return; }
        if (!prefs.name) { joinDialog(code); return; }
        st.players.push({ id: PID, name: prefs.name, color: CC.PLAYER_COLORS[st.players.length] });
        const v = await Net.update(code, st, g.version);
        if (v !== -1) { enterOnline(code, st, v); return; }
      }
      toast('Le salon est très demandé, réessayez.');
    } catch (e) { if (!silent) toast('Erreur réseau : ' + e.message, 4000); else toast('Impossible de rejoindre : ' + e.message, 4000); }
  }

  // ---------- Écran de jeu ----------
  function enterGame() {
    show('game');
    G.zoom = 1;
    requestAnimationFrame(() => { sizeBoard(); render(); });
  }

  function sizeBoard() {
    if (!G.st) return;
    const area = $('#boardArea'), n = G.st.size;
    const w = area.clientWidth - 12, hgt = area.clientHeight - 6;
    const fit = Math.max(160, Math.min(w, hgt));
    const cs = Math.floor((fit * G.zoom - 6 - (n - 1) * 2) / n);
    const b = $('#board');
    b.style.setProperty('--cs', cs + 'px');
    b.style.gridTemplateColumns = 'repeat(' + n + ',' + cs + 'px)';
    b.style.gridAutoRows = cs + 'px';
  }
  window.addEventListener('resize', () => { sizeBoard(); });
  $('#btnZoom').onclick = () => {
    const sc = $('#boardScroll');
    const fx = (sc.scrollLeft + sc.clientWidth / 2) / (sc.scrollWidth || 1), fy = (sc.scrollTop + sc.clientHeight / 2) / (sc.scrollHeight || 1);
    G.zoom = G.zoom === 1 ? 1.7 : 1;
    sizeBoard();
    requestAnimationFrame(() => {
      let cx = fx, cy = fy;
      if (G.zoom > 1 && G.pending.length) { const n = G.st.size; cx = (G.pending[0].i % n + .5) / n; cy = (Math.floor(G.pending[0].i / n) + .5) / n; }
      else if (G.zoom > 1 && fx === 0.5) { cx = cy = 0.5; }
      sc.scrollLeft = cx * sc.scrollWidth - sc.clientWidth / 2;
      sc.scrollTop = cy * sc.scrollHeight - sc.clientHeight / 2;
    });
  };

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
  function tileVal(id) { const t = rackOf(viewerIdx()).find(x => x.id === id); return t ? t.v : 0; }
  function evalPending() {
    if (!G.pending.length) return null;
    const vi = viewerIdx();
    return CC.evaluate(G.st, vi, G.pending.map(p => ({ i: p.i, id: p.id, v: tileVal(p.id) })));
  }

  function render() {
    const st = G.st; if (!st || !st.players) return;
    const vi = viewerIdx();
    // scores
    const sc = $('#scores'); sc.innerHTML = '';
    st.players.forEach((p, i) => {
      const chip = h('div', { class: 'pchip' + (st.turn === i && st.status === 'playing' ? ' turn' : '') },
        avatar(p), h('div', null, h('div', { class: 'pn' }, p.name + (i === vi && G.kind !== 'local' && p.name.toLowerCase() !== 'vous' ? ' · vous' : '')), h('div', { class: 'ps' }, p.score)));
      if (st.turn === i && p.bot && st.status === 'playing') chip.append(h('span', { class: 'thinking' }, '…'));
      sc.append(chip);
    });
    $('#bagCount b').textContent = st.bag.length;
    // cibles
    const tg = $('#targets');
    const prevT = Array.from(tg.querySelectorAll('.tcard:not(.secret)')).map(e => +e.dataset.v);
    tg.innerHTML = '';
    st.targets.forEach((t, k) => {
      const c = h('div', { class: 'tcard' + (prevT.length && prevT[k] !== t ? ' new' : ''), 'data-v': t }, String(t), h('small', null, 'cible'));
      tg.append(c);
    });
    if (st.settings.secret && vi !== null && !G.hidden && st.players[vi].secret) tg.append(h('div', { class: 'tcard secret' }, String(st.players[vi].secret), h('small', null, 'secrète')));
    renderBoard();
    renderRack();
    renderControls();
  }

  function renderBoard() {
    const st = G.st, n = st.size, b = $('#board');
    const ev = evalPending();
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
      cell.innerHTML = '';
      const t = st.tiles[i];
      if (t) {
        const tile = h('div', { class: 'tile' + (last.has(i) ? ' last' : '') }, String(t.v), h('i', { class: 'own', style: 'background:' + (st.players[t.p] ? st.players[t.p].color : '#999') }));
        cell.append(tile);
      } else if (pend[i]) {
        const cls = ev ? (ev.ok ? ' okm' : (ev.partial ? ' badm' : '')) : '';
        const tile = h('div', { class: 'tile pending' + cls, 'data-id': pend[i].id }, String(tileVal(pend[i].id)));
        cell.append(tile);
      } else if (labels[type]) {
        cell.append(h('span', { class: 'lab' }, labels[type]));
      }
    }
  }

  function renderRack() {
    const r = $('#rack'); r.innerHTML = '';
    const vi = viewerIdx();
    r.classList.toggle('hidden-rack', G.hidden);
    if (vi === null) { r.append(h('span', { class: 'empty' }, 'Vous regardez la partie en spectateur')); return; }
    if (G.kind === 'local' && G.st.players[G.st.turn].bot) { r.append(h('span', { class: 'empty' }, G.st.players[G.st.turn].name + ' réfléchit…')); return; }
    const tiles = orderedRack();
    if (!tiles.length && !G.pending.length) r.append(h('span', { class: 'empty' }, 'Chevalet vide'));
    for (const t of tiles) r.append(h('div', { class: 'tile' + (G.selected === t.id ? ' sel' : ''), 'data-id': t.id }, String(t.v)));
  }

  function renderControls() {
    const st = G.st, ev = evalPending(), mine = myTurn();
    const info = $('#infoText'); info.innerHTML = '';
    const vi = viewerIdx();
    if (st.status === 'over') info.append(h('span', null, st.log[st.log.length - 1].msg));
    else if (ev) {
      if (ev.ok) info.append(h('span', { class: 'ok' }, '✓ ' + ev.runs.map(r => r.sum + (r.mult > 1 ? ' ×' + r.mult : '') + (r.secret ? ' ★' : '')).join(' + ') + (ev.flat ? ' + ' + ev.flat : '') + (ev.bingo ? ' + super-bonus' : '') + ' → ' + ev.score + ' pts'));
      else info.append(h('span', { class: ev.partial ? 'bad' : 'muted' }, ev.error));
    } else {
      const cur = st.players[st.turn];
      const lm = st.log[st.log.length - 1];
      if (mine) info.append(h('span', null, (st.turnNo === 0 && !st.tiles.some(Boolean)) ? 'À vous ! Posez une combinaison sur la case ★' : 'À vous de jouer !' ));
      else if (G.kind === 'online' || cur.bot) info.append(h('span', { class: 'muted' }, (lm && st.turnNo > 0 ? lm.msg + ' · ' : '') + 'Au tour de ' + cur.name));
      else info.append(h('span', { class: 'muted' }, lm ? lm.msg : ''));
    }
    const play = $('#btnPlay');
    play.disabled = !(mine && ev && ev.ok) || G.busy;
    play.innerHTML = '';
    play.append('Jouer', ev && ev.ok ? h('small', null, '+' + ev.score + ' pts') : '');
    $('#btnRecall').hidden = !G.pending.length;
    $('#btnShuffle').hidden = !!G.pending.length;
    $('#btnExchange').disabled = !mine || st.bag.length === 0 || G.busy;
    $('#btnPass').disabled = !mine || G.busy;
    const hintsLeft = 3 - (G.hintsUsed[vi] || 0);
    $('#btnHint').hidden = !st.settings.hints;
    $('#btnHint').disabled = !mine || hintsLeft <= 0 || G.busy;
    $('#btnHint small').textContent = 'Indice (' + Math.max(0, hintsLeft) + ')';
  }

  // ---------- Glisser-déposer & tap ----------
  let drag = null;
  const ghost = $('#ghost');
  function canEdit() { const st = G.st; return st && st.status === 'playing' && viewerIdx() !== null && !G.hidden && !(G.kind !== 'online' && st.players[st.turn].bot); }
  function onDown(e) {
    if (!canEdit()) return;
    const tile = e.target.closest('.rack .tile, .cell .tile.pending');
    if (!tile) return;
    e.preventDefault();
    drag = { id: +tile.dataset.id, from: tile.closest('.rack') ? 'rack' : 'board', x: e.clientX, y: e.clientY, el: tile, moving: false, pid: e.pointerId };
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    if (!drag.moving && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7) {
      drag.moving = true;
      ghost.textContent = String(tileVal(drag.id));
      ghost.hidden = false;
      drag.el.classList.add('dragging');
      G.selected = null;
    }
    if (drag.moving) {
      e.preventDefault();
      ghost.style.left = e.clientX + 'px'; ghost.style.top = e.clientY + 'px';
      const el = document.elementFromPoint(e.clientX, e.clientY);
      $$('.cell.drop').forEach(c => c.classList.remove('drop'));
      const cell = el && el.closest('.cell');
      if (cell && freeCell(+cell.dataset.i)) cell.classList.add('drop');
    }
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.pid) return;
    const d = drag; drag = null;
    ghost.hidden = true;
    $$('.cell.drop').forEach(c => c.classList.remove('drop'));
    d.el.classList.remove('dragging');
    if (d.moving) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const cell = el && el.closest('.cell');
      const rack = el && el.closest('.rack-wrap');
      if (cell) {
        const i = +cell.dataset.i;
        if (freeCell(i) || (d.from === 'board' && G.pending.some(p => p.i === i && p.id === d.id))) { placeAt(i, d.id); return; }
      }
      if (rack || d.from === 'board') {
        recall(d.id);
        if (rack) reorder(d.id, e.clientX);
        render(); return;
      }
      render();
    } else {
      if (d.from === 'board') { recall(d.id); sfx.back(); render(); }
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
    // sélection automatique du jeton suivant pour enchaîner au tap
    render();
  }
  function recall(id) { G.pending = G.pending.filter(p => p.id !== id); }
  function reorder(id, x) {
    const tiles = $$('#rack .tile').filter(t => +t.dataset.id !== id);
    let before = null;
    for (const t of tiles) { const r = t.getBoundingClientRect(); if (x < r.left + r.width / 2) { before = +t.dataset.id; break; } }
    G.order = G.order.filter(k => k !== id);
    const k = before === null ? G.order.length : G.order.indexOf(before);
    G.order.splice(k, 0, id);
  }
  document.addEventListener('pointerdown', onDown, { passive: false });
  document.addEventListener('pointermove', onMove, { passive: false });
  document.addEventListener('pointerup', onUp);
  document.addEventListener('pointercancel', (e) => { if (drag) { ghost.hidden = true; drag.el.classList.remove('dragging'); drag = null; render(); } });
  $('#board').addEventListener('click', (e) => {
    const cell = e.target.closest('.cell'); if (!cell || G.selected === null || !canEdit()) return;
    const i = +cell.dataset.i;
    if (freeCell(i)) placeAt(i, G.selected);
  });

  // ---------- Actions ----------
  $('#btnShuffle').onclick = () => { CC.shuffle(G.order); G.selected = null; renderRack(); sfx.back(); };
  $('#btnRecall').onclick = () => { G.pending = []; G.hintCells = null; render(); sfx.back(); };
  $('#btnPlay').onclick = () => {
    if (!myTurn()) return;
    const r = CC.play(G.st, G.st.turn, G.pending.map(p => ({ i: p.i, id: p.id })));
    if (!r.ok) { sfx.error(); toast(r.error); return; }
    G.pending = []; G.hintCells = null;
    commit(r.state);
  };
  $('#btnPass').onclick = () => {
    if (!myTurn()) return;
    modal('Passer votre tour ?', h('p', null, 'Si tous les joueurs passent deux fois de suite, la partie s’arrête.'), [
      { label: 'Annuler' }, { label: 'Passer', cls: 'primary', fn: () => { G.pending = []; commit(CC.pass(G.st, G.st.turn).state); } }]);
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
      const el = h('button', { class: 'tile' }, String(t.v));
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
        commit(r.state);
      } }]);
  };
  $('#btnHint').onclick = () => {
    if (!myTurn()) return;
    const vi = viewerIdx();
    const moves = CC.findMoves(G.st, vi, { ms: 1500 });
    if (!moves.length) { toast('Aucun coup possible : pensez à échanger des jetons.', 3500); return; }
    // propose un bon coup (pas forcément le meilleur absolu)
    const m = moves[Math.min(moves.length - 1, Math.floor(Math.random() * Math.min(3, moves.length)))];
    G.hintsUsed[vi] = (G.hintsUsed[vi] || 0) + 1;
    if (G.kind === 'online') store.set('cc_hints_' + G.code, G.hintsUsed); else saveLocal();
    G.pending = m.placements.map(p => ({ i: p.i, id: p.id }));
    sfx.place();
    render();
    toast('Suggestion : ' + m.score + ' pts. Vous pouvez la déplacer ou jouer.');
  };

  async function commit(newState) {
    if (G.kind === 'online') {
      G.busy = true; renderControls();
      const ok = await safePush(newState);
      G.busy = false;
      if (ok) { G.st = newState; }
      nextOnline();
      return;
    }
    G.st = newState;
    saveLocal();
    if (newState.status === 'over') store.del('cc_save');
    animateLast();
    nextStep();
  }

  function animateLast() {
    const lm = G.st.lastMove;
    if (!lm || lm.turnNo === G.lastSeenMove) return;
    G.lastSeenMove = lm.turnNo;
    if (lm.kind !== 'play') { if (G.st.players[lm.p]) toast(G.st.log[G.st.log.length - 1].msg); return; }
    const p = G.st.players[lm.p];
    const pop = h('div', { class: 'big-score', style: 'color:' + p.color }, '+' + lm.score, h('small', null, lm.bingo ? 'SUPER-BONUS !' : p.name));
    document.body.append(pop); setTimeout(() => pop.remove(), 1300);
    if (lm.bingo) sfx.bingo(); else sfx.score();
    requestAnimationFrame(() => {
      for (const i of lm.cells) { const c = $('#board').children[i]; const t = c && c.querySelector('.tile'); if (t) t.classList.add('flash'); }
    });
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
    if (G.kind === 'online') list.append(h('button', { class: 'btn', onclick: () => { closeModal(); copy(inviteLink(G.code)); } }, 'Copier le lien de la partie · ' + G.code));
    list.append(
      h('button', { class: 'btn', onclick: () => { closeModal(); showLog(); } }, 'Historique des coups'),
      h('button', { class: 'btn', onclick: () => { closeModal(); showRules(); } }, 'Règles du jeu'),
      h('button', { class: 'btn', onclick: () => { closeModal(); showThemes(); } }, 'Thème'),
      h('button', { class: 'btn', onclick: () => { prefs.sound = !prefs.sound; savePrefs(); closeModal(); toast(prefs.sound ? 'Son activé' : 'Son coupé'); } }, prefs.sound ? 'Couper le son' : 'Activer le son'),
      h('button', { class: 'btn', onclick: () => { closeModal(); leaveGame(); } }, 'Retour à l’accueil'));
    if (G.st.status === 'playing' && viewerIdx() !== null && G.kind !== 'local') list.append(h('button', { class: 'btn', style: 'color:var(--bad)', onclick: () => {
      closeModal();
      modal('Abandonner ?', h('p', null, 'La partie se terminera et vous serez classé dernier.'), [{ label: 'Non' }, { label: 'Abandonner', cls: 'primary', fn: () => commit(CC.resign(G.st, viewerIdx()).state) }]);
    } }, 'Abandonner'));
    modal('Menu', list);
  };
  function leaveGame() {
    clearTimeout(G.botTimer);
    if (G.kind === 'online') Net.stop();
    document.title = 'Chiffres Croisés';
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    show('home'); refreshHome();
  }
  function showLog() {
    const ul = h('ul', { class: 'log' });
    G.st.log.slice().reverse().forEach(l => ul.append(h('li', null, l.msg)));
    modal('Historique', ul);
  }
  function showEnd() {
    if (G.ended) return;
    G.ended = true;
    const st = G.st;
    const ranked = st.players.map((p, i) => Object.assign({ i }, p)).sort((a, b) => b.score - a.score);
    const ol = h('ol', { class: 'rank' });
    ranked.forEach((p, k) => ol.append(h('li', { class: st.winners.includes(p.i) ? 'win' : '' }, h('span', { class: 'mono', style: 'width:22px' }, String(k + 1)), avatar(p), h('span', null, p.name, p.leftover ? h('small', { class: 'muted', style: 'display:block;font-weight:600' }, '−' + p.leftover + ' (jetons restants)') : ''), h('span', { class: 'sc' }, p.resigned ? 'abandon' : p.score))));
    const vi = viewerIdx();
    const title = G.kind === 'online' || G.kind === 'solo' ? (st.winners.includes(vi) ? 'Victoire' : 'Partie terminée') : 'Partie terminée';
    if (st.winners.includes(vi) && G.kind !== 'local') sfx.bingo();
    const btns = [{ label: 'Accueil', fn: leaveGame }];
    if (G.kind !== 'online' || viewerIdx() !== null) btns.push({ label: 'Revanche', cls: 'primary', fn: rematch });
    modal(title, h('div', null, ol), btns);
  }
  function rematch() {
    const st = G.st;
    const players = st.players.map(p => ({ id: p.id, name: p.name, bot: p.bot }));
    const ns = CC.newGame(st.settings, players);
    if (G.kind === 'online') { ns.host = st.host; G.hintsUsed = {}; store.set('cc_hints_' + G.code, {}); G.ended = false; commit(ns); }
    else { G.lastHuman = undefined; startLocal(G.kind, ns); }
  }

  function showRules() {
    const R = h('div', { class: 'rules' });
    R.innerHTML = `
<p><b>Les Chiffres Croisés</b> (Armand Jammot, Jeux Robert Laffont, 1975) reprennent le principe du Scrabble… avec des nombres. Le créateur de « Des chiffres et des lettres » proposait un plateau de 17×17 cases, 90 jetons numérotés de 1 à 20 et 36 cartes de 15 à 50.</p>
<h3>But du jeu</h3>
<p>Marquer le plus de points en posant des jetons dont la <b>somme</b> est égale à l’un des <b>nombres cibles</b>.</p>
<h3>Mise en place</h3>
<ul><li>On tire 3 cartes : ce sont les cibles (par ex. 23, 37 et 44).</li><li>Chaque joueur reçoit 6 jetons sur son chevalet (7 en option).</li></ul>
<h3>À votre tour</h3>
<ul>
<li>Posez un ou plusieurs jetons <b>sur une même ligne ou colonne</b>, sans trou.</li>
<li>Le premier coup doit couvrir la case centrale ★ et former au moins 2 jetons.</li>
<li>Ensuite, vos jetons doivent <b>toucher</b> des jetons déjà posés, comme au Scrabble.</li>
<li>Chaque alignement de 2 jetons ou plus que vous formez ou prolongez (horizontal et vertical) doit avoir une somme égale à une cible. Sinon le coup est refusé.</li>
<li>Vous complétez ensuite votre chevalet dans la pioche.</li>
<li>Bloqué ? Échangez 1 à 3 jetons (vous passez votre tour) ou passez.</li>
</ul>
<h3>Points</h3>
<ul>
<li>Chaque combinaison rapporte <b>la valeur de la cible + le nombre de jetons</b> qui la composent (règle de 1975).</li>
<li><span class="legend" style="background:var(--r2)">×2</span> et <span class="legend" style="background:var(--r3)">×3</span> multiplient la combinaison qui passe par la case (si vous y posez un jeton).</li>
<li><span class="legend" style="background:var(--p10)">+10</span> ajoute 10 points.</li>
<li><b>Super-bonus</b> : +30 si vous posez tout votre chevalet en un coup.</li>
<li>Un coup qui forme plusieurs combinaisons les additionne toutes.</li>
</ul>
<h3>Fin de partie</h3>
<p>Quand la pioche est vide et qu’un joueur a posé tous ses jetons, ou quand plus personne ne peut jouer. Chacun retire la valeur des jetons restés sur son chevalet ; celui qui a fini récupère ces points.</p>
<h3>Variantes modernes</h3>
<ul>
<li><b>Cibles tournantes</b> : une cible atteinte est remplacée aussitôt par une nouvelle carte.</li>
<li><b>Course aux points</b> : le premier à 300, 500 ou 800 points gagne.</li>
<li><b>Cibles secrètes</b> : chacun a une cible cachée en plus, valable pour lui seul (+15 pts).</li>
<li><b>Plateaux</b> : Classique 15×15, Original 17×17, Express 11×11, Diamant, Croix, Archipel.</li>
<li><b>Chrono</b>, <b>indices</b> et <b>échange libre</b> en option.</li>
</ul>
<h3>Commandes</h3>
<p>Touchez un jeton puis une case, ou faites-le glisser. Touchez un jeton posé pour le reprendre. ⤢ zoome sur le plateau.</p>
<h3>En ligne</h3>
<p>Créez une partie, envoyez le code ou le lien : jusqu’à 4 joueurs la rejoignent, chacun sur son téléphone, sans compte.</p>`;
    modal('Règles du jeu', R);
  }
  function showThemes() {
    const g = h('div', { class: 'themes' });
    const root = document.documentElement, prev = root.dataset.theme;
    for (const k in THEMES) {
      root.dataset.theme = resolveTheme(k);
      const v = (n) => getComputedStyle(root).getPropertyValue(n).trim();
      const sw = h('div', { class: 'sw', style: 'background:' + v('--board') },
        h('i', { style: 'background:' + v('--tile') + ';color:' + v('--tileText') }, '7'),
        h('i', { style: 'background:' + v('--r2') + ';color:' + v('--premInk') }, '×2'),
        h('i', { style: 'background:' + v('--cell') }),
        h('i', { style: 'background:' + v('--start') + ';color:#fff' }, '★'));
      g.append(h('button', { class: 'thcard' + (prefs.theme === k ? ' on' : ''), onclick: () => {
        prefs.theme = k; savePrefs(); applyTheme(k); closeModal();
        if ($('#setup').classList.contains('active')) renderSetup();
        if (G.st && $('#game').classList.contains('active')) render();
        showThemes();
      } }, sw, h('b', null, THEMES[k][0], h('small', null, THEMES[k][1]))));
    }
    root.dataset.theme = prev;
    modal('Thèmes', g);
  }

  // ---------- Démarrage ----------
  refreshHome();
  const qp = new URLSearchParams(location.search);
  const jc = qp.get('join');
  if (jc) {
    const on = store.get('cc_online', null);
    if (on && on.code === jc.toUpperCase()) joinFlow(jc, true);
    else if (prefs.name) joinFlow(jc);
    else joinDialog(jc.toUpperCase());
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
