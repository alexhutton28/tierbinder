// Petrel, Storm: design/theme.css. Copied here for marks CSS variables can't reach: canvas
// text, and SVGs used as backgrounds.
export const PETREL_950 = '#12171a';
export const PETREL_50 = '#f2f5f6';
export const STORM_300 = '#9cc0d4';
export const PETREL_100 = '#e3e8eb';
export const PETREL_700 = '#3e4b53';
export const PETREL_850 = '#232b30';
export const PETREL_900 = '#1b2125';
export const PETREL_400 = '#94a2aa';

// Only #rrggbb (all the picker writes) is kept. Colors reach CSS backgrounds, so a link
// can't slip in a url() that loads from another host.
export function parseColor(value: unknown, fallback: string) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

// The color pass (#9) replaced some defaults by near matches: a board still holding the old
// one takes the new one, so a board nobody styled still reads as unstyled
export function fromOldDefault(color: string, old: string, current: string) {
  return color.toLowerCase() === old ? current : color;
}

// WCAG's relative luminance
export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Colors that aren't #rrggbb count as dark backgrounds, taking white
export function darkReadsBetter(color: string, dark: string) {
  const hex = color.toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(hex)) return false;
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const background = luminance(hex);
  return contrast(background, luminance(dark)) > contrast(background, 1);
}

// What a color not yet picked is drawn in
export const inkOn = (background: string) =>
  darkReadsBetter(background, PETREL_950) ? PETREL_950 : PETREL_50;

// A place waiting for a card, in the ink that reads on the board: a grid's empty slot, and
// where a card held over a tier list would go
export const EMPTY_SLOT_OPACITY = 0.12;
