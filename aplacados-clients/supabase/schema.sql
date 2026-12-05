-- APLACADOS CLIENTS : base de données (à coller une seule fois dans Supabase › SQL Editor › Run)

create extension if not exists pgcrypto;

-- Clients
create table if not exists public.clients (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users(id) on delete cascade,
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
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  client_id   uuid not null references public.clients(id) on delete cascade,
  type        text not null default 'note'
              check (type in ('note', 'appel', 'whatsapp', 'rdv', 'email', 'relance', 'systeme')),
  contenu     text not null default '',
  date        timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists clients_user_idx on public.clients(user_id);
create index if not exists clients_relance_idx on public.clients(user_id, prochaine_relance);
create index if not exists activites_client_idx on public.activites(client_id, date desc);
create index if not exists activites_user_idx on public.activites(user_id, date desc);

-- Date de modification automatique
create or replace function public.maj_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists clients_maj on public.clients;
create trigger clients_maj before update on public.clients for each row execute function public.maj_updated_at();
drop trigger if exists activites_maj on public.activites;
create trigger activites_maj before update on public.activites for each row execute function public.maj_updated_at();

-- Sécurité : chaque utilisateur ne voit et ne modifie QUE ses propres données
alter table public.clients enable row level security;
alter table public.activites enable row level security;

drop policy if exists "clients: propriétaire" on public.clients;
create policy "clients: propriétaire" on public.clients for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "activites: propriétaire" on public.activites;
create policy "activites: propriétaire" on public.activites for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.clients c where c.id = client_id and c.user_id = auth.uid()));

-- Synchronisation en temps réel entre appareils
do $$ begin
  begin alter publication supabase_realtime add table public.clients; exception when others then null; end;
  begin alter publication supabase_realtime add table public.activites; exception when others then null; end;
end $$;
