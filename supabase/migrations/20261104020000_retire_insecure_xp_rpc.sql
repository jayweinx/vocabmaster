-- Phase 2.5 B: apply ONLY after the secure client is deployed and live verified.
-- The old boolean-based RPC must no longer be independently callable.
begin;
revoke all on function public.record_vocabulary_attempt(text,text,boolean,uuid)
  from public, anon, authenticated;
drop function public.record_vocabulary_attempt(text,text,boolean,uuid);
notify pgrst, 'reload schema';
commit;
