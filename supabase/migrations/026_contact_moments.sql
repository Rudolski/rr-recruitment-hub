-- 026: contactmomenten en "laatste contact"
--
-- Deze tabel, kolommen en trigger zijn eerder rechtstreeks in Supabase
-- aangemaakt (Outlook-synchronisatie). Deze migratie legt die stand vast
-- in de repo. Idempotent: op de huidige database verandert er niets.

alter table clients add column if not exists last_contact_at timestamptz;
alter table contacts add column if not exists last_contact_at timestamptz;

create table if not exists contact_moments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id),
  client_id uuid references clients(id) on delete cascade,
  contact_id uuid references contacts(id) on delete cascade,
  kind text not null default 'mail'
    check (kind in ('mail_in', 'mail_uit', 'gesprek', 'telefoon', 'teams', 'linkedin', 'overig')),
  occurred_at timestamptz not null,
  subject text,
  source text not null default 'handmatig'
    check (source in ('outlook', 'handmatig')),
  external_id text,
  created_at timestamptz not null default now(),
  unique (organization_id, external_id, contact_id)
);

create index if not exists contact_moments_client_idx
  on contact_moments(client_id, occurred_at desc);
create index if not exists contact_moments_contact_idx
  on contact_moments(contact_id, occurred_at desc);

alter table contact_moments enable row level security;

drop policy if exists "organisatie toegang contact_moments" on contact_moments;
create policy "organisatie toegang contact_moments"
  on contact_moments for all
  using (is_org_member(organization_id))
  with check (is_org_member(organization_id));

grant select, insert, update, delete on contact_moments to authenticated, service_role;

-- Houdt last_contact_at bij op contactpersoon en klant bij elk nieuw moment.
create or replace function update_last_contact()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
begin
  if new.contact_id is not null then
    update contacts
      set last_contact_at = greatest(coalesce(last_contact_at, '-infinity'), new.occurred_at)
      where id = new.contact_id;
  end if;
  if new.client_id is not null then
    update clients
      set last_contact_at = greatest(coalesce(last_contact_at, '-infinity'), new.occurred_at)
      where id = new.client_id;
  end if;
  return new;
end $$;

drop trigger if exists contact_moments_last_contact on contact_moments;
create trigger contact_moments_last_contact
  after insert on contact_moments
  for each row execute function update_last_contact();
