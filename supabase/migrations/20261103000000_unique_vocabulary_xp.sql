-- Phase 2: one correct demonstration earns 5 XP per player, content, Malaysia week.
-- Wrong attempts earn zero XP but remain in the learning history and retry ledger.
-- Apply after 20261102000000_player_profiles.sql.

begin;

create or replace function public.normalize_vocab_content(raw_content text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select pg_catalog.lower(pg_catalog.btrim(
    pg_catalog.regexp_replace(raw_content, '[[:space:]]+', ' ', 'g')
  ));
$$;

create table public.player_vocab_weekly (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  content_key text not null check (content_key <> ''),
  source_word_id text not null,
  xp_earned integer not null default 0 check (xp_earned in (0, 5)),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  correct_count integer not null default 0 check (correct_count >= 0),
  wrong_count integer not null default 0 check (wrong_count >= 0),
  recovered boolean not null default false,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (user_id, week_start, content_key),
  constraint player_vocab_counts_consistent check (attempt_count = correct_count + wrong_count)
);

create table public.learning_attempts (
  id bigint generated always as identity primary key,
  client_attempt_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  word_id text not null,
  content_key text not null,
  mode text not null check (mode in ('quiz', 'spelling', 'maze', 'rpg')),
  correct boolean not null,
  xp_awarded integer not null check (xp_awarded in (0, 5)),
  week_start date not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_attempt_id)
);

create index player_vocab_weekly_week_idx on public.player_vocab_weekly (week_start, user_id);
create index learning_attempts_user_week_idx on public.learning_attempts (user_id, week_start, created_at);
create index learning_attempts_content_idx on public.learning_attempts (user_id, content_key, created_at);

alter table public.player_vocab_weekly enable row level security;
alter table public.learning_attempts enable row level security;

create policy "Player reads own weekly XP"
on public.player_vocab_weekly for select to authenticated
using (user_id = (select auth.uid()));

create policy "Teacher reads weekly XP"
on public.player_vocab_weekly for select to authenticated
using (public.is_teacher());

create policy "Player reads own attempts"
on public.learning_attempts for select to authenticated
using (user_id = (select auth.uid()));

create policy "Teacher reads learning attempts"
on public.learning_attempts for select to authenticated
using (public.is_teacher());

revoke all on table public.player_vocab_weekly from public, anon, authenticated;
revoke all on table public.learning_attempts from public, anon, authenticated;
grant select on table public.player_vocab_weekly to authenticated;
grant select on table public.learning_attempts to authenticated;

create or replace function public.record_vocabulary_attempt(
  p_word_id text,
  p_mode text,
  p_correct boolean,
  p_client_attempt_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing public.learning_attempts;
  v_ledger public.player_vocab_weekly;
  v_word text;
  v_content_key text;
  v_week_start date;
  v_awarded integer;
  v_recovered boolean;
  v_weekly_total integer;
  v_response jsonb;
begin
  if v_user_id is null then
    raise exception 'A player session is required.' using errcode = '42501';
  end if;

  -- Serialize every attempt for this player by locking their profile row.
  -- This protects cross-mode/content races and duplicate request IDs together.
  perform 1 from public.player_profiles where user_id = v_user_id for update;
  if not found then
    raise exception 'A player profile is required.' using errcode = '42501';
  end if;

  -- Lookup precedes the current-week calculation. A Sunday request retried on
  -- Monday returns its original result rather than earning Monday XP.
  select * into v_existing from public.learning_attempts
  where user_id = v_user_id and client_attempt_id = p_client_attempt_id;
  if found then
    if v_existing.word_id is distinct from p_word_id or
       v_existing.mode is distinct from p_mode or
       v_existing.correct is distinct from p_correct then
      raise exception 'Attempt ID was already used for a different answer.' using errcode = '22023';
    end if;
    return v_existing.response;
  end if;

  if p_client_attempt_id is null or p_word_id is null or pg_catalog.btrim(p_word_id) = '' or
     p_mode is null or p_mode not in ('quiz', 'spelling', 'maze', 'rpg') or
     p_correct is null then
    raise exception 'Invalid vocabulary attempt.' using errcode = '22023';
  end if;

  select word into v_word from public.words where id = p_word_id;
  if not found then
    raise exception 'Vocabulary word not found.' using errcode = 'P0002';
  end if;
  v_content_key := public.normalize_vocab_content(v_word);
  if v_content_key = '' then
    raise exception 'Vocabulary content is empty.' using errcode = '22023';
  end if;
  v_week_start := pg_catalog.date_trunc('week', pg_catalog.now() at time zone 'Asia/Kuala_Lumpur')::date;

  insert into public.player_vocab_weekly (user_id, week_start, content_key, source_word_id)
  values (v_user_id, v_week_start, v_content_key, p_word_id)
  on conflict (user_id, week_start, content_key) do nothing;

  select * into v_ledger from public.player_vocab_weekly
  where user_id = v_user_id and week_start = v_week_start and content_key = v_content_key
  for update;

  v_awarded := case when p_correct and v_ledger.xp_earned = 0 then 5 else 0 end;
  v_recovered := p_correct and v_awarded = 5 and v_ledger.wrong_count > 0;

  update public.player_vocab_weekly
  set attempt_count = attempt_count + 1,
      correct_count = correct_count + case when p_correct then 1 else 0 end,
      wrong_count = wrong_count + case when p_correct then 0 else 1 end,
      xp_earned = xp_earned + v_awarded,
      recovered = recovered or v_recovered,
      last_seen_at = pg_catalog.now()
  where user_id = v_user_id and week_start = v_week_start and content_key = v_content_key;

  select coalesce(pg_catalog.sum(xp_earned), 0)::integer into v_weekly_total
  from public.player_vocab_weekly
  where user_id = v_user_id and week_start = v_week_start;

  v_response := pg_catalog.jsonb_build_object(
    'awarded_xp', v_awarded,
    'content_weekly_xp', v_ledger.xp_earned + v_awarded,
    'weekly_total_xp', v_weekly_total,
    'recovered', v_recovered,
    'already_credited', v_ledger.xp_earned = 5,
    'week_start', v_week_start
  );

  insert into public.learning_attempts (
    client_attempt_id, user_id, word_id, content_key, mode, correct,
    xp_awarded, week_start, response
  ) values (
    p_client_attempt_id, v_user_id, p_word_id, v_content_key, p_mode, p_correct,
    v_awarded, v_week_start, v_response
  );
  return v_response;
end;
$$;

create or replace function public.get_my_xp_summary()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_week_start date := pg_catalog.date_trunc('week', pg_catalog.now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_weekly_xp integer;
  v_unique integer;
  v_attempts integer;
begin
  if v_user_id is null or not exists (
    select 1 from public.player_profiles where user_id = v_user_id
  ) then
    raise exception 'A player profile is required.' using errcode = '42501';
  end if;
  select coalesce(pg_catalog.sum(xp_earned), 0)::integer,
         pg_catalog.count(*) filter (where xp_earned = 5)::integer,
         coalesce(pg_catalog.sum(attempt_count), 0)::integer
  into v_weekly_xp, v_unique, v_attempts
  from public.player_vocab_weekly
  where user_id = v_user_id and week_start = v_week_start;
  return pg_catalog.jsonb_build_object(
    'current_week_start', v_week_start,
    'weekly_xp', v_weekly_xp,
    'unique_vocab_credited', v_unique,
    'weekly_attempts', v_attempts
  );
end;
$$;

revoke all on function public.normalize_vocab_content(text) from public, anon, authenticated;
revoke all on function public.record_vocabulary_attempt(text, text, boolean, uuid) from public, anon, authenticated;
revoke all on function public.get_my_xp_summary() from public, anon, authenticated;
grant execute on function public.record_vocabulary_attempt(text, text, boolean, uuid) to authenticated;
grant execute on function public.get_my_xp_summary() to authenticated;

commit;
