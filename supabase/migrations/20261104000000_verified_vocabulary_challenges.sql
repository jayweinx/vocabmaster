-- Phase 2.5 A1: add server-verified challenges. Keep the Phase 2 RPC available
-- until the new client is deployed and checked, then apply the retirement file.
begin;

create schema vocab_private;
revoke all on schema vocab_private from public, anon, authenticated;

create table vocab_private.vocabulary_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('quiz', 'spelling', 'maze', 'rpg')),
  question_type text not null check (question_type in
    ('WORD_TO_MEANING', 'MEANING_TO_WORD', 'AUDIO_TO_MEANING', 'AUDIO_TO_WORD', 'SPELLING', 'SENTENCE_BUILDER', 'MATCH')),
  target_word_ids text[] not null,
  source_snapshot jsonb not null,
  prompt jsonb not null,
  options jsonb not null,
  answer_key jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  submit_request_id uuid,
  submitted_answer jsonb,
  response jsonb
);
create index vocabulary_challenges_user_created_idx
  on vocab_private.vocabulary_challenges (user_id, created_at desc);
create index vocabulary_challenges_user_pending_idx
  on vocab_private.vocabulary_challenges (user_id, expires_at)
  where consumed_at is null;
alter table vocab_private.vocabulary_challenges enable row level security;
revoke all on table vocab_private.vocabulary_challenges from public, anon, authenticated;

alter table public.learning_attempts add column challenge_id uuid;
create index learning_attempts_challenge_idx on public.learning_attempts (challenge_id)
  where challenge_id is not null;
-- Personal XP retains Phase 2 history. Only a server-confirmed correct answer
-- sets this independent cohort-ready flag for future verified leaderboards.
alter table public.player_vocab_weekly add column verified_xp_earned integer not null default 0
  check (verified_xp_earned in (0,5));

create or replace function public.start_vocabulary_challenge(
  p_word_id text,
  p_mode text,
  p_question_type text,
  p_pair_word_ids text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_target public.words;
  v_item public.words;
  v_pair_id text;
  v_ids text[];
  v_token text;
  v_correct_token text;
  v_prompt jsonb := '{}'::jsonb;
  v_options jsonb := '[]'::jsonb;
  v_answer_key jsonb := '{}'::jsonb;
  v_snapshot jsonb := '{}'::jsonb;
  v_seen text[] := array[]::text[];
  v_display text;
  v_count integer := 0;
  v_id uuid;
  v_expires timestamptz := pg_catalog.now() + interval '6 hours';
begin
  if v_user_id is null then
    raise exception 'A player session is required.' using errcode = '42501';
  end if;
  perform 1 from public.player_profiles where user_id = v_user_id for update;
  if not found then
    raise exception 'A player profile is required.' using errcode = '42501';
  end if;
  if p_word_id is null or p_mode is null or p_mode not in ('quiz','spelling','maze','rpg') or
    p_question_type is null or p_question_type not in ('WORD_TO_MEANING','MEANING_TO_WORD','AUDIO_TO_MEANING','AUDIO_TO_WORD','SPELLING','SENTENCE_BUILDER','MATCH') or
    (p_question_type = 'SPELLING' and p_mode <> 'spelling') or
    (p_mode = 'spelling' and p_question_type <> 'SPELLING') or
    (p_question_type = 'MATCH' and p_mode <> 'rpg') then
    raise exception 'Unsupported vocabulary challenge.' using errcode = '22023';
  end if;
  if (select pg_catalog.count(*) from vocab_private.vocabulary_challenges
      where user_id = v_user_id and created_at > pg_catalog.now() - interval '1 minute') >= 80 or
     (select pg_catalog.count(*) from vocab_private.vocabulary_challenges
      where user_id = v_user_id and consumed_at is null and expires_at > pg_catalog.now()) >= 1000 then
    raise exception 'Too many open vocabulary challenges. Please try again later.' using errcode = 'P0001';
  end if;
  select * into v_target from public.words where id = p_word_id;
  if not found then
    raise exception 'Vocabulary word not found.' using errcode = 'P0002';
  end if;
  if p_question_type = 'SENTENCE_BUILDER' and
    pg_catalog.array_length(pg_catalog.regexp_split_to_array(pg_catalog.btrim(v_target.word), '[[:space:]]+'), 1) <= 2 then
    raise exception 'Sentence Builder requires more than two words.' using errcode = '22023';
  end if;

  if p_question_type = 'MATCH' then
    if p_pair_word_ids is null or pg_catalog.array_length(p_pair_word_ids, 1) <> 3 or
       p_word_id <> all(p_pair_word_ids) or
       (select pg_catalog.count(distinct x) from pg_catalog.unnest(p_pair_word_ids) as x) <> 3 then
      raise exception 'Matching requires three distinct vocabulary words including the target.' using errcode = '22023';
    end if;
    v_ids := p_pair_word_ids;
    v_prompt := pg_catalog.jsonb_build_object('pairs', '[]'::jsonb);
    foreach v_pair_id in array v_ids loop
      select * into v_item from public.words where id = v_pair_id;
      if not found or (pg_catalog.btrim(v_item.meaning) = '' and pg_catalog.btrim(v_item.mandarin) = '') then
        raise exception 'Matching vocabulary is unavailable.' using errcode = '22023';
      end if;
      v_display := pg_catalog.lower(pg_catalog.btrim(v_item.meaning)) || pg_catalog.chr(31) || pg_catalog.btrim(v_item.mandarin);
      if v_display = any(v_seen) then
        raise exception 'Matching needs distinct meanings.' using errcode = '22023';
      end if;
      v_seen := pg_catalog.array_append(v_seen, v_display);
      v_snapshot := v_snapshot || pg_catalog.jsonb_build_object(v_item.id,
        pg_catalog.jsonb_build_object('word',v_item.word,'meaning',v_item.meaning,'mandarin',v_item.mandarin));
      v_token := pg_catalog.gen_random_uuid()::text;
      v_prompt := pg_catalog.jsonb_set(v_prompt, '{pairs}',
        (v_prompt->'pairs') || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('id',v_item.id,'word',v_item.word)));
      v_options := v_options || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'token',v_token,'meaning',v_item.meaning,'mandarin',v_item.mandarin));
      v_answer_key := v_answer_key || pg_catalog.jsonb_build_object(v_item.id, v_token);
    end loop;
    select pg_catalog.jsonb_agg(value order by pg_catalog.random()) into v_options
      from pg_catalog.jsonb_array_elements(v_options);
  elsif p_question_type in ('WORD_TO_MEANING','MEANING_TO_WORD','AUDIO_TO_MEANING','AUDIO_TO_WORD') then
    if p_question_type in ('MEANING_TO_WORD','AUDIO_TO_WORD') then
      v_prompt := case when p_question_type = 'AUDIO_TO_WORD'
        then pg_catalog.jsonb_build_object('audio',true)
        else pg_catalog.jsonb_build_object('meaning',v_target.meaning,'mandarin',v_target.mandarin) end;
      v_display := pg_catalog.lower(pg_catalog.btrim(v_target.word));
    else
      v_prompt := case when p_question_type = 'AUDIO_TO_MEANING'
        then pg_catalog.jsonb_build_object('audio_word',v_target.word)
        else pg_catalog.jsonb_build_object('word',v_target.word) end;
      v_display := pg_catalog.lower(pg_catalog.btrim(v_target.meaning)) || pg_catalog.chr(31) || pg_catalog.btrim(v_target.mandarin);
    end if;
    if v_display = '' or v_display = pg_catalog.chr(31) then
      raise exception 'Vocabulary meaning is unavailable.' using errcode = '22023';
    end if;
    v_seen := pg_catalog.array_append(v_seen, v_display);
    v_correct_token := pg_catalog.gen_random_uuid()::text;
    v_options := pg_catalog.jsonb_build_array(case when p_question_type in ('MEANING_TO_WORD','AUDIO_TO_WORD')
      then pg_catalog.jsonb_build_object('token',v_correct_token,'word',v_target.word)
      else pg_catalog.jsonb_build_object('token',v_correct_token,'meaning',v_target.meaning,'mandarin',v_target.mandarin) end);
    for v_item in select * from public.words
      where id <> p_word_id and
        (p_question_type in ('MEANING_TO_WORD','AUDIO_TO_WORD') or pg_catalog.btrim(meaning) <> '' or pg_catalog.btrim(mandarin) <> '')
      order by pg_catalog.random() limit 100 loop
      v_display := case when p_question_type in ('MEANING_TO_WORD','AUDIO_TO_WORD')
        then pg_catalog.lower(pg_catalog.btrim(v_item.word))
        else pg_catalog.lower(pg_catalog.btrim(v_item.meaning)) || pg_catalog.chr(31) || pg_catalog.btrim(v_item.mandarin) end;
      if v_display = any(v_seen) then continue; end if;
      v_seen := pg_catalog.array_append(v_seen, v_display);
      v_token := pg_catalog.gen_random_uuid()::text;
      v_options := v_options || pg_catalog.jsonb_build_array(case when p_question_type in ('MEANING_TO_WORD','AUDIO_TO_WORD')
        then pg_catalog.jsonb_build_object('token',v_token,'word',v_item.word)
        else pg_catalog.jsonb_build_object('token',v_token,'meaning',v_item.meaning,'mandarin',v_item.mandarin) end);
      v_count := v_count + 1;
      exit when v_count = 3;
    end loop;
    select pg_catalog.jsonb_agg(value order by pg_catalog.random()) into v_options
      from pg_catalog.jsonb_array_elements(v_options);
    v_answer_key := pg_catalog.jsonb_build_object('token',v_correct_token);
    v_ids := array[p_word_id];
  elsif p_question_type = 'SPELLING' then
    if pg_catalog.btrim(v_target.meaning) = '' and pg_catalog.btrim(v_target.mandarin) = '' then
      raise exception 'Spelling prompt is unavailable.' using errcode = '22023';
    end if;
    v_prompt := pg_catalog.jsonb_build_object('meaning',v_target.meaning,'mandarin',v_target.mandarin);
    v_ids := array[p_word_id];
  else
    v_prompt := pg_catalog.jsonb_build_object('meaning',v_target.meaning,'mandarin',v_target.mandarin);
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',pg_catalog.gen_random_uuid()::text,'text',token) order by pg_catalog.random())
      into v_options
      from pg_catalog.regexp_split_to_table(pg_catalog.btrim(v_target.word), '[[:space:]]+') as t(token);
    v_ids := array[p_word_id];
  end if;

  if p_question_type <> 'MATCH' then
    v_snapshot := pg_catalog.jsonb_build_object(v_target.id,
      pg_catalog.jsonb_build_object('word',v_target.word,'meaning',v_target.meaning,'mandarin',v_target.mandarin));
  end if;

  insert into vocab_private.vocabulary_challenges
    (user_id,mode,question_type,target_word_ids,source_snapshot,prompt,options,answer_key,expires_at)
  values (v_user_id,p_mode,p_question_type,v_ids,v_snapshot,v_prompt,v_options,v_answer_key,v_expires)
  returning id into v_id;
  return pg_catalog.jsonb_build_object('challenge_id',v_id,'mode',p_mode,
    'question_type',p_question_type,'prompt',v_prompt,'options',v_options,'expires_at',v_expires);
end;
$$;

create or replace function public.submit_vocabulary_challenge(
  p_challenge_id uuid,
  p_answer jsonb,
  p_client_attempt_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_challenge vocab_private.vocabulary_challenges;
  v_word_id text;
  v_source public.words;
  v_content_key text;
  v_week_start date;
  v_ledger public.player_vocab_weekly;
  v_correct boolean;
  v_awarded integer;
  v_recovered boolean;
  v_total_awarded integer := 0;
  v_weekly_total integer;
  v_items jsonb := '[]'::jsonb;
  v_response jsonb;
  v_audit_id uuid;
begin
  if v_user_id is null then raise exception 'A player session is required.' using errcode = '42501'; end if;
  if p_challenge_id is null or p_answer is null or p_client_attempt_id is null or
     pg_catalog.length(p_answer::text) > 4096 then
    raise exception 'Invalid challenge answer.' using errcode = '22023';
  end if;
  perform 1 from public.player_profiles where user_id = v_user_id for update;
  if not found then raise exception 'A player profile is required.' using errcode = '42501'; end if;
  select * into v_challenge from vocab_private.vocabulary_challenges
    where id = p_challenge_id for update;
  if not found or v_challenge.user_id <> v_user_id then
    raise exception 'Challenge not found for this player.' using errcode = '42501';
  end if;
  if v_challenge.consumed_at is not null then
    if v_challenge.submit_request_id = p_client_attempt_id and v_challenge.submitted_answer = p_answer then
      return v_challenge.response;
    end if;
    raise exception 'Challenge has already been submitted.' using errcode = '22023';
  end if;
  if v_challenge.expires_at <= pg_catalog.now() then
    raise exception 'Challenge expired. Continue practice without verified XP.' using errcode = '22023';
  end if;
  if (select pg_catalog.count(*) from vocab_private.vocabulary_challenges
      where user_id = v_user_id and consumed_at > pg_catalog.now() - interval '1 minute') >= 120 then
    raise exception 'Too many challenge submissions. Please try again later.' using errcode = 'P0001';
  end if;
  if v_challenge.question_type = 'MATCH' then
    if pg_catalog.jsonb_typeof(p_answer) <> 'object' or
       (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(p_answer)) <> 3 then
      raise exception 'Invalid matching answer.' using errcode = '22023';
    end if;
  elsif pg_catalog.jsonb_typeof(p_answer) <> 'string' then
    raise exception 'Answer must be text or an option token.' using errcode = '22023';
  end if;
  v_week_start := pg_catalog.date_trunc('week', pg_catalog.now() at time zone 'Asia/Kuala_Lumpur')::date;

  foreach v_word_id in array v_challenge.target_word_ids loop
    select * into v_source from public.words where id = v_word_id;
    if not found then raise exception 'Vocabulary word changed during challenge.' using errcode = 'P0002'; end if;
    if v_challenge.source_snapshot -> v_word_id is distinct from
      pg_catalog.jsonb_build_object('word',v_source.word,'meaning',v_source.meaning,'mandarin',v_source.mandarin) then
      raise exception 'Vocabulary changed during challenge. Continue practice without verified XP.' using errcode = '22023';
    end if;
    v_content_key := public.normalize_vocab_content(v_source.word);
    v_correct := case v_challenge.question_type
      when 'SPELLING' then pg_catalog.lower(pg_catalog.regexp_replace(
        pg_catalog.replace(pg_catalog.btrim(p_answer #>> '{}'),'…','...'), '[[:space:]]+', '', 'g')) =
        pg_catalog.lower(pg_catalog.regexp_replace(
        pg_catalog.replace(pg_catalog.btrim(v_source.word),'…','...'), '[[:space:]]+', '', 'g'))
      when 'SENTENCE_BUILDER' then
        pg_catalog.btrim(pg_catalog.regexp_replace(p_answer #>> '{}','[[:space:]]+',' ','g')) =
        pg_catalog.btrim(pg_catalog.regexp_replace(v_source.word,'[[:space:]]+',' ','g'))
      when 'MATCH' then (p_answer ->> v_word_id) = (v_challenge.answer_key ->> v_word_id)
      else (p_answer #>> '{}') = (v_challenge.answer_key ->> 'token')
    end;
    if v_challenge.question_type in ('WORD_TO_MEANING','MEANING_TO_WORD','AUDIO_TO_MEANING','AUDIO_TO_WORD') and
       not exists (select 1 from pg_catalog.jsonb_array_elements(v_challenge.options) as o
         where o->>'token' = (p_answer #>> '{}')) then
      raise exception 'Option is not in this challenge.' using errcode = '22023';
    end if;
    if v_challenge.question_type = 'MATCH' and
       not exists (select 1 from pg_catalog.jsonb_array_elements(v_challenge.options) as o
         where o->>'token' = (p_answer ->> v_word_id)) then
      raise exception 'Matching option is not in this challenge.' using errcode = '22023';
    end if;
    insert into public.player_vocab_weekly(user_id,week_start,content_key,source_word_id)
      values(v_user_id,v_week_start,v_content_key,v_word_id)
      on conflict(user_id,week_start,content_key) do nothing;
    select * into v_ledger from public.player_vocab_weekly
      where user_id = v_user_id and week_start = v_week_start and content_key = v_content_key for update;
    v_awarded := case when v_correct and v_ledger.xp_earned = 0 then 5 else 0 end;
    v_recovered := v_correct and v_awarded = 5 and v_ledger.wrong_count > 0;
    update public.player_vocab_weekly set
      attempt_count = attempt_count + 1,
      correct_count = correct_count + case when v_correct then 1 else 0 end,
      wrong_count = wrong_count + case when v_correct then 0 else 1 end,
      xp_earned = xp_earned + v_awarded,
      verified_xp_earned = case when v_correct then 5 else verified_xp_earned end,
      recovered = recovered or v_recovered,
      last_seen_at = pg_catalog.now()
      where user_id = v_user_id and week_start = v_week_start and content_key = v_content_key;
    v_total_awarded := v_total_awarded + v_awarded;
    v_items := v_items || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'word_id',v_word_id,'correct',v_correct,'awarded_xp',v_awarded,'recovered',v_recovered));
    v_audit_id := case when v_word_id = v_challenge.target_word_ids[1]
      then p_client_attempt_id else pg_catalog.gen_random_uuid() end;
    insert into public.learning_attempts
      (client_attempt_id,user_id,word_id,content_key,mode,correct,xp_awarded,week_start,response,challenge_id)
    values(v_audit_id,v_user_id,v_word_id,v_content_key,v_challenge.mode,v_correct,
      v_awarded,v_week_start,'{}'::jsonb,p_challenge_id);
  end loop;
  select coalesce(pg_catalog.sum(xp_earned),0)::integer into v_weekly_total
    from public.player_vocab_weekly where user_id = v_user_id and week_start = v_week_start;
  v_response := pg_catalog.jsonb_build_object('challenge_id',p_challenge_id,
    'correct',(select pg_catalog.bool_and((item->>'correct')::boolean)
      from pg_catalog.jsonb_array_elements(v_items) as item),
    'awarded_xp',v_total_awarded,'weekly_total_xp',v_weekly_total,
    'items',v_items,'week_start',v_week_start);
  update public.learning_attempts set response = v_response where challenge_id = p_challenge_id;
  update vocab_private.vocabulary_challenges set consumed_at = pg_catalog.now(),
    submit_request_id = p_client_attempt_id, submitted_answer = p_answer, response = v_response
    where id = p_challenge_id;
  return v_response;
end;
$$;

revoke all on function public.start_vocabulary_challenge(text,text,text,text[]) from public, anon, authenticated;
revoke all on function public.submit_vocabulary_challenge(uuid,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.start_vocabulary_challenge(text,text,text,text[]) to authenticated;
grant execute on function public.submit_vocabulary_challenge(uuid,jsonb,uuid) to authenticated;

commit;
