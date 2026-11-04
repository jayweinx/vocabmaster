import { supabase } from '../lib/supabase';

export async function requestPlayerForm(formLevel) {
  if (!Number.isInteger(formLevel) || formLevel < 1 || formLevel > 5) throw new Error('Choose Form 1 to Form 5.');
  if (!supabase) throw new Error('Cloud connection is unavailable.');
  const { data, error } = await supabase.rpc('request_player_form', { p_form_level: formLevel });
  if (error) throw new Error(error.message);
  return data;
}

export async function listStudentForms() {
  if (!supabase) throw new Error('Cloud connection is unavailable.');
  const { data, error } = await supabase.from('player_profiles')
    .select('user_id,display_name,requested_form_level,approved_form_level,form_status,form_requested_at,form_approved_at,form_effective_week_start')
    .order('display_name');
  if (error) throw new Error(error.message);
  return data || [];
}

export async function managePlayerForm(userId, action, formLevel = null) {
  if (!userId || !['approve','change','reject'].includes(action)) throw new Error('Invalid Form action.');
  if (formLevel !== null && (!Number.isInteger(formLevel) || formLevel < 1 || formLevel > 5)) throw new Error('Choose Form 1 to Form 5.');
  if (!supabase) throw new Error('Cloud connection is unavailable.');
  const { data, error } = await supabase.rpc('manage_player_form', {
    p_target_user_id: userId, p_action: action, p_form_level: formLevel,
  });
  if (error) throw new Error(error.message);
  return data;
}
