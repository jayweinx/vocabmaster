import test from 'node:test';
import assert from 'node:assert/strict';
import { answerShortcutIndex, focusDialog, handleRpgDialogKeyDown, isActivationKey, isNativeActivationTarget, isTextEntry } from '../src/games/rpg/rpgKeyboard.js';

const keyEvent = (key, overrides = {}) => ({
  key, stopped: false, prevented: false,
  stopPropagation() { this.stopped = true; },
  preventDefault() { this.prevented = true; },
  ...overrides,
});
const fixture = () => {
  const document = { activeElement: null };
  const control = () => ({ tabIndex: 0, getClientRects: () => [1], focus() { document.activeElement = this; } });
  const a = control(), b = control(), hidden = { ...control(), hidden: true };
  const dialog = { ...control(), ownerDocument: document, querySelectorAll: () => [a, hidden, b], querySelector: () => b };
  return { document, a, b, dialog };
};

test('numbers choose an available answer once; modifiers and selects are exempt', () => {
  assert.equal(answerShortcutIndex(keyEvent('1'), 4), 0);
  assert.equal(answerShortcutIndex(keyEvent('4'), 4), 3);
  for (const key of ['0', '5', 'Enter', 'ArrowLeft']) assert.equal(answerShortcutIndex(keyEvent(key), 4), -1);
  for (const flag of ['repeat', 'ctrlKey', 'metaKey', 'altKey', 'shiftKey']) assert.equal(answerShortcutIndex(keyEvent('1', { [flag]: true }), 4), -1);
  assert.equal(answerShortcutIndex(keyEvent('1', { target: { closest: () => ({}) } }), 4), -1);
});

test('dialog initially focuses the primary action or its container', () => {
  const { document, dialog, b } = fixture();
  focusDialog(dialog, '[data-rpg-primary]');
  assert.equal(document.activeElement, b);
  focusDialog(dialog);
  assert.equal(document.activeElement, dialog);
});

test('Tab and Shift+Tab wrap across visible modal controls', () => {
  const { document, dialog, a, b } = fixture();
  document.activeElement = b;
  const tab = keyEvent('Tab');
  assert.equal(handleRpgDialogKeyDown(tab, dialog), true);
  assert.equal(document.activeElement, a);
  assert.equal(tab.prevented, true);
  const back = keyEvent('Tab', { shiftKey: true });
  handleRpgDialogKeyDown(back, dialog);
  assert.equal(document.activeElement, b);
  document.activeElement = a;
  const nativeTab = keyEvent('Tab');
  handleRpgDialogKeyDown(nativeTab, dialog);
  assert.equal(nativeTab.prevented, false);
});

test('Escape closes once, Enter remains native, and held activation cannot double-submit', () => {
  const { dialog } = fixture();
  let closed = 0;
  const close = () => { closed++; };
  const esc = keyEvent('Escape');
  handleRpgDialogKeyDown(esc, dialog, close);
  handleRpgDialogKeyDown(keyEvent('Escape', { repeat: true }), dialog, close);
  assert.equal(closed, 1);
  const enter = keyEvent('Enter');
  assert.equal(handleRpgDialogKeyDown(enter, dialog), false);
  assert.equal(enter.prevented, false);
  assert.equal(enter.stopped, true);
  const repeated = keyEvent('Enter', { repeat: true });
  assert.equal(handleRpgDialogKeyDown(repeated, dialog), true);
  assert.equal(repeated.prevented, true);
  assert.equal(isActivationKey(' '), true);
  assert.equal(isNativeActivationTarget({ closest: () => ({}) }), true);
  assert.equal(isTextEntry(null), false);
});
