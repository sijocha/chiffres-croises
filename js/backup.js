/* Somme Toute — sauvegarde du profil par code personnel.
   Le serveur ne garde que l'empreinte du code. Deux téléphones reliés au même code se complètent :
   on fusionne toujours, on n'écrase jamais. */
(function (root) {
  'use strict';
  const LIST = 1000, DAY = 864e5;
  const obj = (o) => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, arr = (a) => Array.isArray(a) ? a : [];

  // réunit deux profils ; l'ordre ne change rien au résultat (sauf égalité parfaite des dates)
  function merge(a, b) {
    a = obj(a); b = obj(b); const T = new Date(), day = T.getFullYear() + '-' + String(T.getMonth() + 1).padStart(2, '0') + '-' + String(T.getDate()).padStart(2, '0');
    const m = { v: 1, pid: a.pid || b.pid, key: [a.key, b.key].filter(Boolean).sort()[0], clr: Math.max(+a.clr || 0, +b.clr || 0) };
    const n = (+b.pt || 0) > (+a.pt || 0) ? b : a; m.pt = +n.pt || 0; m.prefs = obj(n.prefs);
    // parties jouées : réunion, moins celles d'avant le dernier « Effacer mes statistiques »
    const S = new Map(); for (const g of [...arr(a.stats), ...arr(b.stats)]) if (g && g.id && g.d > m.clr && !S.has(g.id)) S.set(g.id, g);
    m.stats = [...S.values()].sort((x, y) => x.d - y.d || (x.id < y.id ? -1 : 1)).slice(-LIST);
    // succès : la date la plus ancienne
    m.ach = {}; for (const o of [obj(a.ach), obj(b.ach)]) for (const k in o) m.ach[k] = Math.min(m.ach[k] || Infinity, +o[k] || 0);
    // défis du jour : le premier résultat, complété du meilleur coup possible s'il est connu
    m.hist = {}; for (const o of [obj(a.hist), obj(b.hist)]) for (const k in o) m.hist[k] = Object.assign({}, o[k], m.hist[k]);
    // amis : joueurs déjà rencontrés en ligne, au dernier nom connu
    m.friends = {}; for (const o of [obj(a.friends), obj(b.friends)]) for (const k in o) if (o[k] && (!m.friends[k] || o[k].t > m.friends[k].t)) m.friends[k] = o[k];
    // tournoi : les victoires s'additionnent au plus haut, le parcours le plus récent continue
    const ca = obj(a.cup), cb = obj(b.cup), cn = (+cb.t || 0) > (+ca.t || 0) ? cb : ca; m.cup = Object.assign({}, cn, { won: Math.max(+ca.won || 0, +cb.won || 0), clean: Math.max(+ca.clean || 0, +cb.clean || 0) });
    // énigmes : le plus d'étoiles
    m.puz = {}; for (const o of [obj(a.puz), obj(b.puz)]) for (const k in o) { const x = m.puz[k], y = obj(o[k]); m.puz[k] = !x ? y : Object.assign({}, x, y, (x.s || 0) >= (y.s || 0) ? x : y, x.see || y.see ? { see: 1 } : {}); }
    // défi du jour : s'il est fini sur un téléphone, on ne le rejoue pas sur l'autre
    m.daily = [a.daily, b.daily].find(d => d && d.done && d.key === day) || null;
    // défi de la semaine : mêmes règles que celui du jour
    const mon = new Date(T); mon.setDate(mon.getDate() - (mon.getDay() + 6) % 7); const wk = 'S' + mon.getFullYear() + '-' + String(mon.getMonth() + 1).padStart(2, '0') + '-' + String(mon.getDate()).padStart(2, '0');
    m.week = [a.week, b.week].find(d => d && d.done && d.key === wk) || null; m.whist = {}; for (const o of [obj(a.whist), obj(b.whist)]) for (const k in o) m.whist[k] = Object.assign({}, o[k], m.whist[k]);
    // parties en ligne : chacune a été ajoutée ou retirée à une date, la plus récente fait foi
    m.games = {}; for (const o of [obj(a.games), obj(b.games)]) for (const k in o) if (arr(o[k]).length && (!m.games[k] || o[k][0] > m.games[k][0])) m.games[k] = o[k];
    for (const k in m.games) if (!m.games[k][1] && Date.now() - m.games[k][0] > 60 * DAY) delete m.games[k];
    return m;
  }
  // même contenu = même signature, quel que soit l'ordre des clés
  const sorted = (x) => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x;
  function sign(x) { const s = JSON.stringify(sorted(x)); let a = 5381, b = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = (a * 33) ^ c; b = (b * 31) ^ c; } return s.length + '.' + (a >>> 0).toString(36) + (b >>> 0).toString(36); }

  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  function newCode() { let s = ''; while (s.length < 12) for (const n of crypto.getRandomValues(new Uint8Array(24))) if (n < 248 && s.length < 12) s += ABC[n % 31]; return s; }
  const clean = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), valid = (s) => /^[A-HJKMNP-Z2-9]{12}$/.test(s), pretty = (s) => s.replace(/(.{4})(?=.)/g, '$1-');

  // io : { get(), set(k), collect(), apply(profil), call(fonction, arguments) } — fourni par le jeu
  function link(io) {
    let busy = null, again = false, t = 0;
    const B = {
      get code() { const k = io.get(); return k && k.code; }, get at() { const k = io.get(); return k && k.at; }, failed: false, onchange: null,
      load: async (code) => { const r = await io.call('cc_prof_load', { p_code: code }); return r && r[0] || null; },
      async create() { const code = newCode(), d = io.collect(); await io.call('cc_prof_save', { p_code: code, p_data: d, p_version: 0 }); io.set({ code, v: 1, at: Date.now(), sig: sign(d) }); return code; },
      // relie ce téléphone à une sauvegarde : son identité et ses réglages l'emportent, le reste s'additionne
      adopt(code, r) { const m = merge(io.collect(), r.data); m.pid = r.data.pid || m.pid; m.key = r.data.key || m.key; m.prefs = obj(r.data.prefs); m.pt = +r.data.pt || 0; io.apply(m); io.set({ code, v: r.version, at: 0, sig: '' }); },
      stop() { clearTimeout(t); io.set(null); },
      async erase() { await io.call('cc_prof_delete', { p_code: B.code }); B.stop(); },
      later() { if (!B.code) return; clearTimeout(t); t = setTimeout(() => B.sync(), 4000); },
      // pull : va aussi chercher ce que l'autre téléphone a pu ajouter
      sync(pull) { if (busy) { again = true; return busy; } busy = run(pull).then(() => { B.failed = false; }, () => { B.failed = true; }).then(() => { busy = null; if (B.onchange) B.onchange(); if (again) { again = false; B.later(); } }); return busy; }
    };
    async function run(pull) {
      for (let turn = 0; turn < 3; turn++) {
        const k = io.get(); if (!k) return;
        if (!pull && !turn && sign(io.collect()) === k.sig) return;
        const r = await B.load(k.code); const now = io.get(); if (!now || now.code !== k.code) return;
        if (!r) { B.stop(); if (io.gone) io.gone(); return; }   // effacée depuis l'autre téléphone
        const mine = io.collect(), m = merge(mine, r.data), s = sign(m); if (s !== sign(mine)) io.apply(m);
        let v = r.version; if (s !== sign(r.data)) v = await io.call('cc_prof_save', { p_code: k.code, p_data: m, p_version: r.version });
        if (v === -1) continue;   // l'autre téléphone vient d'écrire : on reprend
        const z = io.get(); if (z && z.code === k.code) io.set({ code: k.code, v, at: Date.now(), sig: s }); return;
      }
      throw new Error('occupé');
    }
    return B;
  }
  const API = { merge, sign, newCode, clean, valid, pretty, link };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Backup = API;
})(this);
