import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { addPendingLearningAttempt, readPendingLearningAttempts, removePendingLearningAttempt } from './learningXpQueue';

const MODES = new Set(['quiz', 'spelling', 'maze', 'rpg']);
const TYPES = new Set(['WORD_TO_MEANING', 'MEANING_TO_WORD', 'AUDIO_TO_MEANING', 'AUDIO_TO_WORD', 'SPELLING', 'SENTENCE_BUILDER', 'MATCH']);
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

async function postRpc(name, body, session, timeoutMs = 10000) {
  // Capture this player's token. Teacher Login can replace the shared Supabase
  // session while a challenge or queued submission is in flight.
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${session.access_token}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    const error = new Error(data?.message || `Learning XP request failed (${response.status}).`);
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}

export async function startVocabularyChallenge({ wordId, mode, questionType, pairWordIds = null, playerId } = {}) {
  if (!playerId || !wordId || !MODES.has(mode) || !TYPES.has(questionType)) return null;
  const session = await sessionFor(playerId);
  if (!session) return null;
  try {
    const challenge = await postRpc('start_vocabulary_challenge', {
      p_word_id: String(wordId), p_mode: mode, p_question_type: questionType,
      p_pair_word_ids: pairWordIds,
    }, session);
    return challenge?.challenge_id && challenge.question_type === questionType ? challenge : null;
  } catch (error) {
    console.warn('Verified XP challenge unavailable; practice continues:', error.message);
    return null;
  }
}

async function postSubmission(entry, session) {
  const result = await postRpc('submit_vocabulary_challenge', {
    p_challenge_id: entry.challenge_id,
    p_answer: entry.answer,
    p_client_attempt_id: entry.client_attempt_id,
  }, session, 12000);
  if (!Number.isInteger(result.awarded_xp) || !Array.isArray(result.items)) {
    throw new Error('Verified XP response was incomplete.');
  }
  return result;
}

const permanentFailure = (error) => Number(error?.status) >= 400 &&
  Number(error?.status) < 500 && ![401, 408, 429].includes(Number(error?.status)) &&
  error?.code !== 'P0001'; // Database rate limit: retry after its one-minute window.

export async function submitVocabularyChallenge({ challenge, answer, playerId, attemptId } = {}) {
  if (!playerId || !challenge?.challenge_id ||
      !(typeof answer === 'string' || (answer && typeof answer === 'object' && !Array.isArray(answer)))) return null;
  const storage = getStorage();
  if (!storage) return null;
  const session = await sessionFor(playerId);
  if (!session) return null;
  const entry = {
    owner_id: playerId, // Local queue scope; never sent as authoritative identity.
    challenge_id: challenge.challenge_id,
    answer,
    client_attempt_id: attemptId || window.crypto.randomUUID(),
    created_at: new Date().toISOString(),
  };
  if (!addPendingLearningAttempt(storage, entry)) return null;
  try {
    const result = await postSubmission(entry, session);
    removePendingLearningAttempt(storage, playerId, entry.client_attempt_id);
    window.dispatchEvent(new Event('vocabmaster-xp-updated'));
    return result;
  } catch (error) {
    if (permanentFailure(error)) removePendingLearningAttempt(storage, playerId, entry.client_attempt_id);
    console.warn('Verified XP submission could not be confirmed:', error.message);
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
        const result = await postSubmission(entry, session);
        removePendingLearningAttempt(storage, playerId, entry.client_attempt_id);
        if (result.awarded_xp > 0) window.dispatchEvent(new Event('vocabmaster-xp-updated'));
      } catch (error) {
        if (permanentFailure(error)) removePendingLearningAttempt(storage, playerId, entry.client_attempt_id);
        console.warn('Pending verified XP will retry later:', error.message);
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

// A daily assignment is issued only by the server, scoped to the current
// authenticated player and Malaysia date. No score fields are submitted.
export async function getRpgAdventure(playerId) {
  const session = await sessionFor(playerId);
  if (!session) return null;
  return postRpc('get_rpg_adventure', {}, session, 12000);
}
