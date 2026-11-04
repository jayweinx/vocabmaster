export const PENDING_LEARNING_ATTEMPTS_KEY = 'evm_pending_learning_attempts';
export const MAX_PENDING_LEARNING_ATTEMPTS = 1000;

const validAnswer = (answer) => typeof answer === 'string' ||
  (answer && typeof answer === 'object' && !Array.isArray(answer) &&
    Object.values(answer).every(value => typeof value === 'string'));

export function readPendingLearningAttempts(storage) {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(PENDING_LEARNING_ATTEMPTS_KEY) || '[]');
    // Older Phase 2 entries included a client-supplied correct boolean. Never
    // replay them through either the new or the retired XP endpoint.
    return Array.isArray(parsed) ? parsed.filter(item =>
      item && typeof item.owner_id === 'string' &&
      typeof item.client_attempt_id === 'string' &&
      typeof item.challenge_id === 'string' &&
      Object.hasOwn(item, 'answer') && validAnswer(item.answer) &&
      !Object.hasOwn(item, 'correct')
    ) : [];
  } catch { return []; }
}

export function addPendingLearningAttempt(storage, entry) {
  if (!entry || !validAnswer(entry.answer) || typeof entry.challenge_id !== 'string') return false;
  const pending = readPendingLearningAttempts(storage);
  const previous = pending.find(item => item.owner_id === entry.owner_id && item.client_attempt_id === entry.client_attempt_id);
  if (previous) return previous.challenge_id === entry.challenge_id &&
    JSON.stringify(previous.answer) === JSON.stringify(entry.answer);
  if (pending.length >= MAX_PENDING_LEARNING_ATTEMPTS) return false;
  try {
    storage.setItem(PENDING_LEARNING_ATTEMPTS_KEY, JSON.stringify([...pending, entry]));
    return true;
  } catch { return false; }
}

export function removePendingLearningAttempt(storage, ownerId, attemptId) {
  const pending = readPendingLearningAttempts(storage);
  try {
    storage.setItem(PENDING_LEARNING_ATTEMPTS_KEY, JSON.stringify(
      pending.filter(item => item.owner_id !== ownerId || item.client_attempt_id !== attemptId),
    ));
    return true;
  } catch { return false; }
}
