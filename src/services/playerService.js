import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isAnonymousPlayerSession, normalizePlayerName, playerNameError } from './playerIdentity';

export async function checkPlayerIdentityAvailability() {
  if (!isSupabaseConfigured || !supabase) return { available: false, reason: 'Cloud setup is required.' };
  const { data, error } = await supabase.rpc('player_identity_ready');
  if (error) {
    if (error.code === 'PGRST202' || error.code === '42883') {
      return { available: false, reason: 'Player identity setup is pending. Study and games remain available.' };
    }
    throw new Error(`Could not check player identity setup: ${error.message}`);
  }
  return { available: data === true, reason: data === true ? '' : 'Player identity setup is pending. Study and games remain available.' };
}

export async function loadPlayerProfile(userId) {
  if (!userId || !supabase) return null;
  const { data, error } = await supabase.from('player_profiles')
    .select('user_id,display_name,name_change_tokens,created_at,last_seen_at,requested_form_level,approved_form_level,form_status,form_requested_at,form_approved_at,form_effective_week_start')
    .eq('user_id', userId).maybeSingle();
  if (error) throw new Error(`Could not load player profile: ${error.message}`);
  return data;
}

export async function createAnonymousPlayer(rawName) {
  const validationError = playerNameError(rawName);
  if (validationError) throw new Error(validationError);
  if (!supabase) throw new Error('Cloud setup is required before creating a player profile.');

  const current = await supabase.auth.getSession();
  if (current.error) throw new Error(`Could not check your session: ${current.error.message}`);
  let session = current.data.session;
  if (session?.user && !isAnonymousPlayerSession(session)) {
    throw new Error('A signed-in account is active. Sign out of that account before creating a student profile.');
  }
  if (!session) {
    const signIn = await supabase.auth.signInAnonymously();
    if (signIn.error) {
      throw new Error(`Could not create an anonymous player session. ${signIn.error.message} Check Supabase Dashboard → Authentication → Providers → Anonymous Sign-Ins.`);
    }
    session = signIn.data.session;
  }
  if (!session?.user?.id || !isAnonymousPlayerSession(session)) {
    throw new Error('The anonymous player session could not be confirmed. Please retry.');
  }

  const { data, error } = await supabase.rpc('create_player_profile', { raw_name: normalizePlayerName(rawName) });
  if (error) {
    if (error.code === '23505') throw new Error('This player name is already taken. Try another one.');
    throw new Error(`Could not save your player profile: ${error.message}`);
  }
  if (!data?.user_id || data.user_id !== session.user.id) {
    throw new Error('The saved player profile did not match your session. Please reload and retry.');
  }
  return { session, profile: data };
}

export async function touchPlayerLastSeen() {
  if (!supabase) return;
  await supabase.rpc('touch_player_last_seen');
}
