// Color helpers for drawing on colors people choose (the board's, a tier's)

// Petrel 950 (design/theme.css), for marks drawn on light colors where CSS variables
// can't reach: canvas text, and SVG checkmarks used as backgrounds
export const PETREL_950 = '#12171a';
// The palette's lightest Petrel: the card tray's scroll arrows
export const PETREL_50 = '#f2f5f6';
// The tier list's label edge while it's hovered or dragged (TierListCanvas.tsx), drawn as
// the sidebar's resize handle is: a Storm 300 line, and a name in the popups' colors
export const STORM_300 = '#9cc0d4';
export const PETREL_100 = '#e3e8eb';
export const PETREL_700 = '#3e4b53';
export const PETREL_850 = '#232b30';
// The blank canvas's split card border, the tier list's default lines between tiers
export const PETREL_900 = '#1b2125';
// The gray an eighth tier takes
export const PETREL_400 = '#94a2aa';

// A color from a saved or shared board: only #rrggbb (all the picker writes) is kept,
// anything else is `fallback`. Colors reach CSS backgrounds, so a link can't slip in a
// url() that loads from another host.
export function parseColor(value: unknown, fallback: string) {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

// A parsed color that's exactly a default since replaced by a near match (the color pass,
// #9), as the new default, so a board nobody styled still reads as unstyled
export function fromOldDefault(color: string, old: string, current: string) {
  return color.toLowerCase() === old ? current : color;
}

// WCAG's relative luminance of a #rrggbb color
export function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Whether `dark` contrasts more with `color` than white does (WCAG contrast); colors that
// aren't #rrggbb count as dark backgrounds, taking white
export function darkReadsBetter(color: string, dark: string) {
  const hex = color.toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(hex)) return false;
  const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const background = luminance(hex);
  return contrast(background, luminance(dark)) > contrast(background, 1);
}
