// Board themes (#6): a board's colors as one set, to pick from a list or save and use again.
// A theme is only colors: the board's background and border, the card tray's color, and
// the tiers' colors top to bottom where the board has tiers. Each graphic reads and applies
// its own (`theme` and `applyTheme` on the GraphicType).

import { parseColor } from './color';

export type BoardTheme = {
  background: string;
  border: string;
  tray: string;
  // Top to bottom; a board with more tiers keeps the rest of its colors
  tiers?: string[];
};

// A theme with its name in the Theme dropdown: `id` is `default`, a preset's, or a saved
// one's (`saved-` and a number)
export type NamedTheme = { id: string; name: string; theme: BoardTheme };

// Themes that come with TierBinder, after Default (each board type's own new colors, so it
// isn't listed here). None yet: their colors are still to be designed.
export const PRESET_THEMES: NamedTheme[] = [];

const SAVED_KEY = 'tierbinder-themes';
const SAVED_PREFIX = 'saved-';

function parseTheme(value: unknown): BoardTheme | null {
  const t = value as Partial<Record<keyof BoardTheme, unknown>> | null;
  if (!t || typeof t !== 'object') return null;
  const colors = [t.background, t.border, t.tray].map((c) => parseColor(c, ''));
  if (colors.some((c) => !c)) return null;
  const [background, border, tray] = colors;
  const tiers = Array.isArray(t.tiers)
    ? t.tiers.map((c) => parseColor(c, '')).filter(Boolean)
    : undefined;
  return { background, border, tray, ...(tiers?.length ? { tiers } : {}) };
}

// The themes saved on this device, oldest first
export function loadSavedThemes(): NamedTheme[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((s: { id?: unknown; name?: unknown; theme?: unknown }) => {
      const theme = parseTheme(s?.theme);
      return theme && typeof s.id === 'string' && typeof s.name === 'string'
        ? [{ id: s.id, name: s.name, theme }]
        : [];
    });
  } catch {
    return [];
  }
}

export function storeSavedThemes(themes: NamedTheme[]) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(themes));
  } catch {
    // (storage full or blocked: the themes last for this visit)
  }
}

export const isSavedTheme = (id: string) => id.startsWith(SAVED_PREFIX);

// A new saved theme, named "Theme" and the next number not in use
export function newSavedTheme(saved: NamedTheme[], theme: BoardTheme): NamedTheme {
  const used = new Set(saved.map((s) => Number(s.id.slice(SAVED_PREFIX.length))));
  let n = 1;
  while (used.has(n)) n++;
  return { id: `${SAVED_PREFIX}${n}`, name: `Theme ${n}`, theme };
}

// Whether a board's colors are a theme's: every color the theme sets, case aside
export function matchesTheme(board: BoardTheme, theme: BoardTheme) {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return (
    same(board.background, theme.background) &&
    same(board.border, theme.border) &&
    same(board.tray, theme.tray) &&
    (theme.tiers ?? []).every((c, i) => !board.tiers?.[i] || same(board.tiers[i], c))
  );
}
