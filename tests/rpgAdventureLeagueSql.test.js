import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
const migration = name => readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8');
test('RPG league assigns fixed grade-specific missions, verifies answers, caps XP and protects peer identities',async()=>{
 const db=new PGlite();
 try {
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key,is_anonymous boolean not null default true);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
    create table public.teacher_users(user_id uuid primary key references auth.users(id));
    create function public.is_teacher() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.teacher_users where user_id=auth.uid()) $$;
    create table public.folders(id text primary key,name text not null,parent_id text);
    create table public.words(id text primary key,word text not null,meaning text not null default '',mandarin text not null default '',folder_id text);
    grant usage on schema public,auth to anon,authenticated;
    grant select on public.words to anon,authenticated;
    insert into public.folders values ('f1','Form 1',null),('f1-sub','Unit','f1'),('f4','Form 4',null),('f2','Form 2',null);
    insert into public.words(id,word,meaning,folder_id) select 'w'||i,'word '||i,'meaning '||i,'f1-sub' from generate_series(1,65) i;
    insert into public.words(id,word,meaning,folder_id) select 'advanced'||i,'advanced '||i,'advanced meaning '||i,'f4' from generate_series(1,65) i;
    insert into public.words(id,word,meaning,folder_id) values('dup',' WORD 1 ','other meaning','f1-sub');
  `);
  for(const name of ['20261102000000_player_profiles.sql','20261103000000_unique_vocabulary_xp.sql','20261104000000_verified_vocabulary_challenges.sql','20261104010000_player_form_assignments.sql','20261104020000_retire_insecure_xp_rpc.sql','20261222133041_rpg_adventure_league.sql']) await db.exec(await migration(name));
  const a=randomUUID(),b=randomUUID(),c=randomUUID(),d=randomUUID(),e=randomUUID();
  for(const [index,id,form] of [[1,a,1],[2,b,1],[3,c,4],[4,d,2],[5,e,null]]){
   await db.query('insert into auth.users(id) values($1)',[id]);
   await db.query('insert into public.player_profiles(user_id,display_name,display_name_key,form_status,approved_form_level) values($1,$2,$3,$4,$5)',[id,'Student '+index,'student '+index,form?'approved':'unassigned',form]);
   if(form)await db.query(`insert into public.player_form_assignment_history(user_id,changed_by,action,new_form_level,effective_week_start) values($1,$1,'approve',$2,date_trunc('week',now() at time zone 'Asia/Kuala_Lumpur')::date)`,[id,form]);
  }
  await db.exec('set role authenticated');
  const as=id=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  const board=async()=>(await db.query('select public.get_rpg_adventure() value')).rows[0].value;
  const start=async(word,mode='rpg')=>(await db.query("select public.start_vocabulary_challenge($1,$2,'WORD_TO_MEANING',null) value",[word,mode])).rows[0].value;
  const submit=async(ch,token,id=randomUUID())=>(await db.query('select public.submit_vocabulary_challenge($1,$2::jsonb,$3) value',[ch.challenge_id,JSON.stringify(token),id])).rows[0].value;
  const answer=async(task,mode='rpg',correct=true)=>{const ch=await start(task.word_id,mode);const option=ch.options.find(o=>(o.meaning===task.meaning)===correct);return submit(ch,option.token)};
  await as(a);
  let x=await board();
  assert.equal(x.status,'ready');assert.equal(x.tasks.length,8);assert.ok(x.tasks.every(t=>t.kind==='learn'&&!t.completed));
  assert.ok(x.tasks.every(t=>!t.word_id.startsWith('advanced')));
  assert.deepEqual((await board()).tasks,x.tasks,'no reroll');
  assert.equal(x.today_xp,0);
  const first=x.tasks[0];
  await answer(first,'quiz');assert.equal((await board()).today_xp,0,'non RPG never ranks');
  await answer(first,'rpg',false);assert.equal((await board()).today_xp,0,'wrong never ranks');
  await answer(first);assert.equal((await board()).today_xp,5,'verified correct earns five even after quiz awarded learning XP');
  await answer(first);assert.equal((await board()).today_xp,5,'repeat never ranks');
  const unrelated=Array.from({length:65},(_,i)=>'w'+(i+1)).find(id=>!x.tasks.some(t=>t.word_id===id));
  await answer({word_id:unrelated,meaning:'meaning '+unrelated.slice(1)});
  assert.equal((await board()).today_xp,5,'unassigned vocabulary never ranks');
  for(const task of x.tasks.slice(1))await answer(task);
  x=await board();assert.equal(x.today_xp,40);assert.equal(x.weekly_xp,40);assert.equal(x.rank,1);assert.equal(x.badges.explorer,true);
  assert.ok(x.tasks.every(t=>t.completed));
  assert.equal(x.top[0].name,'You');
  await assert.rejects(db.exec('select * from vocab_private.rpg_adventure_tasks'),/permission denied/);
  await assert.rejects(db.exec('update public.learning_attempts set correct=true'),/permission denied/);
  await as(b);
  // Seed three genuinely verified successes with 25-hour-old dates, and one
  // recent success (not eligible for a spaced review). No daily board yet.
  for(let i=1;i<=4;i++)await answer({word_id:'w'+(i+10),meaning:'meaning '+(i+10)});
  await db.exec('reset role');
  await db.query("update public.learning_attempts set created_at=now()-interval '25 hours' where user_id=$1 and word_id in ('w11','w12','w13')",[b]);
  await db.exec('set role authenticated');await as(b);
  let y=await board();
  assert.equal(y.tasks.filter(t=>t.kind==='review').length,3);
  assert.ok(y.tasks.filter(t=>t.kind==='review').every(t=>['w11','w12','w13'].includes(t.word_id)));
  assert.equal(y.tasks.filter(t=>t.kind==='learn').length,5);
  assert.equal(y.top[0].xp,40);assert.match(y.top[0].name,/^Explorer [A-F0-9]{6}$/);
  assert.ok(!JSON.stringify(y.top).includes(a));assert.ok(!JSON.stringify(y.top).includes('Student'));
  for(const task of y.tasks.filter(t=>t.kind==='review'))await answer(task);
  assert.equal((await board()).today_xp,15);assert.equal((await board()).badges.memory_master,true);
  for(const task of y.tasks.filter(t=>t.kind==='learn'))await answer(task);
  y=await board();assert.equal(y.rank,1,'tie shares rank');assert.deepEqual(y.top.map(p=>p.rank),[1,1]);
  await as(c);let z=await board();assert.equal(z.form_level,4);assert.equal(z.top.length,0);assert.ok(z.tasks.every(t=>t.word_id.startsWith('advanced')));
  await as(d);assert.equal((await board()).status,'insufficient_words');
  await as(e);assert.equal((await board()).status,'unassigned');
  await db.exec('reset role');
  // Admin-only fixture for seven days of varied verified credits. Best five:
  // 40+40+40+40+40=200; more days can never increase the weekly cap.
  await db.query(`insert into vocab_private.rpg_adventure_days(user_id,day,week_start,form_level)
    select $1, (date_trunc('week',now() at time zone 'Asia/Kuala_Lumpur')::date+i),
    date_trunc('week',now() at time zone 'Asia/Kuala_Lumpur')::date,4 from generate_series(0,6) i
    on conflict do nothing`,[c]);
  await db.query(`update vocab_private.rpg_adventure_tasks set completed_at=now(),challenge_id=gen_random_uuid() where user_id=$1`,[c]);
  await db.query(`insert into vocab_private.rpg_adventure_tasks(user_id,day,week_start,slot,kind,content_key,word_id,completed_at,challenge_id)
    select d.user_id,d.day,d.week_start,s,'learn','fixture-'||d.day||'-'||s,'fixture',now(),gen_random_uuid()
    from vocab_private.rpg_adventure_days d cross join generate_series(1,8) s where d.user_id=$1
    on conflict do nothing`,[c]);
  const cap=(await db.query('select weekly_xp,active_days from vocab_private.rpg_adventure_week_scores where user_id=$1',[c])).rows[0];
  assert.equal(cap.weekly_xp,200);assert.equal(cap.active_days,7);
  await db.exec('set role authenticated');await as(c);z=await board();assert.equal(z.weekly_xp,200);assert.equal(z.badges.legend,true);assert.equal(z.badges.consistent_explorer,true);
  await db.exec('reset role');await db.exec('set role anon');
  await assert.rejects(db.query('select public.get_rpg_adventure()'),/permission denied/);
 } finally {await db.close();}
});
