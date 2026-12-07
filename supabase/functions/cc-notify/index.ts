// Chiffres Croisés — envoie les notifications push d'une partie en ligne.
// Appelée par le navigateur après chaque coup ; ne fait rien si la version a déjà été notifiée.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });

let vapidReady = false;
async function initVapid() {
  if (vapidReady) return;
  const { data, error } = await db.rpc("cc_vapid");
  if (error || !data?.length) throw new Error("clés VAPID introuvables");
  webpush.setVapidDetails("mailto:sijocha@users.noreply.github.com", data[0].public_key, data[0].private_key);
  vapidReady = true;
}

type Msg = { pid: string; title: string; body: string };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ ok: false }, 405);
  try {
    const { code: raw, kind } = await req.json();
    const code = String(raw || "").toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) return json({ ok: false, error: "code" }, 400);

    const { data: g } = await db.from("cc_games").select("state, version, notified_version").eq("code", code).maybeSingle();
    if (!g || g.version <= g.notified_version) return json({ ok: true, skipped: true });
    // on « réserve » cette version : deux appels simultanés n'envoient qu'une fois
    const { data: claimed } = await db.from("cc_games").update({ notified_version: g.version })
      .eq("code", code).lt("notified_version", g.version).select("code");
    if (!claimed?.length) return json({ ok: true, skipped: true });

    const st = g.state || {};
    const players: { id: string; name: string }[] = st.players || [];
    const msgs: Msg[] = [];
    if (st.status === "lobby") {
      if (kind !== "join" || players.length < 2) return json({ ok: true, skipped: true });
      const nw = players[players.length - 1];
      for (const p of players) if (p.id !== nw.id) msgs.push({ pid: p.id, title: "Chiffres Croisés", body: `${nw.name} a rejoint votre salon (${code}).` });
    } else if (st.status === "playing" && !st.lastMove) {
      const cur = players[st.turn];
      for (const p of players) if (p.id !== st.host) {
        msgs.push({ pid: p.id, title: "La partie commence !", body: p.id === cur?.id ? "C’est à vous de jouer." : `Au tour de ${cur?.name}.` });
      }
    } else if (st.lastMove) {
      const lm = st.lastMove;
      const who = players[lm.p];
      if (!who) return json({ ok: true, skipped: true });
      const what = lm.kind === "play" ? `${who.name} a joué : +${lm.score} pts`
        : lm.kind === "exchange" ? `${who.name} a échangé des jetons` : `${who.name} a passé son tour`;
      const winners = (st.winners || []).map((i: number) => players[i]?.name).filter(Boolean).join(" & ");
      players.forEach((p, i) => {
        if (i === lm.p) return;
        if (st.status === "over") msgs.push({ pid: p.id, title: "Partie terminée", body: `${what}. ${winners} gagne${(st.winners || []).length > 1 ? "nt" : ""} !` });
        else if (i === st.turn) msgs.push({ pid: p.id, title: "À vous de jouer !", body: `${what}. C’est votre tour.` });
        else msgs.push({ pid: p.id, title: "Chiffres Croisés", body: `${what}.` });
      });
    }
    if (!msgs.length) return json({ ok: true, sent: 0 });

    await initVapid();
    const { data: subs } = await db.from("cc_push_subs").select("endpoint, pid, sub").in("pid", msgs.map((m) => m.pid));
    let sent = 0;
    await Promise.all((subs || []).map(async (s) => {
      const m = msgs.find((x) => x.pid === s.pid)!;
      try {
        await webpush.sendNotification(s.sub, JSON.stringify({ title: m.title, body: m.body, code, tag: "cc-" + code }), { TTL: 86400, urgency: "high" });
        sent++;
      } catch (e) {
        const sc = (e as { statusCode?: number }).statusCode;
        if (sc === 404 || sc === 410) await db.from("cc_push_subs").delete().eq("endpoint", s.endpoint);
      }
    }));
    return json({ ok: true, sent });
  } catch (e) {
    return json({ ok: false, error: String(e) }, 500);
  }
});
