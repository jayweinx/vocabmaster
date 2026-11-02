import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isAnonymousPlayerSession, legacyPlayerNamePrefill, normalizePlayerName,
  playerNameError, playerNameKey, playerSessionRoute,
} from '../src/services/playerIdentity.js';

test('normalizes whitespace for display and case insensitive uniqueness key', () => {
  assert.equal(normalizePlayerName('  Ada   Lim  '), 'Ada Lim');
  assert.equal(playerNameKey('  ADA   LIM '), playerNameKey('ada lim'));
});

test('validates length and line breaks before profile creation', () => {
  assert.match(playerNameError(' A '), /at least 2/);
  assert.equal(playerNameError('A'.repeat(20)), '');
  assert.match(playerNameError('A'.repeat(21)), /at most 20/);
  assert.match(playerNameError('Ada\nLim'), /line breaks/);
  assert.equal(playerNameError(' Ada   Lim '), '');
});

test('legacy local name is only a suggested prefill', () => {
  assert.equal(legacyPlayerNamePrefill('  May  Tan '), 'May Tan');
  assert.equal(legacyPlayerNamePrefill('Student'), '');
  assert.equal(legacyPlayerNamePrefill('May\nTan'), '');
});

test('recognizes Supabase anonymous session metadata', () => {
  assert.equal(isAnonymousPlayerSession({ user: { is_anonymous: true } }), true);
  assert.equal(isAnonymousPlayerSession({ user: { app_metadata: { provider: 'anonymous' } } }), true);
  assert.equal(isAnonymousPlayerSession({ user: { app_metadata: { provider: 'email' } } }), false);
});

test('teacher session takes precedence over player onboarding', () => {
  const teacher = { user: { id: 'teacher-1', app_metadata: { provider: 'email' } } };
  const player = { user: { id: 'player-1', is_anonymous: true } };
  assert.equal(playerSessionRoute({ session: teacher, isTeacher: true, profile: null, identityAvailable: true }), 'teacher');
  assert.equal(playerSessionRoute({ session: player, isTeacher: false, profile: { display_name: 'Ada' }, identityAvailable: true }), 'player');
  assert.equal(playerSessionRoute({ session: player, isTeacher: false, profile: null, identityAvailable: true }), 'onboarding');
  assert.equal(playerSessionRoute({ session: null, isTeacher: false, profile: null, identityAvailable: false }), 'unavailable');
});
