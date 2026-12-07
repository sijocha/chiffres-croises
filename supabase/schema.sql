-- Chiffres Croisés : stockage des parties en ligne (projet Supabase « moire »)
-- Aucune lecture directe de la table : tout passe par trois fonctions.
create table if not exists public.cc_games (
  code text primary key check (code ~ '^[A-Z0-9]{4,8}$'),
  state jsonb not null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.cc_games enable row level security;
revoke all on public.cc_games from anon, authenticated;
-- cc_create(code, état)  : crée la partie (et purge celles inactives depuis 14 jours)
-- cc_get(code)           : renvoie l'état et sa version
-- cc_update(code, état, version) : écrit si la version correspond, sinon renvoie -1

-- Notifications push et liste des parties (décembre 2026)
-- cc_games.notified_version : dernière version notifiée (évite les doublons)
-- cc_push_subs(endpoint, pid, sub) : abonnements push des appareils, sans accès direct
-- cc_push_subscribe(pid, sub) / cc_push_unsubscribe(endpoint) : gestion des abonnements
-- cc_list(codes[]) : résumé de 30 parties max pour l'accueil
-- cc_vapid() : clés VAPID lues dans le coffre (vault), réservée au rôle service
-- Fonction serveur : supabase/functions/cc-notify (envoi des notifications Web Push)
