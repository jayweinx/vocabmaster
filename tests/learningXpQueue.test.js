import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPendingLearningAttempt, MAX_PENDING_LEARNING_ATTEMPTS,
  PENDING_LEARNING_ATTEMPTS_KEY, readPendingLearningAttempts, removePendingLearningAttempt,
} from '../src/services/learningXpQueue.js';

const storage = () => {
  const map = new Map();
  return { getItem: key => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
};
const entry = (owner, id) => ({
  owner_id: owner, client_attempt_id: id, challenge_id: 'challenge-1',
  answer: 'opaque-option-token', created_at: '2026-11-02T00:00:00.000Z',
});

test('pending attempts remain scoped to their local player and remove only after confirmation', () => {
  const local = storage();
  assert.equal(addPendingLearningAttempt(local, entry('player-a', 'attempt-a')), true);
  assert.equal(addPendingLearningAttempt(local, { ...entry('player-a', 'attempt-a'), answer: 'different-token' }), false);
  assert.equal(addPendingLearningAttempt(local, entry('player-b', 'attempt-b')), true);
  assert.equal(addPendingLearningAttempt(local, entry('player-a', 'attempt-a')), true);
  assert.equal(readPendingLearningAttempts(local).length, 2);
  removePendingLearningAttempt(local, 'player-a', 'attempt-a');
  assert.deepEqual(readPendingLearningAttempts(local), [entry('player-b', 'attempt-b')]);
  assert.equal('xp_awarded' in readPendingLearningAttempts(local)[0], false);
  assert.equal('correct' in readPendingLearningAttempts(local)[0], false);
});

test('pending queue rejects malformed data and stops at its limit without discarding older attempts', () => {
  const local = storage();
  local.setItem(PENDING_LEARNING_ATTEMPTS_KEY, '{broken');
  assert.deepEqual(readPendingLearningAttempts(local), []);
  local.setItem(PENDING_LEARNING_ATTEMPTS_KEY, JSON.stringify([{ ...entry('player-a','legacy'), correct: true }]));
  assert.deepEqual(readPendingLearningAttempts(local), []);
  assert.equal(addPendingLearningAttempt(local, { ...entry('player-a','invalid'), answer: 5 }), false);
  for (let index = 0; index < MAX_PENDING_LEARNING_ATTEMPTS; index += 1) {
    assert.equal(addPendingLearningAttempt(local, entry('player-a', `attempt-${index}`)), true);
  }
  assert.equal(addPendingLearningAttempt(local, entry('player-a', 'overflow')), false);
  assert.equal(readPendingLearningAttempts(local).length, MAX_PENDING_LEARNING_ATTEMPTS);
  assert.equal(readPendingLearningAttempts(local)[0].client_attempt_id, 'attempt-0');
});
