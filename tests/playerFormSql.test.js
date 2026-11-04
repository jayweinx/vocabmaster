import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

test('Form requests need teacher approval and reassignment is effective next week', async () => {
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key,is_anonymous boolean not null default true);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
      create table public.teacher_users(user_id uuid primary key references auth.users(id));
      create function public.is_teacher() returns boolean language sql stable security definer set search_path='' as $$
        select exists(select 1 from public.teacher_users where user_id=auth.uid()) $$;
      create table public.words(id text primary key,word text not null,meaning text not null default '',mandarin text not null default '');
      grant usage on schema public,auth to anon,authenticated;
      grant select on public.words to anon,authenticated;
    `);
    for (const file of ['20261102000000_player_profiles.sql','20261103000000_unique_vocabulary_xp.sql','20261104000000_verified_vocabulary_challenges.sql','20261104010000_player_form_assignments.sql']) await db.exec(await migration(file));
    const student=randomUUID(), other=randomUUID(), teacher=randomUUID();
    await db.query('insert into auth.users(id,is_anonymous) values($1,true),($2,true),($3,false)',[student,other,teacher]);
    await db.query("insert into public.player_profiles(user_id,display_name,display_name_key) values($1,'Student','student'),($2,'Other','other')",[student,other]);
    await db.query('insert into public.teacher_users(user_id) values($1)',[teacher]);
    await db.exec("insert into public.words(id,word,meaning) values('w1','budget','money plan')");
    assert.equal((await db.query('select form_status from public.player_profiles where user_id=$1',[student])).rows[0].form_status,'unassigned');
    await db.exec('set role authenticated');
    const as=(id)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    const request=async(form)=>(await db.query('select * from public.request_player_form($1)',[form])).rows[0];
    const manage=async(user,action,form=null)=>(await db.query('select * from public.manage_player_form($1,$2,$3)',[user,action,form])).rows[0];
    await as(student);
    for(const invalid of [0,6]) await assert.rejects(request(invalid),/Form 1 to Form 5/);
    const pending=await request(2);
    assert.equal(pending.form_status,'pending');
    assert.equal(pending.requested_form_level,2);
    assert.equal(pending.approved_form_level,null);
    assert.equal((await db.query('select form_status from public.player_profiles where user_id=$1',[student])).rows[0].form_status,'pending');
    await assert.rejects(manage(student,'approve',2),/Only an allowlisted teacher/);
    await assert.rejects(db.exec('update public.player_profiles set approved_form_level=5'),/permission denied/);
    await assert.rejects(db.exec('insert into public.player_form_assignment_history(user_id,changed_by,action,new_form_level,effective_week_start) values(gen_random_uuid(),gen_random_uuid(),\'approve\',5,current_date)'),/permission denied/);
    await db.query("select public.record_vocabulary_attempt('w1','quiz',true,$1)",[randomUUID()]);
    await as(other);
    assert.equal((await db.query('select count(*)::int as n from public.player_profiles')).rows[0].n,1);
    await assert.rejects(manage(student,'approve',2),/Only an allowlisted teacher/);
    await as(teacher);
    const approved=await manage(student,'approve',2);
    assert.equal(approved.form_status,'approved');
    assert.equal(approved.approved_form_level,2);
    assert.equal((await db.query('select count(*)::int as n from public.player_profiles')).rows[0].n,2);
    assert.equal((await db.query('select count(*)::int as n from public.player_form_assignment_history')).rows[0].n,1);
    await as(student);
    await assert.rejects(request(3),/Only a teacher can change/);
    assert.equal((await db.query('select approved_form_level from public.player_profiles where user_id=$1',[student])).rows[0].approved_form_level,2);
    assert.equal((await db.query('select count(*)::int as n from public.player_profiles')).rows[0].n,1);
    assert.equal((await db.query('select count(*)::int as n from public.player_form_assignment_history')).rows[0].n,0);
    assert.equal((await db.query('select public.get_my_xp_summary() as value')).rows[0].value.weekly_xp,5);
    await as(teacher);
    const changed=await manage(student,'change',3);
    assert.equal(changed.approved_form_level,3);
    assert.equal((await db.query('select count(*)::int as n from public.player_form_assignment_history')).rows[0].n,2);
    await db.exec('reset role');
    const currentWeek=(await db.query("select date_trunc('week',now() at time zone 'Asia/Kuala_Lumpur')::date as week")).rows[0].week;
    const nowForm=(await db.query('select public.player_form_for_week($1,$2) as form',[student,currentWeek])).rows[0].form;
    const nextForm=(await db.query('select public.player_form_for_week($1,$2::date+7) as form',[student,currentWeek])).rows[0].form;
    assert.equal(nowForm,2);
    assert.equal(nextForm,3);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts where user_id=$1',[student])).rows[0].n,1);
    const audit=(await db.query('select changed_by,action,new_form_level,effective_week_start from public.player_form_assignment_history where user_id=$1 order by id',[student])).rows;
    assert.equal(audit[0].changed_by,teacher);
    assert.deepEqual(audit.map(row=>row.action),['approve','change']);
    assert.equal(audit[1].effective_week_start.toISOString().slice(0,10),new Date(Date.parse(currentWeek)+7*86400000).toISOString().slice(0,10));
    await db.exec('set role authenticated');
    await as(other);
    assert.equal((await request(5)).form_status,'pending');
    await as(teacher);
    assert.equal((await manage(other,'reject')).form_status,'rejected');
    await as(other);
    assert.equal((await request(1)).requested_form_level,1);
    await as(teacher);
    assert.equal((await manage(other,'approve')).approved_form_level,1);
  } finally {await db.close();}
});
