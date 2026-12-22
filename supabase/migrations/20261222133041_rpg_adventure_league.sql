-- Ranked RPG missions are independent of existing learning XP and game score.
-- Private assignments are fixed per Malaysia day; only verified server answers
-- can complete them. No client may write a score or nominate a ranked word.
begin;

create table vocab_private.rpg_adventure_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  week_start date not null,
  form_level smallint not null check (form_level between 1 and 5),
  assigned_at timestamptz not null default now(),
  primary key(user_id, day)
);
create table vocab_private.rpg_adventure_tasks (
  user_id uuid not null,
  day date not null,
  week_start date not null,
  slot smallint not null check (slot between 1 and 8),
  kind text not null check (kind in ('learn','review')),
  content_key text not null check (content_key <> ''),
  word_id text not null,
  assigned_at timestamptz not null default now(),
  completed_at timestamptz,
  challenge_id uuid,
  primary key(user_id,day,slot),
  unique(user_id,day,content_key),
  foreign key(user_id,day) references vocab_private.rpg_adventure_days(user_id,day) on delete cascade,
  check ((completed_at is null) = (challenge_id is null))
);
create unique index rpg_one_credit_per_kind_per_week
  on vocab_private.rpg_adventure_tasks(user_id,week_start,content_key,kind)
  where completed_at is not null;
create index rpg_tasks_week_lookup on vocab_private.rpg_adventure_tasks(week_start,user_id,day)
  where completed_at is not null;
alter table vocab_private.rpg_adventure_days enable row level security;
alter table vocab_private.rpg_adventure_tasks enable row level security;
revoke all on vocab_private.rpg_adventure_days, vocab_private.rpg_adventure_tasks from public, anon, authenticated;

-- Form-specific folders can contain any depth of subordinate folders.
create view vocab_private.rpg_eligible_words as
with recursive form_tree(id,form_level) as (
  select f.id, right(lower(btrim(f.name)),1)::smallint
  from public.folders f
  where f.parent_id is null and lower(btrim(f.name)) ~ '^form[[:space:]]*[1-5]$'
  union
  select f.id,t.form_level from public.folders f join form_tree t on f.parent_id=t.id
)
select distinct on (t.form_level, public.normalize_vocab_content(w.word))
  t.form_level, w.id as word_id, public.normalize_vocab_content(w.word) as content_key,
  w.word,w.meaning,w.mandarin
from form_tree t join public.words w on w.folder_id=t.id
where btrim(coalesce(w.word,'')) <> ''
  and (btrim(coalesce(w.meaning,'')) <> '' or btrim(coalesce(w.mandarin,'')) <> '')
order by t.form_level,public.normalize_vocab_content(w.word),w.id;
revoke all on vocab_private.rpg_eligible_words from public, anon, authenticated;

-- Compute a maximum of 40 XP/day and the best five days/week, with tied
-- scores genuinely tied. The frozen Form is stored when the day is assigned.
create view vocab_private.rpg_adventure_week_scores as
with daily as (
  select d.user_id,d.week_start,d.form_level,d.day,count(t.slot)::int*5 points
  from vocab_private.rpg_adventure_days d
  join vocab_private.rpg_adventure_tasks t on t.user_id=d.user_id and t.day=d.day
    and t.completed_at is not null
  group by d.user_id,d.week_start,d.form_level,d.day
), best as (
  select *,row_number() over(partition by user_id,week_start order by points desc,day) as n
  from daily
)
select user_id,week_start,form_level,
  sum(case when n<=5 then points else 0 end)::int as weekly_xp,
  count(*)::int as active_days
from best group by user_id,week_start,form_level;
revoke all on vocab_private.rpg_adventure_week_scores from public, anon, authenticated;

-- Runs inside the verified submit RPC transaction. No direct submission
-- endpoint, no client score, no reward for unverified/legacy or non-RPG answers.
create function vocab_private.credit_rpg_adventure_task()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  v_day date := (new.created_at at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if new.mode <> 'rpg' or not new.correct or new.challenge_id is null then return new; end if;
  update vocab_private.rpg_adventure_tasks t
  set completed_at=new.created_at,challenge_id=new.challenge_id
  where t.user_id=new.user_id and t.day=v_day and t.content_key=new.content_key
    and t.completed_at is null and t.word_id=new.word_id
    and exists(select 1 from vocab_private.vocabulary_challenges c
       where c.id=new.challenge_id and c.user_id=new.user_id and c.mode='rpg'
         and c.created_at>=t.assigned_at and new.word_id=any(c.target_word_ids))
    and not exists(select 1 from vocab_private.rpg_adventure_tasks previous_task
       where previous_task.user_id=t.user_id and previous_task.week_start=t.week_start
         and previous_task.content_key=t.content_key and previous_task.kind=t.kind and previous_task.completed_at is not null);
  return new;
end;
$$;
revoke all on function vocab_private.credit_rpg_adventure_task() from public, anon, authenticated;
create trigger credit_rpg_adventure_task after insert on public.learning_attempts
  for each row execute function vocab_private.credit_rpg_adventure_task();

create function public.get_rpg_adventure()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_day date := (v_now at time zone 'Asia/Kuala_Lumpur')::date;
  v_week date := pg_catalog.date_trunc('week',v_now at time zone 'Asia/Kuala_Lumpur')::date;
  v_form smallint;
  v_assigned integer;
  v_tasks jsonb;
  v_daily int := 0;
  v_weekly int := 0;
  v_active int := 0;
  v_rank int;
  v_top jsonb;
  v_badges jsonb;
  v_best int := 0;
  v_previous_best int := 0;
begin
  if v_user is null then raise exception 'A player session is required.' using errcode='42501'; end if;
  -- Same per-player lock as the existing challenge verification RPC.
  perform 1 from public.player_profiles where user_id=v_user for update;
  if not found then return pg_catalog.jsonb_build_object('status','no_profile'); end if;
  v_form := public.player_form_for_week(v_user,v_week);
  if v_form is null then
    return pg_catalog.jsonb_build_object('status','unassigned','today',v_day,'week_start',v_week);
  end if;
  if not exists(select 1 from vocab_private.rpg_adventure_days where user_id=v_user and day=v_day) then
    -- Forty distinct words are sufficient for five days even with no review
    -- history. Do not borrow other Form content or give small cohorts fewer
    -- opportunities. Extra practice remains available regardless.
    if (select count(*) from vocab_private.rpg_eligible_words where form_level=v_form) < 40 then
      return pg_catalog.jsonb_build_object('status','insufficient_words','form_level',v_form,'today',v_day,'week_start',v_week);
    end if;
    insert into vocab_private.rpg_adventure_days(user_id,day,week_start,form_level)
      values(v_user,v_day,v_week,v_form);
    -- Up to three overdue reviews. Only actual verified prior answers count;
    -- a review cannot be assigned until at least 24 hours after last success.
    with history as (
      select a.content_key,max(a.created_at) filter(where a.correct) last_correct
      from public.learning_attempts a where a.user_id=v_user and a.challenge_id is not null
      group by a.content_key
    ), candidates as (
      select w.word_id,w.content_key,h.last_correct
      from vocab_private.rpg_eligible_words w join history h using(content_key)
      where w.form_level=v_form and h.last_correct<=v_now-interval '24 hours'
        and not exists(select 1 from vocab_private.rpg_adventure_tasks t where t.user_id=v_user
          and t.week_start=v_week and t.content_key=w.content_key and t.kind='review' and t.completed_at is not null)
      order by h.last_correct,w.content_key limit 3
    )
    insert into vocab_private.rpg_adventure_tasks(user_id,day,week_start,slot,kind,content_key,word_id)
    select v_user,v_day,v_week,row_number() over(order by last_correct,content_key)::smallint,
      'review',content_key,word_id from candidates;
    get diagnostics v_assigned = row_count;
    -- Fill the other five slots (or missing review slots for new learners)
    -- with not-yet-credited words: struggling words first, then unpractised
    -- ones, then oldest successes. A fixed daily assignment prevents rerolls.
    with history as (
      select a.content_key,max(a.created_at) filter(where a.correct) last_correct,
        max(a.created_at) filter(where not a.correct) last_wrong
      from public.learning_attempts a where a.user_id=v_user and a.challenge_id is not null
      group by a.content_key
    ), candidates as (
      select w.word_id,w.content_key,
        case when h.last_wrong is not null and (h.last_correct is null or h.last_wrong>h.last_correct) then 0
             when h.last_correct is null then 1 else 2 end priority,
        h.last_correct,pg_catalog.md5(v_user::text||v_day::text||w.content_key) shuffle
      from vocab_private.rpg_eligible_words w left join history h using(content_key)
      where w.form_level=v_form
        and not exists(select 1 from vocab_private.rpg_adventure_tasks t where t.user_id=v_user
          and t.content_key=w.content_key and (t.day=v_day or (t.week_start=v_week and t.completed_at is not null)))
      order by priority,last_correct nulls first,shuffle limit (8-v_assigned)
    )
    insert into vocab_private.rpg_adventure_tasks(user_id,day,week_start,slot,kind,content_key,word_id)
    select v_user,v_day,v_week,(v_assigned+row_number() over(order by priority,last_correct nulls first,shuffle))::smallint,
      'learn',content_key,word_id from candidates;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'slot',t.slot,'kind',t.kind,'word_id',t.word_id,'completed',t.completed_at is not null,
    'word',w.word,'meaning',w.meaning,'mandarin',w.mandarin
  ) order by case when t.kind='learn' then 0 else 1 end,t.slot),'[]'::jsonb),
  count(*) filter(where t.completed_at is not null)::int*5
  into v_tasks,v_daily
  from vocab_private.rpg_adventure_tasks t left join public.words w
    on w.id=t.word_id and public.normalize_vocab_content(w.word)=t.content_key
  where t.user_id=v_user and t.day=v_day;

  select coalesce(max(weekly_xp),0),coalesce(max(active_days),0) into v_weekly,v_active
    from vocab_private.rpg_adventure_week_scores where user_id=v_user and week_start=v_week;

  -- Only same Form's top three ranks are disclosed; ties share rank. Display
  -- anonymous adventurer names instead of students' actual names or IDs.
  with ranked as (
    select user_id,weekly_xp,rank() over(order by weekly_xp desc)::int as rank
    from vocab_private.rpg_adventure_week_scores where week_start=v_week and form_level=v_form
  )
  select max(rank) filter(where user_id=v_user),
    coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'rank',rank,'xp',weekly_xp,'is_you',user_id=v_user,
      'name',case when user_id=v_user then 'You' else 'Explorer '||upper(substr(pg_catalog.md5(user_id::text),1,6)) end
    ) order by rank,pg_catalog.md5(user_id::text)) filter(where rank<=3),'[]'::jsonb)
  into v_rank,v_top from ranked;

  select coalesce(max(weekly_xp),0),coalesce(max(weekly_xp) filter(where week_start<v_week),0)
    into v_best,v_previous_best from vocab_private.rpg_adventure_week_scores where user_id=v_user;
  -- Earned badges are derived from permanent server records, no reset or
  -- downgrade. A champion requires a completed week and multiple participants.
  with previous as (
    select weekly_xp, max(weekly_xp) over(order by week_start rows between unbounded preceding and 1 preceding) prior_best
    from vocab_private.rpg_adventure_week_scores where user_id=v_user
  ), rankings as (
    select user_id,week_start,rank() over(partition by week_start,form_level order by weekly_xp desc) pos,
      count(*) over(partition by week_start,form_level) size
    from vocab_private.rpg_adventure_week_scores where week_start<v_week
  )
  select pg_catalog.jsonb_build_object(
    'explorer',v_best>=40,'adventurer',v_best>=100,'guardian',v_best>=160,'legend',v_best>=200,
    'personal_best',exists(select 1 from previous where prior_best>0 and weekly_xp>prior_best),
    'memory_master',exists(select 1 from vocab_private.rpg_adventure_tasks where user_id=v_user
      and kind='review' and completed_at is not null group by day having count(*)>=3),
    'consistent_explorer',exists(select 1 from vocab_private.rpg_adventure_week_scores where user_id=v_user and active_days>=5),
    'weekly_champion',exists(select 1 from rankings where user_id=v_user and pos=1 and size>=2)
  ) into v_badges;
  return pg_catalog.jsonb_build_object('status','ready','form_level',v_form,'today',v_day,'week_start',v_week,
    'tasks',v_tasks,'today_xp',v_daily,'weekly_xp',v_weekly,'active_days',v_active,
    'rank',v_rank,'top',v_top,'badges',v_badges,'previous_best',v_previous_best);
end;
$$;
revoke all on function public.get_rpg_adventure() from public, anon, authenticated;
grant execute on function public.get_rpg_adventure() to authenticated;

commit;
