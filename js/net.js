/* Chiffres Croisés — couche réseau (Supabase : fonctions RPC + diffusion temps réel) */
(function () {
  'use strict';
  const SUPABASE_URL = 'https://ixxteftuevkhoymzztez.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_rEZ5RrlD3W3jJ1I5X4UI8Q_oFXHmBLh';

  const Net = {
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
      ch.on('broadcast', { event: 'v' }, (msg) => {
        const v = msg && msg.payload && msg.payload.v;
        if (!v || v > this.version) this.refresh();
      });
      ch.subscribe((status) => { this.live = status === 'SUBSCRIBED'; });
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
      return true;
    },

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
