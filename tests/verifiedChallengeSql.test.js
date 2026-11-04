import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

test('verified challenges grade actual answers and preserve the weekly XP cap', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key,is_anonymous boolean not null default true);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
      create table public.teacher_users(user_id uuid primary key references auth.users(id));
      create function public.is_teacher() returns boolean language sql stable security definer set search_path='' as $$
        select exists(select 1 from public.teacher_users where user_id=auth.uid()) $$;
      create table public.words(id text primary key,word text not null,meaning text not null default '',mandarin text not null default '',folder_id text);
      grant usage on schema public,auth to anon,authenticated;
      grant select on public.words to anon,authenticated;
    `);
    for (const file of ['20261102000000_player_profiles.sql','20261103000000_unique_vocabulary_xp.sql','20261104000000_verified_vocabulary_challenges.sql']) {
      await db.exec(await migration(file));
    }
    const a=randomUUID(), b=randomUUID(), c=randomUUID();
    await db.query('insert into auth.users(id) values($1),($2),($3)',[a,b,c]);
    await db.query("insert into public.player_profiles(user_id,display_name,display_name_key) values($1,'Alpha','alpha'),($2,'Bravo','bravo'),($3,'Charlie','charlie')",[a,b,c]);
    await db.exec("insert into public.words(id,word,meaning,mandarin) values ('w1','overspending','spending too much','超支'),('w2',' OVERSPENDING ','spending too much','超支'),('w3','save money every day','save regularly','每天存钱'),('w4','budget','money plan','预算'),('w5','frugal','careful with money','节俭'),('w6','Save, save now!','act immediately','立刻存钱')");
    await db.exec('set role authenticated');
    const as=async(id)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
    const start=async(word,type,mode='quiz',pairs=null)=>(await db.query('select public.start_vocabulary_challenge($1,$2,$3,$4) as value',[word,mode,type,pairs])).rows[0].value;
    const submit=async(challenge,answer,id=randomUUID())=>(await db.query('select public.submit_vocabulary_challenge($1,$2::jsonb,$3) as value',[challenge.challenge_id,JSON.stringify(answer),id])).rows[0].value;
    await as(a);
    const first=await start('w1','WORD_TO_MEANING');
    assert.equal(first.options.length,4);
    assert.ok(first.options.every(option=>!('word' in option)));
    assert.ok(!('answer_key' in first));
    await assert.rejects(submit(first,{correct:true,xp:999}),/Answer must be text/);
    const wrongOption=first.options.find(option=>option.meaning!=='spending too much');
    assert.ok(wrongOption);
    const wrong=await submit(first,wrongOption.token);
    assert.equal(wrong.correct,false);
    assert.equal(wrong.awarded_xp,0);
    const recovery=await start('w1','MEANING_TO_WORD','maze');
    const recoveryOption=recovery.options.find(option=>option.word==='overspending');
    const requestId=randomUUID();
    const recovered=await submit(recovery,recoveryOption.token,requestId);
    assert.equal(recovered.correct,true);
    assert.equal(recovered.awarded_xp,5);
    assert.equal(recovered.items[0].recovered,true);
    assert.deepEqual(await submit(recovery,recoveryOption.token,requestId),recovered);
    await assert.rejects(submit(recovery,'different-answer',requestId),/already been submitted/);
    await assert.rejects(submit(recovery,recoveryOption.token,randomUUID()),/already been submitted/);
    const duplicate=await start('w2','AUDIO_TO_MEANING','rpg');
    const duplicateOption=duplicate.options.find(option=>option.meaning==='spending too much');
    assert.equal((await submit(duplicate,duplicateOption.token)).awarded_xp,0);

    const spelling=await start('w4','SPELLING','spelling');
    assert.equal((await submit(spelling,' B U D G E T ')).awarded_xp,5);
    const sentence=await start('w3','SENTENCE_BUILDER','quiz');
    assert.equal(sentence.options.length,4);
    assert.equal(new Set(sentence.options.map(tile=>tile.id)).size,4);
    assert.ok(sentence.options.every(tile=>/^[0-9a-f-]{36}$/.test(tile.id)));
    assert.equal((await submit(sentence,'save  money every day')).awarded_xp,5);
    await assert.rejects(start('w4','SENTENCE_BUILDER'),/more than two words/);
    const audioWord=await start('w4','AUDIO_TO_WORD','quiz');
    assert.deepEqual(audioWord.prompt,{audio:true});
    assert.ok(audioWord.options.every(option=>!('meaning' in option)));
    assert.equal((await submit(audioWord,audioWord.options.find(option=>option.word==='budget').token)).awarded_xp,0);

    const matching=await start('w3','MATCH','rpg',['w3','w4','w5']);
    const mapping={};
    for (const pair of matching.prompt.pairs) {
      const meanings={w3:'save regularly',w4:'money plan',w5:'careful with money'};
      mapping[pair.id]=matching.options.find(o=>o.meaning===meanings[pair.id]).token;
    }
    const match=await submit(matching,mapping);
    assert.equal(match.correct,true);
    assert.equal(match.items.length,3);
    assert.equal(match.awarded_xp,5); // w3 and w4 were already credited.
    assert.equal((await db.query('select public.get_my_xp_summary() as value')).rows[0].value.weekly_xp,20);
    const partial=await start('w3','MATCH','rpg',['w3','w4','w5']);
    const partialMap={...mapping};
    partialMap.w5=partial.options.find(option=>option.meaning==='money plan').token;
    partialMap.w3=partial.options.find(option=>option.meaning==='save regularly').token;
    partialMap.w4=partial.options.find(option=>option.meaning==='money plan').token;
    const partialResult=await submit(partial,partialMap);
    assert.equal(partialResult.correct,false);
    assert.equal(partialResult.items.find(item=>item.word_id==='w5').correct,false);
    assert.equal(partialResult.awarded_xp,0);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts')).rows[0].n,12);

    const expired=await start('w4','SPELLING','spelling');
    const edited=await start('w4','SPELLING','spelling');
    await db.exec('reset role');
    await db.query("update vocab_private.vocabulary_challenges set expires_at=now()-interval '1 second' where id=$1",[expired.challenge_id]);
    await db.exec("update public.words set meaning='new meaning' where id='w4'");
    await db.exec('set role authenticated');
    await as(a);
    await assert.rejects(submit(expired,'budget'),/Challenge expired/);
    await assert.rejects(submit(edited,'budget'),/Vocabulary changed during challenge/);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts')).rows[0].n,12);
    await db.exec('reset role');
    await db.exec("update public.words set meaning='money plan' where id='w4'");
    await db.exec('set role authenticated');

    await as(b);
    await assert.rejects(submit(first,wrongOption.token),/not found for this player/);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts')).rows[0].n,0);
    const freshMatch=await start('w3','MATCH','rpg',['w3','w4','w5']);
    const freshMap={};
    const meaningByWord={w3:'save regularly',w4:'money plan',w5:'careful with money'};
    for (const wordId of ['w3','w4']) freshMap[wordId]=freshMatch.options.find(option=>option.meaning===meaningByWord[wordId]).token;
    freshMap.w5=freshMatch.options.find(option=>option.meaning==='money plan').token;
    const freshResult=await submit(freshMatch,freshMap);
    assert.equal(freshResult.awarded_xp,10);
    assert.deepEqual(freshResult.items.map(item=>item.awarded_xp),[5,5,0]);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts')).rows[0].n,3);
    await assert.rejects(db.exec('select * from vocab_private.vocabulary_challenges'),/permission denied/);
    await assert.rejects(db.exec('update public.player_vocab_weekly set xp_earned=5'),/permission denied/);
    await as(c);
    await db.query("select public.record_vocabulary_attempt('w4','quiz',true,$1)",[randomUUID()]);
    const legacyWrong=await start('w4','WORD_TO_MEANING');
    const legacyWrongOption=legacyWrong.options.find(option=>option.meaning!=='money plan');
    assert.ok(legacyWrongOption);
    assert.equal((await submit(legacyWrong,legacyWrongOption.token)).awarded_xp,0);
    assert.equal((await db.query("select verified_xp_earned from public.player_vocab_weekly where content_key='budget'")).rows[0].verified_xp_earned,0);
    const legacyThenVerified=await start('w4','MEANING_TO_WORD');
    const verifiedResult=await submit(legacyThenVerified,legacyThenVerified.options.find(option=>option.word==='budget').token);
    assert.equal(verifiedResult.awarded_xp,0);
    const migratedRow=(await db.query("select xp_earned,verified_xp_earned from public.player_vocab_weekly where content_key='budget'")).rows[0];
    assert.equal(migratedRow.xp_earned,5);
    assert.equal(migratedRow.verified_xp_earned,5);
    const punctuationWrong=await start('w6','SENTENCE_BUILDER');
    assert.equal((await submit(punctuationWrong,'Save, now! save')).awarded_xp,0);
    const punctuationRight=await start('w6','SENTENCE_BUILDER');
    assert.equal((await submit(punctuationRight,'Save,   save now!')).awarded_xp,5);
    const rateSubmit=await start('w4','SPELLING','spelling');
    await db.exec('reset role');
    await db.query(`insert into vocab_private.vocabulary_challenges
      (user_id,mode,question_type,target_word_ids,source_snapshot,prompt,options,answer_key,expires_at,consumed_at)
      select c.user_id,c.mode,c.question_type,c.target_word_ids,c.source_snapshot,c.prompt,c.options,c.answer_key,c.expires_at,now()
      from vocab_private.vocabulary_challenges c cross join generate_series(1,120)
      where c.id=$1`,[legacyWrong.challenge_id]);
    await db.exec('set role authenticated');
    await as(c);
    await assert.rejects(start('w4','SPELLING','spelling'),/Too many open vocabulary challenges|Too many open vocabulary challenges|Too many/);
    await assert.rejects(submit(rateSubmit,'budget'),/Too many challenge submissions/);
    await db.exec('reset role');
    await db.exec(await migration('20261104020000_retire_insecure_xp_rpc.sql'));
    await db.exec('set role authenticated');
    await as(a);
    await assert.rejects(db.query("select public.record_vocabulary_attempt('w1','quiz',true,$1)",[randomUUID()]),/does not exist/);
    const afterRetirement=await start('w1','WORD_TO_MEANING');
    assert.equal((await submit(afterRetirement,afterRetirement.options.find(option=>option.meaning==='spending too much').token)).awarded_xp,0);
  } finally { await db.close(); }
});
