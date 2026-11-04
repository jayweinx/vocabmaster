-- Phase 2.5 A2: student Form requests, teacher approval, effective-dated audit.
-- A teacher change takes effect for leaderboard grouping next Malaysia Monday.
begin;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists(select 1 from public.teacher_users where user_id = auth.uid());
$$;
revoke all on function public.is_teacher() from public, anon, authenticated;
grant execute on function public.is_teacher() to authenticated;

alter table public.player_profiles
  add column requested_form_level smallint check (requested_form_level between 1 and 5),
  add column approved_form_level smallint check (approved_form_level between 1 and 5),
  add column form_status text not null default 'unassigned'
    check (form_status in ('unassigned','pending','approved','rejected')),
  add column form_requested_at timestamptz,
  add column form_approved_at timestamptz,
  add column form_effective_week_start date,
  add constraint player_form_status_consistent check (
    (form_status <> 'pending' or requested_form_level is not null)
    and (form_status <> 'approved' or approved_form_level is not null)
  );

create table public.player_form_assignment_history (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  changed_by uuid not null,
  action text not null check (action in ('approve','change','reject')),
  previous_form_level smallint check (previous_form_level between 1 and 5),
  new_form_level smallint check (new_form_level between 1 and 5),
  effective_week_start date not null,
  created_at timestamptz not null default now(),
  check ((action = 'reject' and new_form_level is null) or
    (action in ('approve','change') and new_form_level is not null))
);
create index player_form_history_user_week_idx on public.player_form_assignment_history
  (user_id,effective_week_start,created_at,id);
alter table public.player_form_assignment_history enable row level security;
create policy "Teacher reads Form assignment history"
  on public.player_form_assignment_history for select to authenticated
  using (public.is_teacher());
revoke all on table public.player_form_assignment_history from public, anon, authenticated;
grant select on table public.player_form_assignment_history to authenticated;

create or replace function public.request_player_form(p_form_level smallint)
returns public.player_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.player_profiles;
begin
  if v_user_id is null then
    raise exception 'A player session is required.' using errcode = '42501';
  end if;
  if p_form_level is null or p_form_level not between 1 and 5 then
    raise exception 'Choose Form 1 to Form 5.' using errcode = '22023';
  end if;
  select * into v_profile from public.player_profiles where user_id = v_user_id for update;
  if not found then raise exception 'A player profile is required.' using errcode = '42501'; end if;
  if v_profile.form_status = 'approved' then
    raise exception 'Only a teacher can change an approved Form.' using errcode = '42501';
  end if;
  if v_profile.form_status = 'pending' then
    if v_profile.requested_form_level = p_form_level then return v_profile; end if;
    raise exception 'Your Form request is already pending teacher approval.' using errcode = '22023';
  end if;
  update public.player_profiles set requested_form_level = p_form_level,
    form_status = 'pending', form_requested_at = pg_catalog.now(), updated_at = pg_catalog.now()
    where user_id = v_user_id returning * into v_profile;
  return v_profile;
end;
$$;

create or replace function public.manage_player_form(
  p_target_user_id uuid,
  p_action text,
  p_form_level smallint default null
)
returns public.player_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_teacher_id uuid := auth.uid();
  v_profile public.player_profiles;
  v_previous smallint;
  v_new smallint;
  v_monday date := pg_catalog.date_trunc('week',pg_catalog.now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_effective date;
begin
  if v_teacher_id is null or not public.is_teacher() then
    raise exception 'Only an allowlisted teacher can manage Forms.' using errcode = '42501';
  end if;
  if p_target_user_id is null or p_action not in ('approve','change','reject') then
    raise exception 'Invalid Form management action.' using errcode = '22023';
  end if;
  select * into v_profile from public.player_profiles
    where user_id = p_target_user_id for update;
  if not found then raise exception 'Player profile not found.' using errcode = 'P0002'; end if;
  v_previous := v_profile.approved_form_level;
  -- First approval has no prior cohort. Reassignment freezes the existing
  -- cohort until next Monday, so one week's XP cannot move between Forms.
  v_effective := case when p_action = 'approve' and v_previous is null
    then v_monday else v_monday + 7 end;
  if p_action = 'reject' then
    if v_profile.form_status <> 'pending' then
      raise exception 'Only a pending Form request can be rejected.' using errcode = '22023';
    end if;
    update public.player_profiles set form_status = 'rejected',
      requested_form_level = null, form_requested_at = null, updated_at = pg_catalog.now()
      where user_id = p_target_user_id returning * into v_profile;
  else
    if p_action = 'approve' and v_profile.form_status <> 'pending' then
      raise exception 'Only a pending Form request can be approved.' using errcode = '22023';
    end if;
    if p_action = 'change' and v_profile.form_status <> 'approved' then
      raise exception 'Only an approved Form can be reassigned.' using errcode = '22023';
    end if;
    v_new := coalesce(p_form_level,case when p_action = 'approve' then v_profile.requested_form_level end);
    if v_new is null or v_new not between 1 and 5 then
      raise exception 'Choose Form 1 to Form 5.' using errcode = '22023';
    end if;
    if p_action = 'change' and v_new = v_previous then
      raise exception 'Choose a different Form for reassignment.' using errcode = '22023';
    end if;
    update public.player_profiles set form_status = 'approved',
      requested_form_level = null, approved_form_level = v_new,
      form_requested_at = null, form_approved_at = pg_catalog.now(),
      form_effective_week_start = v_effective,
      updated_at = pg_catalog.now()
      where user_id = p_target_user_id returning * into v_profile;
  end if;
  insert into public.player_form_assignment_history
    (user_id,changed_by,action,previous_form_level,new_form_level,effective_week_start)
  values (p_target_user_id,v_teacher_id,p_action,v_previous,v_new,v_effective);
  return v_profile;
end;
$$;

-- Future ranking should resolve the most recent assignment effective by the
-- relevant week. Current profile fields alone are not a historical cohort key.
create or replace function public.player_form_for_week(p_user_id uuid,p_week_start date)
returns smallint
language sql
stable
security definer
set search_path = ''
as $$
  select h.new_form_level from public.player_form_assignment_history h
  where h.user_id = p_user_id and h.effective_week_start <= p_week_start
  order by h.effective_week_start desc,h.created_at desc,h.id desc limit 1;
$$;
-- No browser role may invoke the future-ranking helper directly.
revoke all on function public.player_form_for_week(uuid,date) from public, anon, authenticated;
revoke all on function public.request_player_form(smallint) from public, anon, authenticated;
revoke all on function public.manage_player_form(uuid,text,smallint) from public, anon, authenticated;
grant execute on function public.request_player_form(smallint) to authenticated;
grant execute on function public.manage_player_form(uuid,text,smallint) to authenticated;

commit;
