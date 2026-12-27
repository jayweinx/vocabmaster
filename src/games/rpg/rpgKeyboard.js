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
