-- Phase 1 player identity. Apply after supabase/schema.sql in an existing project.
-- Anonymous Auth users carry the authenticated role; auth.uid() is the only player ID.

begin;

create or replace function public.normalize_player_name(raw_name text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select pg_catalog.btrim(pg_catalog.regexp_replace(raw_name, '[[:space:]]+', ' ', 'g'));
$$;

create table if not exists public.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  display_name_key text not null unique,
  name_change_tokens integer not null default 0 check (name_change_tokens >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint player_name_normalized check (
    display_name = public.normalize_player_name(display_name)
    and pg_catalog.char_length(display_name) between 2 and 20
    and pg_catalog.strpos(display_name, pg_catalog.chr(10)) = 0
    and pg_catalog.strpos(display_name, pg_catalog.chr(13)) = 0
    and pg_catalog.strpos(display_name, pg_catalog.chr(8232)) = 0
    and pg_catalog.strpos(display_name, pg_catalog.chr(8233)) = 0
  ),
  constraint player_name_key_normalized check (
    display_name_key = pg_catalog.lower(display_name)
  )
);

-- The primary key and unique name key already provide lookup indexes.
alter table public.player_profiles enable row level security;

drop policy if exists "Players can read their own profile" on public.player_profiles;
create policy "Players can read their own profile"
on public.player_profiles for select to authenticated
using (user_id = (select auth.uid()));

drop policy if exists "Allowlisted teachers can read player profiles" on public.player_profiles;
create policy "Allowlisted teachers can read player profiles"
on public.player_profiles for select to authenticated
using (public.is_teacher());

-- No browser role receives direct INSERT/UPDATE/DELETE. In particular, a player
-- cannot grant themselves rename tokens or edit the name with a REST request.
revoke all on table public.player_profiles from anon, authenticated;
grant select on table public.player_profiles to authenticated;

create or replace function public.player_identity_ready()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select true;
$$;

create or replace function public.create_player_profile(raw_name text)
returns public.player_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
  cleaned text;
  profile public.player_profiles;
begin
  if player_id is null or
     coalesce((auth.jwt()->>'is_anonymous')::boolean, false) is not true then
    raise exception 'An anonymous player session is required.' using errcode = '42501';
  end if;

  -- A retry after a lost response must return this user's existing profile,
  -- never create another identity or unlock the stored name.
  select * into profile from public.player_profiles where user_id = player_id;
  if found then return profile; end if;

  if raw_name is null or
     pg_catalog.strpos(raw_name, pg_catalog.chr(10)) > 0 or
     pg_catalog.strpos(raw_name, pg_catalog.chr(13)) > 0 or
     pg_catalog.strpos(raw_name, pg_catalog.chr(8232)) > 0 or
     pg_catalog.strpos(raw_name, pg_catalog.chr(8233)) > 0 then
    raise exception 'Player names cannot contain line breaks.' using errcode = '22023';
  end if;
  cleaned := public.normalize_player_name(raw_name);
  if pg_catalog.char_length(cleaned) not between 2 and 20 then
    raise exception 'Choose a player name with 2 to 20 characters.' using errcode = '22023';
  end if;

  begin
    insert into public.player_profiles (user_id, display_name, display_name_key)
    values (player_id, cleaned, pg_catalog.lower(cleaned))
    returning * into profile;
  exception when unique_violation then
    -- Two requests for the same anonymous user may race. Return the first row.
    select * into profile from public.player_profiles where user_id = player_id;
    if found then return profile; end if;
    raise exception 'This player name is already taken. Try another one.' using errcode = '23505';
  end;
  return profile;
end;
$$;

create or replace function public.touch_player_last_seen()
returns public.player_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  profile public.player_profiles;
begin
  if auth.uid() is null then
    raise exception 'An authenticated player session is required.' using errcode = '42501';
  end if;
  update public.player_profiles
  set last_seen_at = now()
  where user_id = auth.uid()
  returning * into profile;
  if not found then
    raise exception 'Player profile not found.' using errcode = 'P0002';
  end if;
  return profile;
end;
$$;

-- Future Name Change Cards can grant tokens through a trusted admin workflow.
-- This RPC is ready now, but the Phase 1 UI never calls it.
create or replace function public.change_player_name(raw_name text)
returns public.player_profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  player_id uuid := auth.uid();
  cleaned text;
  profile public.player_profiles;
begin
  if player_id is null then
    raise exception 'An authenticated player session is required.' using errcode = '42501';
  end if;
  select * into profile from public.player_profiles
  where user_id = player_id for update;
  if not found then
    raise exception 'Player profile not found.' using errcode = 'P0002';
  end if;
  if profile.name_change_tokens < 1 then
    raise exception 'A Name Change Card is required.' using errcode = '42501';
  end if;
  if raw_name is null or
     pg_catalog.strpos(raw_name, pg_catalog.chr(10)) > 0 or
     pg_catalog.strpos(raw_name, pg_catalog.chr(13)) > 0 or
     pg_catalog.strpos(raw_name, pg_catalog.chr(8232)) > 0 or
     pg_catalog.strpos(raw_name, pg_catalog.chr(8233)) > 0 then
    raise exception 'Player names cannot contain line breaks.' using errcode = '22023';
  end if;
  cleaned := public.normalize_player_name(raw_name);
  if pg_catalog.char_length(cleaned) not between 2 and 20 then
    raise exception 'Choose a player name with 2 to 20 characters.' using errcode = '22023';
  end if;
  begin
    update public.player_profiles
    set display_name = cleaned,
        display_name_key = pg_catalog.lower(cleaned),
        name_change_tokens = name_change_tokens - 1,
        updated_at = now()
    where user_id = player_id
    returning * into profile;
  exception when unique_violation then
    raise exception 'This player name is already taken. Try another one.' using errcode = '23505';
  end;
  return profile;
end;
$$;

revoke all on function public.player_identity_ready() from public, anon, authenticated;
revoke all on function public.create_player_profile(text) from public, anon, authenticated;
revoke all on function public.touch_player_last_seen() from public, anon, authenticated;
revoke all on function public.change_player_name(text) from public, anon, authenticated;

grant execute on function public.player_identity_ready() to anon, authenticated;
grant execute on function public.create_player_profile(text) to authenticated;
grant execute on function public.touch_player_last_seen() to authenticated;
grant execute on function public.change_player_name(text) to authenticated;

commit;
