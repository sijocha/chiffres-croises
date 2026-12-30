// Somme Toute — classement du Défi du jour et du Défi de la semaine (jour « S » + date du lundi).
// Le téléphone envoie ses coups, jamais son score : le serveur refait le tirage du jour, rejoue la partie
// avec le moteur du jeu et enregistre le résultat qu'il a lui-même calculé.
// Le moteur est figé sur une version précise du dépôt : à redéployer si les règles du défi changent.
import "https://cdn.jsdelivr.net/gh/sijocha/chiffres-croises@29c7a01c95cf0d99e0041b601e3dfb3d7e4f43d4/js/engine.js";
import { createClient } from "npm:@supabase/supabase-js@2";

// deno-lint-ignore no-explicit-any
const CC = (globalThis as any).CC;
const SECRET = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const db = createClient(Deno.env.get("SUPABASE_URL")!, SECRET, { auth: { persistSession: false } });
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
const no = (why: string) => json({ ok: false, why }, 400);
const int = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;

// adresse brouillée, propre à chaque jour : sert seulement à limiter les envois en série
async function blur(ip: string, day: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(day + "|" + ip));
  return [...new Uint8Array(s)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// pseudos refusés : on enlève accents, chiffres déguisés et répétitions avant de comparer
const STEMS = ["salope", "encule", "conard", "conase", "putain", "hitler", "bougnoul", "youpin", "pedofil", "pedophil", "fuck", "bitch", "porn", "batard"];
const WORDS = ["pute", "putes", "nique", "niquer", "niquetamere", "ntm", "fdp", "bite", "con", "cul", "pd", "pede", "merde", "nazi", "negro", "negre", "viol", "violeur", "cunt", "nigger", "niger", "niga", "couille", "couilles"];
function rude(name: string) {
  const flat = name.normalize("NFD").toLowerCase().replace(/[01345789@$!|]/g, (c) => ({ "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "9": "g", "@": "a", "$": "s", "!": "i", "|": "i" }[c]!)).replace(/[^a-z ]/g, "");
  const one = (x: string) => x.replace(/(.)\1+/g, "$1"), joined = one(flat.replace(/ /g, ""));
  return STEMS.some((w) => joined.includes(w)) || [joined, ...flat.split(" ").map(one)].some((x) => WORDS.some((w) => one(w) === x));
}

// un coup : { p: [[identifiant du jeton, case], …] }, { x: [identifiants échangés] } ou { s: 1 } (passer)
// deno-lint-ignore no-explicit-any
function replay(day: string, mv: any[]) {
  let st = CC.newDaily(day, { name: "Joueur" });
  const pts: number[] = [];
  for (const m of mv) {
    if (st.status !== "playing" || !m || typeof m !== "object") return null;
    let r;
    if (Array.isArray(m.p)) {
      if (!m.p.length || m.p.length > 6 || !m.p.every((x: unknown) => Array.isArray(x) && int(x[0], 5000) && int(x[1], st.size * st.size) && (x[2] === undefined || int(x[2], 21)))) return null;
      r = CC.play(st, 0, m.p.map((x: number[]) => ({ id: x[0], i: x[1], v: x[2] })));
    } else if (Array.isArray(m.x)) {
      const have = new Set(st.players[0].rack.map((t: { id: number }) => t.id));
      if (new Set(m.x).size !== m.x.length || !m.x.every((id: unknown) => have.has(id as number))) return null;
      r = CC.exchange(st, 0, m.x);
    } else if (m.s === 1) r = CC.pass(st, 0);
    else return null;
    if (!r.ok) return null;
    pts.push(r.state.players[0].score - st.players[0].score);
    st = r.state;
  }
  return st.status === "over" ? { score: st.players[0].score as number, pts } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);
  try {
    const text = await req.text();
    if (text.length > 4000) return no("taille");
    const b = JSON.parse(text);
    if (!/^S?\d{4}-\d\d-\d\d$/.test(b.day || "")) return no("jour");
    const week = b.day[0] === "S";
    // le jour (ou la semaine) doit avoir commencé quelque part sur Terre, et être fini depuis moins d'un jour et demi
    const t = Date.parse(b.day.slice(-10) + "T00:00:00Z"), H = 36e5, now = Date.now();
    if (week && new Date(t).getUTCDay() !== 1) return no("jour");
    if (!(now >= t - 14 * H && now <= t + ((week ? 7 : 1) * 24 + 12 + 36) * H)) return no("jour");
    if (!/^[A-Z0-9]{6,16}$/.test(b.pid || "") || !/^[A-Z0-9]{20,40}$/.test(b.key || "")) return no("joueur");
    const name = String(b.name || "").replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "").trim().slice(0, 16);
    if (!name || rude(name)) return no("pseudo");
    const color = CC.PLAYER_COLORS.includes(b.color) ? b.color : CC.PLAYER_COLORS[0];
    const symbol = CC.SYMBOLS.includes(b.symbol) ? b.symbol : CC.SYMBOLS[0];
    if (!Array.isArray(b.mv) || b.mv.length !== CC.dailyInfo(b.day).turns) return no("coups");
    const res = replay(b.day, b.mv);
    if (!res) return no("coups");
    const ip = await blur((req.headers.get("x-forwarded-for") || "").split(",")[0].trim(), b.day);
    const { data, error } = await db.rpc("cc_daily_add", { p_day: b.day, p_pid: b.pid, p_key: b.key, p_score: res.score, p_pts: res.pts, p_name: name, p_color: color, p_symbol: symbol, p_ip: ip });
    if (error) throw new Error(error.message);
    if (data === "ok" || data === "deja") return json({ ok: true, state: data, score: res.score });
    return no(data);
  } catch (e) {
    console.error(e);
    return json({ ok: false, why: "erreur" }, 500);
  }
});
