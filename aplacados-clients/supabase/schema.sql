-- APLACADOS CLIENTS : base de données (à coller une seule fois dans Supabase › SQL Editor › Run)
-- Version SANS mot de passe : l'application accède à la base avec la clé « anon public ».
-- ⚠️ Toute personne qui possède l'adresse ET la clé du projet peut lire et modifier les données : ne les partagez pas.

create extension if not exists pgcrypto;

-- Clients
create table if not exists public.clients (
  id                 uuid primary key default gen_random_uuid(),
  nom                text not null check (length(trim(nom)) > 0),
  societe            text not null default '',
  telephone          text not null default '',
  whatsapp           text not null default '',
  email              text not null default '',
  ville              text not null default '',
  type_projet        text not null default '',
  statut             text not null default 'Nouveau'
                     check (statut in ('Nouveau', 'Intéressé', 'En discussion', 'Client gagné', 'Perdu')),
  date_ajout         timestamptz not null default now(),
  dernier_contact    timestamptz,
  prochaine_relance  timestamptz,
  relance_note       text not null default '',
  updated_at         timestamptz not null default now()
);

-- Notes personnelles et historique des contacts (appel, WhatsApp, rendez-vous, e-mail, note, relance, système)
create table if not exists public.activites (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients(id) on delete cascade,
  type        text not null default 'note'
              check (type in ('note', 'appel', 'whatsapp', 'rdv', 'email', 'relance', 'systeme')),
  contenu     text not null default '',
  date        timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists clients_relance_idx on public.clients(prochaine_relance);
create index if not exists activites_client_idx on public.activites(client_id, date desc);
create index if not exists activites_date_idx on public.activites(date desc);

-- Date de modification automatique
create or replace function public.maj_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists clients_maj on public.clients;
create trigger clients_maj before update on public.clients for each row execute function public.maj_updated_at();
drop trigger if exists activites_maj on public.activites;
create trigger activites_maj before update on public.activites for each row execute function public.maj_updated_at();

-- Accès : l'application (clé anon) peut lire et écrire ; rien d'autre n'est exposé
alter table public.clients enable row level security;
alter table public.activites enable row level security;

drop policy if exists "clients: application" on public.clients;
create policy "clients: application" on public.clients for all to anon, authenticated using (true) with check (true);
drop policy if exists "activites: application" on public.activites;
create policy "activites: application" on public.activites for all to anon, authenticated using (true) with check (true);
grant select, insert, update, delete on public.clients, public.activites to anon, authenticated;

-- Synchronisation en temps réel entre appareils
do $$ begin
  begin alter publication supabase_realtime add table public.clients; exception when others then null; end;
  begin alter publication supabase_realtime add table public.activites; exception when others then null; end;
end $$;
