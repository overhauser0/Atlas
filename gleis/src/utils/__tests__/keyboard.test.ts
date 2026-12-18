import { describe, expect, it } from 'vitest';
import { isPlainActivationKey } from '../keyboard';

const makeKeyEvent = (
  overrides: Partial<{
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
  }> = {},
) => ({
  key: 'Enter',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...overrides,
});

describe('isPlainActivationKey', () => {
  it('accepts unmodified Enter and Space', () => {
    expect(isPlainActivationKey(makeKeyEvent({ key: 'Enter' }))).toBe(true);
    expect(isPlainActivationKey(makeKeyEvent({ key: ' ' }))).toBe(true);
  });

  it('ignores Ctrl+Enter, Cmd+Enter, and Alt+Enter shortcuts', () => {
    expect(
      isPlainActivationKey(makeKeyEvent({ key: 'Enter', ctrlKey: true })),
    ).toBe(false);
    expect(
      isPlainActivationKey(makeKeyEvent({ key: 'Enter', metaKey: true })),
    ).toBe(false);
    expect(
      isPlainActivationKey(makeKeyEvent({ key: 'Enter', altKey: true })),
    ).toBe(false);
  });

  it('ignores modified Space and unrelated keys', () => {
    expect(
      isPlainActivationKey(makeKeyEvent({ key: ' ', ctrlKey: true })),
    ).toBe(false);
    expect(
      isPlainActivationKey(makeKeyEvent({ key: 'd', ctrlKey: true })),
    ).toBe(false);
    expect(isPlainActivationKey(makeKeyEvent({ key: 'Escape' }))).toBe(false);
  });
});
