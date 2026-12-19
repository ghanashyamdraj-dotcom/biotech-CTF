-- Persistent fullscreen and competition-window incident records.
create table if not exists public.competition_incidents (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  session_id uuid not null references public.team_sessions(id) on delete cascade,
  category text not null check (category in ('fullscreen_exit', 'tab_hidden', 'window_blur', 'viewport_resize_suspected')),
  route text not null default '/',
  signals jsonb not null default '[]'::jsonb,
  occurred_at timestamptz not null default now(),
  recovered_at timestamptz,
  recovery_route text
);
create index if not exists competition_incidents_team_time_idx on public.competition_incidents(team_id, occurred_at desc);
create index if not exists competition_incidents_session_time_idx on public.competition_incidents(session_id, occurred_at desc);
alter table public.competition_incidents enable row level security;
revoke all on table public.competition_incidents from anon, authenticated;
