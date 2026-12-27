// Keep modal focus inside the RPG and preserve native controls.
export function isTextEntry(target) {
  return Boolean(target?.closest?.('input, textarea, select, [contenteditable=true]'));
}
export function isNativeActivationTarget(target) {
  return Boolean(target?.closest?.('button, a[href], input, textarea, select, [contenteditable=true], [role=button]'));
}
export function isActivationKey(key) {
  return key === 'Enter' || key === ' ';
}
export function answerShortcutIndex(event, count) {
  if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTextEntry(event.target)) return -1;
  if (!/^[1-9]$/.test(event.key)) return -1;
  const index = Number(event.key) - 1;
  return index < count ? index : -1;
}
// In a responsive answer grid, arrow keys follow the visible row/column layout.
export function nextAnswerGridIndex(current, count, columns, key) {
  if (count <= 0 || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return -1;
  if (current < 0 || current >= count) return 0;
  const width = Math.max(1, columns);
  const row = Math.floor(current / width);
  const col = current % width;
  if (key === 'ArrowLeft') return col > 0 ? current - 1 : current;
  if (key === 'ArrowRight') return col + 1 < width && current + 1 < count ? current + 1 : current;
  if (key === 'ArrowUp') return row > 0 ? current - width : current;
  if (row >= Math.floor((count - 1) / width)) return current;
  return Math.min(current + width, count - 1);
}

export function moveRpgAnswerFocus(event, dialog) {
  if (!dialog || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTextEntry(event.target)) return false;
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return false;
  const answers = [...dialog.querySelectorAll('[data-rpg-answer]:not([disabled])')];
  if (!answers.length) return false;
  // Measure the first visible row rather than hardcoding the desktop breakpoint.
  const firstTop = answers[0].getBoundingClientRect().top;
  const columns = answers.filter(answer => Math.abs(answer.getBoundingClientRect().top - firstTop) < 1).length;
  const current = answers.indexOf(dialog.ownerDocument.activeElement);
  const next = nextAnswerGridIndex(current, answers.length, columns, event.key);
  event.preventDefault();
  if (next !== current) answers[next]?.focus();
  return true;
}

export function focusableControls(dialog) {
  return [...(dialog?.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])]
    .filter(control => control.tabIndex >= 0 && !control.hidden && control.getClientRects().length > 0);
}
export function focusDialog(dialog, selector) {
  if (!dialog) return;
  const preferred = selector && dialog.querySelector(selector);
  (preferred && !preferred.disabled ? preferred : dialog).focus({ preventScroll: true });
}
// Native Enter/Space and select navigation remain untouched.
export function handleRpgDialogKeyDown(event, dialog, onEscape) {
  event.stopPropagation();
  if (event.key === 'Escape' && onEscape) {
    event.preventDefault();
    if (!event.repeat) onEscape();
    return true;
  }
  if (event.repeat && isActivationKey(event.key)) {
    event.preventDefault();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const controls = focusableControls(dialog);
  const active = dialog?.ownerDocument?.activeElement;
  const index = controls.indexOf(active);
  if (!controls.length || index === -1 || (event.shiftKey && index === 0) || (!event.shiftKey && index === controls.length - 1)) {
    event.preventDefault();
    (controls.length ? controls[event.shiftKey ? controls.length - 1 : 0] : dialog)?.focus();
  }
  return true;
}
