# Phase 2 unique vocabulary XP

## Production setup

Apply `supabase/migrations/20261103000000_unique_vocabulary_xp.sql` **after** the already-applied Phase 1 player-profile migration. This repository is not linked to a Supabase CLI project, so creating this file does not change production. In the VocabMaster Supabase project, open **SQL Editor → New**, paste the entire migration, and click **Run** once. The expected result is `Success. No rows returned.` Do not edit or reapply the Phase 1 migration.

Verify the new objects with this read-only query:

```sql
select
  to_regclass('public.player_vocab_weekly') as weekly_table,
  to_regclass('public.learning_attempts') as attempt_table,
  to_regprocedure('public.record_vocabulary_attempt(text,text,boolean,uuid)') as record_rpc,
  to_regprocedure('public.get_my_xp_summary()') as summary_rpc;
```

All four columns should be populated. After the application code is deployed, use a temporary anonymous player to verify a correct answer earns 5 XP, the same normalized word earns 0 more that Malaysia week, and a wrong answer earns 0 before a later correct answer earns 5. Confirm the profile's weekly XP survives a refresh. Delete only the identified QA player and linked data afterward; do not delete real student records.

## Rules

- The database derives the player from `auth.uid()`, the vocabulary text from `public.words.word`, and Monday's week start from `Asia/Kuala_Lumpur`. The browser sends a word ID, mode, correctness, and an idempotency UUID. It does not send an XP amount, content key, week, or authoritative player ID.
- Vocabulary content is trimmed, repeated whitespace collapsed, and lowercased. Meaningful punctuation remains. The primary key `(user_id, week_start, content_key)` merges duplicate word IDs and all four active modes: Quiz, Spelling, Maze, and RPG.
- **Correct first:** 5 XP. **Wrong first or wrong again:** 0 XP, with every wrong attempt recorded. **Later correct after wrong:** 5 XP and `recovered=true`. **After the first correct that week:** 0 additional XP. One content item contributes at most 5 XP per player per Malaysia week.
- Example: `overspending` correct on Monday earns 5; correct again in any mode that week earns 0. If wrong on Monday and Wednesday, both attempts earn 0; correct on Friday earns 5 and marks recovery. If never correct that week, its XP remains 0.
- Game score, coins, combos, Maze dots, and boss rewards remain separate from learning XP. Flashcards stay study-only. No leaderboard, daily cap, streak, shop, or rewards are added in Phase 2.
- The audit table keeps every confirmed attempt, including wrong and repeated attempts. Retrying the same `client_attempt_id` returns its stored original response without another history row or XP change. The browser queue stores unsent attempts for the current local player, but only the database awards XP.

## Security and limits

The new tables enable RLS. Players can read only their own rows; allowlisted teachers can read them. Browser roles have no direct INSERT, UPDATE, or DELETE grants. The recording RPC checks the current profile, locks that profile row for concurrent submissions, and writes the ledger and audit in one transaction. The summary RPC reports the current Malaysia week without accepting a player ID.

Correctness is supplied by the existing game client. The server enforces identity, content identity, idempotency, and the weekly cap, but it cannot independently prove that a browser-reported answer was correct. A future public leaderboard should consider server-verifiable answer evidence and abuse controls before treating XP as competition-grade.

The local retry queue does not determine XP. If XP sync fails, practice continues and the same attempt is retried on the next online event or player session restore. An attempt synced after a Malaysia week boundary belongs to the week when the server receives it; the browser's queued timestamp cannot override the week. A result screen reports only XP confirmed by the server during that activity; pending offline awards may appear in the profile summary after they sync later.

## Local checks

Run `node --test tests/*.test.js` and `npm run build`. The SQL test uses isolated PGlite to execute both migrations and exercise RPC behavior and RLS. It is not a substitute for checking the production Supabase settings and live application after applying the migration.
