export const THEME_IDS = [
  'noir-glass',
  'warm-paper',
  'mono-chic',
  'mist-teal',
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const DEFAULT_THEME_ID: ThemeId = 'noir-glass';

export interface ThemePreviewPalette {
  canvas: string;
  surface: string;
  border: string;
  accent: string;
  text: string;
  muted: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  colorScheme: 'dark' | 'light';
  /** PWA theme-color / iOS safe-area bar / initial paint background */
  themeColor: string;
  preview: ThemePreviewPalette;
}

/**
 * テーマ定義レジストリ。
 * 新しいテーマを追加する場合は、ここに定義を1件追加し、
 * `src/app/globals.css` に対応する `[data-theme="<id>"]` ブロックを追加する。
 */
export const THEMES: readonly ThemeDefinition[] = [
  {
    id: 'noir-glass',
    name: 'Noir Glass',
    description: 'Deep obsidian canvas with translucent glass and neon blue.',
    colorScheme: 'dark',
    themeColor: '#000000',
    preview: {
      canvas: '#050608',
      surface: '#16181d',
      border: 'rgba(255, 255, 255, 0.14)',
      accent: '#0070f3',
      text: '#f1f5f9',
      muted: '#64748b',
    },
  },
  {
    id: 'warm-paper',
    name: 'Warm Paper',
    description: 'Soft linen cream with gentle shadows and warm amber slate.',
    colorScheme: 'light',
    themeColor: '#f5f1e8',
    preview: {
      canvas: '#f5f1e8',
      surface: '#fffdf9',
      border: 'rgba(120, 102, 82, 0.2)',
      accent: '#c47129',
      text: '#2c2620',
      muted: '#8c7f72',
    },
  },
  {
    id: 'mono-chic',
    name: 'Mono Chic',
    description: 'Refined matte charcoal monochrome with platinum accents.',
    colorScheme: 'dark',
    themeColor: '#0d0d0f',
    preview: {
      canvas: '#0d0d0f',
      surface: '#1b1b1f',
      border: 'rgba(255, 255, 255, 0.14)',
      accent: '#e4e4e7',
      text: '#f4f4f5',
      muted: '#71717a',
    },
  },
  {
    id: 'mist-teal',
    name: 'Mist Teal',
    description: 'Airy pale mist canvas with frosted cards and calm deep teal.',
    colorScheme: 'light',
    themeColor: '#edf4f4',
    preview: {
      canvas: '#edf4f4',
      surface: '#ffffff',
      border: 'rgba(15, 76, 82, 0.18)',
      accent: '#0f766e',
      text: '#132a2e',
      muted: '#6c878b',
    },
  },
] as const;

const THEME_MAP: Record<ThemeId, ThemeDefinition> = THEMES.reduce(
  (acc, theme) => {
    acc[theme.id] = theme;
    return acc;
  },
  {} as Record<ThemeId, ThemeDefinition>,
);

export const isThemeId = (value: unknown): value is ThemeId => {
  return (
    typeof value === 'string' &&
    (THEME_IDS as readonly string[]).includes(value)
  );
};

export const getThemeDefinition = (themeId: ThemeId): ThemeDefinition => {
  return THEME_MAP[themeId] ?? THEME_MAP[DEFAULT_THEME_ID];
};

export const applyThemeToDocument = (themeId: ThemeId): void => {
  if (typeof document === 'undefined') return;

  const theme = getThemeDefinition(themeId);
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.colorScheme = theme.colorScheme;
  root.style.colorScheme = theme.colorScheme;

  const themeColorMeta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (themeColorMeta) {
    themeColorMeta.content = theme.themeColor;
  } else {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = theme.themeColor;
    document.head.appendChild(meta);
  }
};

/**
 * 初期描画前（ハイドレーション前）に localStorage からテーマを反映して
 * リロード時の画面チラつき（FOUC）を防ぐインラインスクリプト。
 */
export const getThemeInitScript = (storageKey = 'gleis_settings'): string => {
  const themeMetaMap = Object.fromEntries(
    THEMES.map((t) => [
      t.id,
      { colorScheme: t.colorScheme, themeColor: t.themeColor },
    ]),
  );

  return `(() => {
    try {
      const themes = ${JSON.stringify(themeMetaMap)};
      const raw = localStorage.getItem(${JSON.stringify(storageKey)});
      const parsed = raw ? JSON.parse(raw) : null;
      const id = parsed && typeof parsed.theme === 'string' && themes[parsed.theme]
        ? parsed.theme
        : ${JSON.stringify(DEFAULT_THEME_ID)};
      const meta = themes[id];
      const root = document.documentElement;
      root.dataset.theme = id;
      root.dataset.colorScheme = meta.colorScheme;
      root.style.colorScheme = meta.colorScheme;
      const tag = document.querySelector('meta[name="theme-color"]');
      if (tag) tag.setAttribute('content', meta.themeColor);
    } catch (_) {}
  })();`;
};
