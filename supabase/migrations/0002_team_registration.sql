-- Self-service team registration and database-backed single-browser sessions.
-- Legacy code columns remain nullable for an orderly local migration; no new code is generated or exposed.
alter table public.teams alter column code drop not null;
alter table public.teams add column if not exists normalized_name text;
update public.teams set normalized_name = lower(regexp_replace(btrim(name), '\\s+', ' ', 'g')) where normalized_name is null;
-- Existing organizer-created rows may be migrated lazily; new registrations always provide this value.
create unique index if not exists teams_normalized_name_key on public.teams (normalized_name);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  normalized_full_name text not null,
  usn text not null check (length(btrim(usn)) between 2 and 64),
  normalized_usn text not null,
  is_leader boolean not null default false,
  identity_review boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists team_members_normalized_usn_key on public.team_members(normalized_usn);
create unique index if not exists team_members_one_leader_key on public.team_members(team_id) where is_leader;
create index if not exists team_members_team_idx on public.team_members(team_id);

create table if not exists public.team_sessions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null unique references public.teams(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists team_sessions_token_idx on public.team_sessions(token_hash);

create table if not exists public.team_session_audit (
  id bigint generated always as identity primary key,
  team_id uuid not null references public.teams(id) on delete cascade,
  action text not null check (action in ('force_logout', 'logout', 'expired', 'reset')),
  created_at timestamptz not null default now()
);

alter table public.team_members enable row level security;
alter table public.team_sessions enable row level security;
alter table public.team_session_audit enable row level security;
revoke all on table public.team_members, public.team_sessions, public.team_session_audit from anon, authenticated;

create or replace function public.register_team(
  p_name text,
  p_members jsonb,
  p_token_hash text,
  p_expires_at timestamptz
) returns uuid
language plpgsql set search_path = public as $$
declare
  v_team_id uuid;
  v_name text;
  v_norm_name text;
  v_count int;
  v_member jsonb;
  v_full text;
  v_usn text;
  v_norm_full text;
  v_norm_usn text;
begin
  v_name := regexp_replace(btrim(coalesce(p_name, '')), '\\s+', ' ', 'g');
  v_norm_name := lower(v_name);
  v_count := jsonb_array_length(coalesce(p_members, '[]'::jsonb));
  if length(v_name) < 2 or length(v_name) > 80 then raise exception 'Team name must be between 2 and 80 characters' using errcode = '22023'; end if;
  if v_count < 2 or v_count > 4 then raise exception 'A team must have between 2 and 4 members' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('team-registration', 0));
  if exists (select 1 from teams where normalized_name = v_norm_name) then raise unique_violation using message = 'That team name is already registered.'; end if;
  insert into teams(name, normalized_name, code, members) values (v_name, v_norm_name, null, '{}') returning id into v_team_id;
  for v_member in select * from jsonb_array_elements(p_members) loop
    v_full := regexp_replace(btrim(coalesce(v_member->>'fullName', '')), '\\s+', ' ', 'g');
    v_usn := regexp_replace(btrim(coalesce(v_member->>'usn', '')), '\\s+', ' ', 'g');
    v_norm_full := lower(v_full);
    v_norm_usn := lower(v_usn);
    if length(v_full) < 2 or length(v_full) > 120 or length(v_usn) < 2 or length(v_usn) > 64 then raise exception 'Every member needs a valid full name and USN' using errcode = '22023'; end if;
    if exists (select 1 from team_members where normalized_usn = v_norm_usn) then raise unique_violation using message = 'That USN is already registered to a team.'; end if;
    insert into team_members(team_id, full_name, normalized_full_name, usn, normalized_usn, is_leader, identity_review)
      values (v_team_id, v_full, v_norm_full, v_usn, v_norm_usn, (v_member->>'isLeader')::boolean, exists (select 1 from team_members where normalized_full_name = v_norm_full and normalized_usn <> v_norm_usn));
  end loop;
  insert into team_sessions(team_id, token_hash, expires_at) values (v_team_id, p_token_hash, p_expires_at);
  update teams set members = (select array_agg(full_name order by created_at) from team_members where team_id = v_team_id) where id = v_team_id;
  return v_team_id;
exception when unique_violation then
  raise;
end;
$$;

create or replace function public.revoke_team_session(p_team_id uuid, p_action text default 'force_logout') returns void
language plpgsql set search_path = public as $$
begin
  update team_sessions set revoked_at = now(), expires_at = now() where team_id = p_team_id and revoked_at is null;
  insert into team_session_audit(team_id, action) values (p_team_id, p_action);
end;
$$;

revoke all on function public.register_team(text,jsonb,text,timestamptz) from public, anon, authenticated;
revoke all on function public.revoke_team_session(uuid,text) from public, anon, authenticated;
grant execute on function public.register_team(text,jsonb,text,timestamptz) to service_role;
grant execute on function public.revoke_team_session(uuid,text) to service_role;
