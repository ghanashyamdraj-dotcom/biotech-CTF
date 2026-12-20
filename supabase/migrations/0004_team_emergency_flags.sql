-- Persistent emergency flags for teams that triggered security incidents.
create table if not exists public.team_emergency_flags (
  team_id uuid primary key references public.teams(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  cleared_at timestamptz,
  cleared_by_admin_id text
);

create index if not exists team_emergency_flags_active_idx on public.team_emergency_flags(is_active) where is_active = true;

alter table public.team_emergency_flags enable row level security;
revoke all on table public.team_emergency_flags from anon, authenticated;
