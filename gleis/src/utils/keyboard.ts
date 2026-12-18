export interface ActivationKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

/**
 * Returns true for unmodified Enter or Space presses intended to activate a
 * custom interactive element (`role="button"`), while ignoring modified
 * shortcuts such as Ctrl+Enter / Cmd+Enter.
 */
export function isPlainActivationKey(e: ActivationKeyEventLike): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  return e.key === 'Enter' || e.key === ' ';
}
