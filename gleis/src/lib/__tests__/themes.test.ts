import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THEME_ID,
  THEME_IDS,
  THEMES,
  getThemeDefinition,
  getThemeInitScript,
  isThemeId,
} from '../themes';

describe('gleis theme registry', () => {
  it('registers a unique ThemeDefinition for every ThemeId', () => {
    expect(THEMES.map((t) => t.id)).toEqual([...THEME_IDS]);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEME_IDS.length);
  });

  it('validates theme ids with isThemeId', () => {
    expect(isThemeId('noir-glass')).toBe(true);
    expect(isThemeId('warm-paper')).toBe(true);
    expect(isThemeId('mono-chic')).toBe(true);
    expect(isThemeId('mist-teal')).toBe(true);
    expect(isThemeId('unknown-theme')).toBe(false);
    expect(isThemeId('')).toBe(false);
    expect(isThemeId(null)).toBe(false);
    expect(isThemeId(123)).toBe(false);
  });

  it('returns matching metadata and falls back to default theme', () => {
    const noir = getThemeDefinition('noir-glass');
    expect(noir.colorScheme).toBe('dark');
    expect(noir.themeColor).toBe('#000000');

    const warm = getThemeDefinition('warm-paper');
    expect(warm.colorScheme).toBe('light');
    expect(warm.themeColor).toMatch(/^#[0-9a-f]{6}$/i);

    const mono = getThemeDefinition('mono-chic');
    expect(mono.colorScheme).toBe('dark');
    expect(mono.themeColor).toMatch(/^#[0-9a-f]{6}$/i);

    const teal = getThemeDefinition('mist-teal');
    expect(teal.colorScheme).toBe('light');
    expect(teal.themeColor).toMatch(/^#[0-9a-f]{6}$/i);

    // Runtime fallback guard
    expect(getThemeDefinition('invalid' as never).id).toBe(DEFAULT_THEME_ID);
  });

  it('generates a syntactically valid FOUC-prevention init script containing all themes', () => {
    const script = getThemeInitScript('gleis_settings');
    expect(() => new Function(script)).not.toThrow();
    for (const theme of THEMES) {
      expect(script).toContain(theme.id);
      expect(script).toContain(theme.themeColor);
    }
  });
});
