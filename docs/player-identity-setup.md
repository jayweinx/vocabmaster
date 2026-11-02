# Phase 1 player identity setup

## Deployment state

The SQL migration in `supabase/migrations/20261102000000_player_profiles.sql` has **not** been applied to the production Supabase project. A read-only check on 2026-11-02 found that `public.player_profiles` did not exist. The production **Anonymous Sign-Ins** setting could not be verified from the public auth settings endpoint. Source code alone does not activate player identity.

Until the migration is applied, the app detects the missing `player_identity_ready()` RPC and continues to offer the existing library, study screens, and games in guest mode, with a setup-pending banner. It does not claim that a guest name is a cloud identity. Other readiness, profile, or auth errors show a retry screen or an inline onboarding error.

## One-time Supabase admin setup

1. Back up the database and confirm `supabase/schema.sql` is already applied, including `public.is_teacher()` and the `teacher_users` allowlist.
2. In the intended Supabase project's SQL Editor, apply `supabase/migrations/20261102000000_player_profiles.sql` once. Confirm it completes successfully. Do not expose a service role key in the browser build.
3. In Supabase Dashboard → Authentication → Providers → Anonymous Sign-Ins, enable anonymous sign-ins. Check the current project setting directly in the Dashboard; the public `/auth/v1/settings` response does not establish whether it is enabled.
4. Test in a fresh browser: enter a name, confirm it, reload to verify it is restored, and confirm a second fresh browser cannot claim the same name with different case or spacing.
5. Test the existing teacher login and a non-allowlisted account. Verify students can read folders and words, but cannot write them or edit profile rows directly. Verify teacher writes still work.

If Anonymous Sign-Ins is disabled after the migration, the confirmation step shows the Supabase auth failure and lets the student retry. Admin action is required; the UI does not silently create a local identity.

## Data and security rules

- Supabase `auth.uid()` is the player ID. The browser never chooses a profile ID.
- `display_name_key` is unique after trimming, collapsing spaces, and lowercasing the name. The database validates names at 2–20 characters with no line breaks.
- Authenticated players can read their own row. Allowlisted teachers can read profile rows. Browser roles have no direct profile insert, update, or delete grants; creation uses the narrowly scoped `create_player_profile()` RPC.
- A created name is locked in Phase 1. The optional `change_player_name()` RPC requires an existing `name_change_tokens` balance and spends one token atomically, but this phase exposes no UI or browser path to award tokens.
- Existing `evm_user` local storage is read only as a prefill suggestion. It is not treated as a cloud identity or written back after onboarding.
- Anonymous sessions persist in the same browser while its auth storage remains. There is no cross-device recovery in this phase. Teacher login in the same browser can replace an anonymous session; use another browser for teacher work if the player identity must remain accessible.

## Local verification

Run `node --test tests/playerIdentity.test.js`, the existing test suite, and `npm run build`. Live RLS and RPC behavior must be verified against a disposable Supabase project or the configured production project after the migration. A successful frontend build does not prove the migration or auth setting is live.
