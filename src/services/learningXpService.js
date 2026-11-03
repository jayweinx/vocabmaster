import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { addPendingLearningAttempt, readPendingLearningAttempts, removePendingLearningAttempt } from './learningXpQueue';

const MODES = new Set(['quiz', 'spelling', 'maze', 'rpg']);

const getStorage = () => {
  try { return typeof window === 'undefined' ? null : window.localStorage; }
  catch { return null; }
};

async function sessionFor(playerId) {
  if (!isSupabaseConfigured || !supabase || !playerId) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error || data.session?.user?.id !== playerId || !data.session.access_token) return null;
  return data.session;
}

async function postAttempt(entry, session) {
  // Use this session's captured token. If Teacher Login changes the shared
  // Supabase client during a request, a queued player attempt cannot be
  // attributed to the replacement account.
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/record_vocabulary_attempt`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify({
      p_word_id: entry.word_id,
      p_mode: entry.mode,
      p_correct: entry.correct,
      p_client_attempt_id: entry.client_attempt_id,
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data || !Number.isInteger(data.awarded_xp)) {
    throw new Error(data?.message || `XP sync failed (${response.status}).`);
  }
  return data;
}

export async function recordVocabularyAttempt({ wordId, mode, correct, playerId, attemptId } = {}) {
  if (!playerId || !wordId || !MODES.has(mode) || typeof correct !== 'boolean') return null;
  const storage = getStorage();
  if (!storage) return null;
  const session = await sessionFor(playerId);
  if (!session) return null;
  const entry = {
    owner_id: playerId, // Local retry scope only; never sent as authoritative identity.
    client_attempt_id: attemptId || window.crypto.randomUUID(),
    word_id: String(wordId), mode, correct,
    created_at: new Date().toISOString(),
  };
  if (!addPendingLearningAttempt(storage, entry)) return null;
  try {
    const result = await postAttempt(entry, session);
    removePendingLearningAttempt(storage, playerId, entry.client_attempt_id);
    return result;
  } catch (error) {
    console.warn('Learning XP will retry later:', error.message);
    return null;
  }
}

let flushTail = Promise.resolve();

export function flushPendingLearningAttempts(playerId) {
  const run = flushTail.catch(() => undefined).then(async () => {
    const storage = getStorage();
    if (!storage) return;
    for (const entry of readPendingLearningAttempts(storage)) {
      if (entry.owner_id !== playerId) continue;
      const session = await sessionFor(playerId);
      if (!session) return;
      try {
        const result = await postAttempt(entry, session);
        removePendingLearningAttempt(storage, playerId, entry.client_attempt_id);
        if (result.awarded_xp > 0) window.dispatchEvent(new Event('vocabmaster-xp-updated'));
      } catch (error) {
        console.warn('Pending learning XP will retry later:', error.message);
      }
    }
  });
  flushTail = run;
  return run;
}

export async function getMyXpSummary(playerId) {
  if (!await sessionFor(playerId)) return null;
  const { data, error } = await supabase.rpc('get_my_xp_summary');
  if (error) throw new Error(error.message);
  return data;
}
