/* Somme Toute — couche réseau (Supabase : fonctions RPC + diffusion temps réel) */
(function () {
  'use strict';
  const SUPABASE_URL = 'https://veldrmvackjqcwqfxlif.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_9_yaHYN_EhOCNmy6fYA6jA_8LCMISRA';

  const VAPID_PUBLIC = 'BDXydBr3yIzNShRCay_Q4Bvu39qkyzZFIleyPKj1OSJOjcXnUyzPJ8c9dqFckwmF6LuI8pXolRUK0_kPOSQ0QKo';
  const Net = {
    vapidPublic: VAPID_PUBLIC,
    sb: null, channel: null, live: false, pollTimer: null, code: null, version: 0, onState: null,

    available() { return !!(window.supabase && window.supabase.createClient); },

    init() {
      if (this.sb) return this.sb;
      if (!this.available()) throw new Error('Connexion au serveur impossible (bibliothèque non chargée).');
      this.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false },
        realtime: { params: { eventsPerSecond: 10 } }
      });
      return this.sb;
    },

    async create(state) {
      this.init();
      for (let k = 0; k < 6; k++) {
        const code = window.CC.uid(5);
        const { error } = await this.sb.rpc('cc_create', { p_code: code, p_state: state });
        if (!error) return { code, version: 1 };
        if (!/duplicate|unique/i.test(error.message)) throw new Error(error.message);
      }
      throw new Error('Impossible de créer la partie, réessayez.');
    },

    async get(code) {
      this.init();
      const { data, error } = await this.sb.rpc('cc_get', { p_code: code });
      if (error) throw new Error(error.message);
      if (!data || !data.length) return null;
      return { state: data[0].state, version: data[0].version };
    },

    async update(code, state, version) {
      this.init();
      const { data, error } = await this.sb.rpc('cc_update', { p_code: code, p_state: state, p_version: version });
      if (error) throw new Error(error.message);
      return data; // nouvelle version, ou -1 si quelqu'un a joué entre-temps
    },

    // Abonnement : diffusion instantanée + relève périodique de sécurité
    watch(code, version, onState) {
      this.stop();
      this.init();
      this.code = code; this.version = version; this.onState = onState;
      const ch = this.sb.channel('cc-' + code, { config: { broadcast: { self: false } } });
      // réactions emoji : messages éphémères, non enregistrés
      ch.on('broadcast', { event: 'react' }, (msg) => { if (this.onReact && msg && msg.payload) this.onReact(msg.payload); });
      // jetons en cours de pose, pour l'écran de télé : éphémères aussi
      ch.on('broadcast', { event: 'live' }, (msg) => { if (this.onLive && msg && msg.payload) this.onLive(msg.payload); });
      ch.on('broadcast', { event: 'live?' }, () => { if (this.onLiveAsk) this.onLiveAsk(); });
      ch.on('broadcast', { event: 'chat' }, () => { if (this.onChat) this.onChat(); });
      ch.on('broadcast', { event: 'v' }, (msg) => {
        const v = msg && msg.payload && msg.payload.v;
        if (!v || v > this.version) this.refresh();
      });
      ch.subscribe((status) => { this.live = status === 'SUBSCRIBED'; if (this.live && this.onJoined) this.onJoined(); });
      this.channel = ch;
      const tick = async () => {
        await this.refresh();
        this.pollTimer = setTimeout(tick, this.live ? 6000 : 2500);
      };
      this.pollTimer = setTimeout(tick, 2500);
      document.addEventListener('visibilitychange', this._vis = () => { if (!document.hidden) this.refresh(); });
    },

    async refresh() {
      if (!this.code) return;
      if (this.onTick) this.onTick();
      try {
        const g = await this.get(this.code);
        if (g && g.version > this.version) {
          this.version = g.version;
          this.onState && this.onState(g.state, g.version);
        }
      } catch (e) { /* réseau instable : on réessaiera */ }
    },

    // Écrit un nouvel état puis prévient les autres joueurs
    async push(state) {
      const v = await this.update(this.code, state, this.version);
      if (v === -1) { await this.refresh(); return false; }
      this.version = v;
      if (this.channel) this.channel.send({ type: 'broadcast', event: 'v', payload: { v } });
      this.notifyServer(this.code);
      return true;
    },

    // Demande au serveur d'envoyer les notifications push (sans attendre la réponse)
    notifyServer(code, kind) {
      try {
        fetch(SUPABASE_URL + '/functions/v1/cc-notify', {
          method: 'POST', keepalive: true,
          headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
          body: JSON.stringify({ code, kind: kind || 'move' })
        }).catch(() => {});
      } catch (e) {}
    },
    async subscribePush(pid, sub) {
      this.init();
      const { error } = await this.sb.rpc('cc_push_subscribe', { p_pid: pid, p_sub: sub });
      if (error) throw new Error(error.message);
    },
    async unsubscribePush(endpoint) {
      this.init();
      await this.sb.rpc('cc_push_unsubscribe', { p_endpoint: endpoint });
    },
    // résumé de plusieurs parties pour l'accueil
    async list(codes) {
      this.init();
      if (!codes.length) return [];
      const { data, error } = await this.sb.rpc('cc_list', { p_codes: codes });
      if (error) throw new Error(error.message);
      return data || [];
    },

    // ---- chat de la partie (effacé côté serveur à la fin de la partie) ----
    async chatSend(code, pid, msg) {
      this.init();
      const { data, error } = await this.sb.rpc('cc_chat_send', { p_code: code, p_pid: pid, p_msg: msg });
      if (error) throw new Error(error.message);
      if (this.channel) this.channel.send({ type: 'broadcast', event: 'chat', payload: { id: data } });
      return data;
    },
    async chatList(code, after) {
      this.init();
      const { data, error } = await this.sb.rpc('cc_chat_list', { p_code: code, p_after: after || 0 });
      if (error) throw new Error(error.message);
      return data || [];
    },
    sendLive(payload) { if (this.channel && this.live) { this.channel.send({ type: 'broadcast', event: payload ? 'live' : 'live?', payload: payload || {} }); return true; } return false; },
    react(payload) { if (this.channel) this.channel.send({ type: 'broadcast', event: 'react', payload }); return !!(this.channel && this.live); },

    stop() {
      if (this.pollTimer) clearTimeout(this.pollTimer);
      this.pollTimer = null;
      if (this.channel && this.sb) this.sb.removeChannel(this.channel);
      this.channel = null; this.live = false; this.code = null;
      if (this._vis) document.removeEventListener('visibilitychange', this._vis);
    }
  };
  window.Net = Net;
})();
