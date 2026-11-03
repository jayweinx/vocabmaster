import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const migration = (name) => readFile(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8');

test('SQL migration enforces unique content XP, history, idempotency, and private reads', async () => {
  const db = new PGlite();
  try {
    // Minimal Supabase Auth/library stand-ins. Production policies/functions are
    // installed by the migrations themselves, then executed as authenticated.
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users (id uuid primary key, is_anonymous boolean not null default true);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      create function auth.jwt() returns jsonb language sql stable as $$
        select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
      $$;
      create table public.teacher_users(user_id uuid primary key references auth.users(id));
      create function public.is_teacher() returns boolean language sql stable security definer set search_path = '' as $$
        select exists(select 1 from public.teacher_users where user_id = auth.uid());
      $$;
      create table public.words(id text primary key, word text not null);
      grant usage on schema public, auth to anon, authenticated;
      grant select on public.words to anon, authenticated;
    `);
    await db.exec(await migration('20261102000000_player_profiles.sql'));
    await db.exec(await migration('20261103000000_unique_vocabulary_xp.sql'));

    const playerA = randomUUID();
    const playerB = randomUUID();
    const teacher = randomUUID();
    await db.query('insert into auth.users(id,is_anonymous) values ($1,true),($2,true),($3,false)', [playerA, playerB, teacher]);
    await db.query("insert into public.player_profiles(user_id,display_name,display_name_key) values ($1,'Alpha','alpha'),($2,'Bravo','bravo')", [playerA, playerB]);
    await db.query('insert into public.teacher_users(user_id) values ($1)', [teacher]);
    await db.exec("insert into public.words(id,word) values ('w1','  OVERSPENDING  '),('w2','overspending'),('w3','Keep   Savings Goals On Track'),('w4','wrong-only'),('w5','don''t'),('w6','dont')");

    const normalized = (await db.query("select public.normalize_vocab_content('  Keep   Savings Goals On Track  ') as key")).rows[0].key;
    assert.equal(normalized, 'keep savings goals on track');
    const punctuation = (await db.query("select public.normalize_vocab_content('don''t') as a, public.normalize_vocab_content('dont') as b")).rows[0];
    assert.notEqual(punctuation.a, punctuation.b);
    const boundary = (await db.query(`select
      date_trunc('week', timestamptz '2026-11-01 15:59:59+00' at time zone 'Asia/Kuala_Lumpur')::date as sunday,
      date_trunc('week', timestamptz '2026-11-01 16:00:00+00' at time zone 'Asia/Kuala_Lumpur')::date as monday`)).rows[0];
    assert.equal(boundary.sunday.toISOString().slice(0, 10), '2026-10-26');
    assert.equal(boundary.monday.toISOString().slice(0, 10), '2026-11-02');

    // A prior Malaysia week does not consume this week's allowance.
    await db.query(`insert into public.player_vocab_weekly(user_id,week_start,content_key,source_word_id,xp_earned,attempt_count,correct_count)
      values ($1,date_trunc('week', now() at time zone 'Asia/Kuala_Lumpur')::date - 7,'overspending','w1',5,1,1)`, [playerA]);
    await db.exec('set role authenticated');
    const as = (userId) => db.query("select set_config('request.jwt.claim.sub',$1,false)", [userId]);
    await as(playerA);
    const record = async (word, mode, correct, id = randomUUID()) =>
      (await db.query('select public.record_vocabulary_attempt($1,$2,$3,$4) as result', [word, mode, correct, id])).rows[0].result;

    const firstId = randomUUID();
    const first = await record('w1', 'quiz', true, firstId);
    const replay = await record('w1', 'quiz', true, firstId);
    const sameContentOtherId = await record('w2', 'maze', true);
    const wrong = await record('w3', 'rpg', false);
    const wrongAgain = await record('w3', 'spelling', false);
    const recovered = await record('w3', 'quiz', true);
    const afterRecovery = await record('w3', 'maze', true);
    const wrongOnly = await record('w4', 'quiz', false);
    assert.equal(first.awarded_xp, 5);
    assert.deepEqual(replay, first);
    assert.equal(sameContentOtherId.awarded_xp, 0);
    assert.equal(wrong.awarded_xp, 0);
    assert.equal(wrongAgain.awarded_xp, 0);
    assert.equal(recovered.awarded_xp, 5);
    assert.equal(recovered.recovered, true);
    assert.equal(afterRecovery.awarded_xp, 0);
    assert.equal(wrongOnly.awarded_xp, 0);

    const summary = (await db.query('select public.get_my_xp_summary() as result')).rows[0].result;
    assert.equal(summary.weekly_xp, 10);
    assert.equal(summary.unique_vocab_credited, 2);
    assert.equal(summary.weekly_attempts, 7);
    const ledger = (await db.query('select content_key,xp_earned,attempt_count,correct_count,wrong_count,recovered from public.player_vocab_weekly order by content_key')).rows;
    assert.ok(ledger.some(row => row.content_key === 'overspending' && row.attempt_count === 2));
    assert.equal(ledger.find(row => row.content_key === 'keep savings goals on track').recovered, true);
    const history = (await db.query('select correct,xp_awarded from public.learning_attempts order by id')).rows;
    assert.equal(history.length, 7);
    assert.ok(history.filter(row => !row.correct).every(row => row.xp_awarded === 0));
    await assert.rejects(record('w2', 'quiz', true, firstId), /Attempt ID was already used/);
    await assert.rejects(record('w1', 'flashcards', true), /Invalid vocabulary attempt/);
    await assert.rejects(record('missing', 'quiz', true), /Vocabulary word not found/);

    await as(playerB);
    const otherSummary = (await db.query('select public.get_my_xp_summary() as result')).rows[0].result;
    assert.equal(otherSummary.weekly_xp, 0);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts')).rows[0].n, 0);
    for (const sql of [
      "insert into public.player_vocab_weekly(user_id,week_start,content_key,source_word_id) values ('00000000-0000-0000-0000-000000000000',current_date,'fake','w1')",
      'update public.player_vocab_weekly set xp_earned=5',
      "insert into public.learning_attempts(client_attempt_id,user_id,word_id,content_key,mode,correct,xp_awarded,week_start,response) values (gen_random_uuid(),'00000000-0000-0000-0000-000000000000','w1','fake','quiz',true,5,current_date,'{}')",
    ]) await assert.rejects(db.exec(sql));

    await as(teacher);
    assert.equal((await db.query('select count(*)::int as n from public.learning_attempts')).rows[0].n, 7);
    await assert.rejects(record('w1', 'quiz', true), /A player profile is required/);
  } finally {
    await db.close();
  }
});
