# Phase 2.5: verified XP and student Forms

## Production order

This repository has no linked Supabase migration runner. Use the VocabMaster
project's **SQL Editor → New** and follow this exact order. Each migration
should return **Success. No rows returned.** The existing Phase 1 and Phase 2
migrations must not be edited or rerun.

1. Run `supabase/migrations/20261104000000_verified_vocabulary_challenges.sql` (A1).
   This adds the private challenge store and secure start/submit RPCs. The old
   Phase 2 RPC remains callable so the currently deployed client keeps working.
2. Run `supabase/migrations/20261104010000_player_form_assignments.sql` (A2).
   This adds Form fields, effective-dated teacher history, request and teacher
   management RPCs. Existing profiles default to `unassigned`; XP rows are
   unchanged.
3. Verify A1 and A2 with the read-only query below. Then deploy the new client
   from `main` and confirm the GitHub Pages workflow succeeds.
4. On the live site, use an isolated QA player and teacher session to check
   challenge creation, actual-answer submission, +0 wrong, +5 first correct or
   recovery, +0 repeat, Form request, teacher approval, and profile refresh.
   Verify Quiz, Spelling, Maze, and RPG still play. Remove only identified QA
   users afterward.
5. **Only after the new client is live and verified**, run
   `supabase/migrations/20261104020000_retire_insecure_xp_rpc.sql` (B).
   This drops the old boolean-based RPC and reloads the PostgREST schema cache.
   Do not run B before step 4: the old deployed client would lose XP sync.
   The client release bumps the service-worker cache version; students with an
   already-open old tab should refresh to receive the new version before B.
6. Verify B with the second query below. An authenticated call to the old RPC
   must fail; a new secure challenge must still award XP.

### Verify A1 and A2

```sql
select
  to_regclass('vocab_private.vocabulary_challenges') as private_challenges,
  to_regclass('public.player_form_assignment_history') as form_history,
  to_regprocedure('public.start_vocabulary_challenge(text,text,text,text[])') as start_rpc,
  to_regprocedure('public.submit_vocabulary_challenge(uuid,jsonb,uuid)') as submit_rpc,
  to_regprocedure('public.request_player_form(smallint)') as request_form_rpc,
  to_regprocedure('public.manage_player_form(uuid,text,smallint)') as teacher_form_rpc;
```

Expected: one result row with all six columns populated.

### Verify B

```sql
select
  to_regprocedure('public.record_vocabulary_attempt(text,text,boolean,uuid)') as old_rpc,
  to_regprocedure('public.start_vocabulary_challenge(text,text,text,text[])') as start_rpc,
  to_regprocedure('public.submit_vocabulary_challenge(uuid,jsonb,uuid)') as submit_rpc;
```

Expected: `old_rpc` is `NULL`; `start_rpc` and `submit_rpc` are populated.

## Rules and safeguards

The server creates opaque answer tokens for choices and stores the correct key
in `vocab_private.vocabulary_challenges`. The browser submits an option token, typed
spelling, assembled sentence, or matching map. No XP amount, correctness
boolean, week, content key, or player ID is accepted as the grading authority.
The client uses server prompts and options when a challenge is available. When
challenge creation fails, the question remains playable with a visible
“Practice only” notice and no verified XP. Queued submissions keep the
challenge ID, actual answer, and idempotency ID; old `correct=true` queue entries
are discarded. XP appears only after a confirmed server result.

Challenges expire after six hours. Server limits are 80 challenge starts and
120 submissions per player per minute, plus 1,000 open challenges. These are
generous limits for normal practice. Expired or edited-word challenges award no
XP; students can continue the game. The database locks each player's profile
row and uses the existing one-row-per-content-per-week primary key, so the
maximum remains 5 XP for a normalized word in a Malaysia Monday-to-Sunday week.
Wrong answers earn zero, and a later correct answer can recover the five.
The existing `xp_earned` column remains the personal XP history. A new
`verified_xp_earned` column starts at zero for legacy rows and becomes five
only after a server-verified correct answer for that content and week. A
correct verified answer after a legacy +5 adds zero personal XP but marks that
content verified. Future rankings must sum `verified_xp_earned` and use the
effective Form history, never blindly sum legacy `xp_earned`.

Students request Form 1–5 but remain pending until an allowlisted teacher
approves. First approval becomes effective for grouping this Malaysia week.
Teacher reassignment updates the profile immediately but retains the previous
Form for the current week's ranking group; the new group begins next Monday.
The audit table records each teacher action and effective week. No leaderboard
UI or public player directory is added in this phase.

The shared vocabulary library remains readable in the browser. Server grading
blocks forged `correct=true` submissions and replay, but a determined student
can inspect the public library and script correct answers. A competitive
leaderboard would need additional abuse controls and a separate privacy review.

## Local checks

Run `node --test tests/*.test.js` and `npm run build`. SQL tests run against
PGlite with authenticated roles and RLS. They do not substitute for production
Supabase and live browser checks, especially for concurrent connections.
