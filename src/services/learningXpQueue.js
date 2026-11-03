export const PENDING_LEARNING_ATTEMPTS_KEY = 'evm_pending_learning_attempts';
export const MAX_PENDING_LEARNING_ATTEMPTS = 200;
const MODES = new Set(['quiz', 'spelling', 'maze', 'rpg']);

export function readPendingLearningAttempts(storage) {
  if (!storage) return [];
  try {
    const parsed = JSON.parse(storage.getItem(PENDING_LEARNING_ATTEMPTS_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter(item =>
      item && typeof item.owner_id === 'string' &&
      typeof item.client_attempt_id === 'string' &&
      typeof item.word_id === 'string' &&
      MODES.has(item.mode) && typeof item.correct === 'boolean'
    ) : [];
  } catch {
    return [];
  }
}

export function addPendingLearningAttempt(storage, entry) {
  const pending = readPendingLearningAttempts(storage);
  const previous = pending.find(item => item.owner_id === entry.owner_id && item.client_attempt_id === entry.client_attempt_id);
  if (previous) return previous.word_id === entry.word_id && previous.mode === entry.mode && previous.correct === entry.correct;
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
