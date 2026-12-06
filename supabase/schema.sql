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
