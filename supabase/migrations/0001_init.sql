-- ============================================================================
--  Biotech CTF - "Breach at Lab 7"  |  database schema
-- ============================================================================
--  HOW TO RUN: Supabase dashboard -> SQL Editor -> New query -> paste this whole
--  file -> Run.  (Or `supabase db push` if you use the Supabase CLI.)
--  It is safe to run more than once - it never deletes data.
--
--  SECURITY MODEL
--   * The browser never talks to Supabase. Only our Next.js server does, using the
--     service-role key (which bypasses Row Level Security).
--   * RLS is switched ON for every table and there are NO policies, so the public
--     anon / authenticated keys can neither read nor write anything.
--   * The game rules that must never be raced (cooldown, attempt limit, solve once,
--     hints one level at a time) live in SQL functions below that take a lock per
--     team + challenge, so ten parallel requests cannot cheat them.
-- ============================================================================

-- ---------------------------------------------------------------- tables ----

create table if not exists public.teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  code        text not null unique,
  members     text[] not null default '{}',
  created_at  timestamptz not null default now()
);

-- exactly one row (id = 1): the live state of the event
create table if not exists public.event_state (
  id                int primary key default 1 check (id = 1),
  status            text not null default 'not_started'
                      check (status in ('not_started', 'running', 'paused', 'ended')),
  started_at        timestamptz,
  duration_sec      int not null default 1800 check (duration_sec > 0),
  paused_at         timestamptz,          -- set while paused (and when ended): the clock is stopped at this moment
  total_paused_sec  int not null default 0 check (total_paused_sec >= 0),
  freeze_minutes    int not null default 5 check (freeze_minutes >= 0),
  ended_at          timestamptz
);
insert into public.event_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.hint_unlocks (
  team_id       uuid not null references public.teams (id) on delete cascade,
  challenge_id  text not null,
  level         int  not null check (level between 1 and 3),
  unlocked_at   timestamptz not null default now(),
  primary key (team_id, challenge_id, level)      -- = unique(team_id, challenge_id, level)
);

create table if not exists public.submissions (
  id            bigint generated always as identity primary key,
  team_id       uuid not null references public.teams (id) on delete cascade,
  challenge_id  text not null,
  raw_value     text not null,
  correct       boolean not null,
  created_at    timestamptz not null default now()
);
create index if not exists submissions_team_challenge_idx on public.submissions (team_id, challenge_id, created_at);
create index if not exists submissions_created_idx        on public.submissions (created_at desc);

create table if not exists public.solves (
  team_id         uuid not null references public.teams (id) on delete cascade,
  challenge_id    text not null,
  base_points     int  not null,
  hint_level      int  not null check (hint_level between 0 and 3),
  points_awarded  int  not null check (points_awarded >= 0),
  solved_at       timestamptz not null default now(),
  elapsed_sec     int  not null default 0,        -- seconds of event time at the moment of the solve (used by the leaderboard freeze)
  primary key (team_id, challenge_id)             -- = unique(team_id, challenge_id): a challenge is solved once per team
);

-- soft signals only (tab switches / window blur). Never used to penalise automatically.
create table if not exists public.focus_events (
  id          bigint generated always as identity primary key,
  team_id     uuid not null references public.teams (id) on delete cascade,
  type        text not null check (type in ('blur', 'hidden')),
  created_at  timestamptz not null default now()
);
create index if not exists focus_events_team_idx on public.focus_events (team_id, created_at desc);

-- manual point corrections by the organizer; the reason is mandatory and kept as the audit log
create table if not exists public.point_adjustments (
  id           bigint generated always as identity primary key,
  team_id      uuid not null references public.teams (id) on delete cascade,
  delta        int  not null check (delta <> 0),
  reason       text not null check (length(btrim(reason)) > 0),
  elapsed_sec  int  not null default 0,
  created_at   timestamptz not null default now()
);

-- failed logins, for the per-IP rate limit
create table if not exists public.login_attempts (
  id          bigint generated always as identity primary key,
  ip          text not null,
  kind        text not null,                      -- 'team' or 'admin'
  created_at  timestamptz not null default now()
);
create index if not exists login_attempts_idx on public.login_attempts (ip, kind, created_at desc);

-- ------------------------------------------------------- row level security ----

alter table public.teams             enable row level security;
alter table public.event_state       enable row level security;
alter table public.hint_unlocks      enable row level security;
alter table public.submissions       enable row level security;
alter table public.solves            enable row level security;
alter table public.focus_events      enable row level security;
alter table public.point_adjustments enable row level security;
alter table public.login_attempts    enable row level security;
-- (deliberately no "create policy" anywhere)

-- belt and braces: even if someone adds a policy later, the public roles get no table privileges
revoke all on table
  public.teams, public.event_state, public.hint_unlocks, public.submissions,
  public.solves, public.focus_events, public.point_adjustments, public.login_attempts
from anon, authenticated;

-- ------------------------------------------------------------- functions ----

-- Record an answer attempt. The server has already decided whether the text is correct (p_correct);
-- this function enforces everything that must be atomic:
--   already solved -> cooldown after a wrong answer -> attempt limit -> log it -> award points once.
-- p_percents is the hint table [100,85,50,10]; the level at solve time = highest hint unlocked.
create or replace function public.submit_answer(
  p_team          uuid,
  p_challenge     text,
  p_raw           text,
  p_correct       boolean,
  p_base_points   int,
  p_percents      int[],
  p_elapsed_sec   int,
  p_cooldown_sec  int,
  p_max_wrong     int,
  p_now           timestamptz default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_now         timestamptz;
  v_wrong       int;
  v_last_wrong  timestamptz;
  v_wait_ms     int;
  v_level       int;
  v_points      int;
begin
  -- one request at a time per team + challenge: parallel submissions queue up behind this lock
  perform pg_advisory_xact_lock(hashtextextended(p_team::text || ':' || p_challenge, 0));
  v_now := coalesce(p_now, clock_timestamp());

  if exists (select 1 from solves s where s.team_id = p_team and s.challenge_id = p_challenge) then
    return jsonb_build_object('status', 'already_solved');
  end if;

  select count(*), max(sub.created_at)
    into v_wrong, v_last_wrong
    from submissions sub
   where sub.team_id = p_team and sub.challenge_id = p_challenge and not sub.correct;

  if v_wrong >= p_max_wrong then
    return jsonb_build_object('status', 'locked', 'wrong', v_wrong, 'attempts_left', 0);
  end if;

  if v_last_wrong is not null then
    v_wait_ms := ceil(extract(epoch from (v_last_wrong + make_interval(secs => p_cooldown_sec) - v_now)) * 1000)::int;
    if v_wait_ms > 0 then
      -- blocked requests are neither logged nor counted, so they cannot extend the cooldown or burn attempts
      return jsonb_build_object('status', 'cooldown', 'retry_in_ms', v_wait_ms,
                                'wrong', v_wrong, 'attempts_left', p_max_wrong - v_wrong);
    end if;
  end if;

  insert into submissions (team_id, challenge_id, raw_value, correct, created_at)
  values (p_team, p_challenge, p_raw, p_correct, v_now);

  if not p_correct then
    return jsonb_build_object('status', 'wrong', 'wrong', v_wrong + 1,
                              'attempts_left', p_max_wrong - (v_wrong + 1),
                              'cooldown_ms', p_cooldown_sec * 1000);
  end if;

  select coalesce(max(h.level), 0)
    into v_level
    from hint_unlocks h
   where h.team_id = p_team and h.challenge_id = p_challenge;

  v_points := round(p_base_points * p_percents[v_level + 1] / 100.0);

  insert into solves (team_id, challenge_id, base_points, hint_level, points_awarded, solved_at, elapsed_sec)
  values (p_team, p_challenge, p_base_points, v_level, v_points, v_now, p_elapsed_sec);

  return jsonb_build_object('status', 'correct', 'points', v_points, 'hint_level', v_level, 'wrong', v_wrong);
end;
$$;

-- Unlock the next hint. Levels only go up by exactly one, never twice, never after the challenge is solved.
create or replace function public.unlock_hint(
  p_team       uuid,
  p_challenge  text,
  p_level      int,
  p_max_level  int default 3,
  p_now        timestamptz default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_current int;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_team::text || ':' || p_challenge, 0));

  if exists (select 1 from solves s where s.team_id = p_team and s.challenge_id = p_challenge) then
    return jsonb_build_object('status', 'already_solved');
  end if;

  select coalesce(max(h.level), 0)
    into v_current
    from hint_unlocks h
   where h.team_id = p_team and h.challenge_id = p_challenge;

  if p_level < 1 or p_level > p_max_level then
    return jsonb_build_object('status', 'bad_level', 'level', v_current);
  end if;
  if p_level <= v_current then
    return jsonb_build_object('status', 'already_unlocked', 'level', v_current);   -- e.g. a double click
  end if;
  if p_level <> v_current + 1 then
    return jsonb_build_object('status', 'bad_level', 'level', v_current);          -- no skipping ahead
  end if;

  insert into hint_unlocks (team_id, challenge_id, level, unlocked_at)
  values (p_team, p_challenge, p_level, coalesce(p_now, clock_timestamp()));

  return jsonb_build_object('status', 'ok', 'level', p_level);
end;
$$;

-- "Reset event": wipes solves, hints, submissions, focus events, adjustments and login attempts.
-- Keeps the teams. (`where true` because Supabase's safeupdate extension rejects bare DELETE/UPDATE.)
create or replace function public.reset_event() returns void
language plpgsql
set search_path = public
as $$
begin
  delete from submissions where true;
  delete from solves where true;
  delete from hint_unlocks where true;
  delete from focus_events where true;
  delete from point_adjustments where true;
  delete from login_attempts where true;
  update event_state
     set status = 'not_started', started_at = null, paused_at = null,
         total_paused_sec = 0, ended_at = null
   where id = 1;
end;
$$;

-- Per-team tab-switch counts for the admin page (aggregated here to stay under the 1000-row API limit).
create or replace function public.focus_summary()
returns table (team_id uuid, blur_count bigint, hidden_count bigint, last_at timestamptz)
language sql
stable
set search_path = public
as $$
  select f.team_id,
         count(*) filter (where f.type = 'blur'),
         count(*) filter (where f.type = 'hidden'),
         max(f.created_at)
    from focus_events f
   group by f.team_id
$$;

-- Only the server (service role) may call these.
revoke all on function public.submit_answer(uuid, text, text, boolean, int, int[], int, int, int, timestamptz) from public, anon, authenticated;
revoke all on function public.unlock_hint(uuid, text, int, int, timestamptz) from public, anon, authenticated;
revoke all on function public.reset_event() from public, anon, authenticated;
revoke all on function public.focus_summary() from public, anon, authenticated;

grant execute on function public.submit_answer(uuid, text, text, boolean, int, int[], int, int, int, timestamptz) to service_role;
grant execute on function public.unlock_hint(uuid, text, int, int, timestamptz) to service_role;
grant execute on function public.reset_event() to service_role;
grant execute on function public.focus_summary() to service_role;
