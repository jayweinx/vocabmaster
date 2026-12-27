import test from 'node:test';
import assert from 'node:assert/strict';
import { answerShortcutIndex, focusDialog, handleRpgDialogKeyDown, isActivationKey, isNativeActivationTarget, isTextEntry, moveRpgAnswerFocus, nextAnswerGridIndex } from '../src/games/rpg/rpgKeyboard.js';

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

test('desktop answer grid follows two columns without wrapping across edges', () => {
  const move = (index, key) => nextAnswerGridIndex(index, 4, 2, key);
  assert.equal(move(0, 'ArrowRight'), 1);
  assert.equal(move(1, 'ArrowDown'), 3);
  assert.equal(move(3, 'ArrowLeft'), 2);
  assert.equal(move(2, 'ArrowUp'), 0);
  assert.equal(move(0, 'ArrowLeft'), 0);
  assert.equal(move(1, 'ArrowRight'), 1);
  assert.equal(move(3, 'ArrowDown'), 3);
  assert.equal(move(-1, 'ArrowDown'), 0);
});

test('one-column and incomplete-row layouts move correctly', () => {
  assert.equal(nextAnswerGridIndex(0, 4, 1, 'ArrowDown'), 1);
  assert.equal(nextAnswerGridIndex(2, 4, 1, 'ArrowUp'), 1);
  assert.equal(nextAnswerGridIndex(1, 3, 2, 'ArrowDown'), 2);
  assert.equal(nextAnswerGridIndex(2, 3, 2, 'ArrowRight'), 2);
  assert.equal(nextAnswerGridIndex(0, 0, 2, 'ArrowDown'), -1);
});

test('arrow movement focuses the real option without clicking or submitting', () => {
  const document = { activeElement: null };
  let clicks = 0;
  let columns = 2;
  const answers = Array.from({ length: 4 }, (_, index) => ({
    getBoundingClientRect: () => ({ top: Math.floor(index / columns) * 70 }),
    focus() { document.activeElement = this; },
    click() { clicks++; },
  }));
  const dialog = { ownerDocument: document, querySelectorAll: () => answers };
  document.activeElement = answers[0];
  const right = keyEvent('ArrowRight');
  assert.equal(moveRpgAnswerFocus(right, dialog), true);
  assert.equal(document.activeElement, answers[1]);
  assert.equal(right.prevented, true);
  assert.equal(moveRpgAnswerFocus(keyEvent('ArrowDown'), dialog), true);
  assert.equal(document.activeElement, answers[3]);
  assert.equal(moveRpgAnswerFocus(keyEvent('Enter'), dialog), false);
  assert.equal(moveRpgAnswerFocus(keyEvent(' '), dialog), false);
  assert.equal(moveRpgAnswerFocus(keyEvent('ArrowLeft', { ctrlKey: true }), dialog), false);
  assert.equal(moveRpgAnswerFocus(keyEvent('ArrowLeft', { target: { closest: () => ({}) } }), dialog), false);
  assert.equal(clicks, 0);
  columns = 1;
  document.activeElement = answers[0];
  moveRpgAnswerFocus(keyEvent('ArrowDown'), dialog);
  assert.equal(document.activeElement, answers[1]);
});
