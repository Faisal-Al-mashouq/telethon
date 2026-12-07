/** Single-key shortcuts must not fire while a person is typing. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
  );
}

/** The letter a shortcut key stands for, by position: on an Arabic layout the A key types "ش". */
export function shortcutKey(e: KeyboardEvent) {
  return /^Key[A-Z]$/.test(e.code)
    ? e.code.slice(3).toLowerCase()
    : e.key.toLowerCase();
}
