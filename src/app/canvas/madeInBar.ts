import { PETREL_400, PETREL_50, PETREL_950 } from '../color';
import { BINDER_SRC, LOGO_HEIGHT, LOGO_MARK_WIDTH } from '../ui/Logo';
import { textWidth } from './textWidth';

// The optional bar at the foot of an exported image, saying where it was made. Design pixels.

const PADDING = { x: 16, y: 8 };
const MARK_GAP = 8;
// The logo's name's size and weight (ui/Logo.module.css)
const WORDS = { text: 'Made in TierBinder', size: 18, weight: '500' };
const ADDRESS = { text: 'tierbinder.com', size: 16, weight: '400' };

export const MADE_IN_BAR_HEIGHT = LOGO_HEIGHT + 2 * PADDING.y;

export type MadeInBar = { mark: HTMLImageElement | null; fontFamily: string };

// What the bar is drawn with, ready to draw at once. Without its mark it still has its words.
export async function loadMadeInBar(fontFamily: string): Promise<MadeInBar> {
  const mark = new Image();
  mark.src = BINDER_SRC;
  const [decoded] = await Promise.allSettled([
    mark.decode(),
    ...[WORDS, ADDRESS].map(({ size, weight }) =>
      document.fonts.load(`${weight} ${size}px ${fontFamily}`)
    ),
  ]);
  return { mark: decoded.status === 'fulfilled' ? mark : null, fontFamily };
}

// From `top` (design pixels) to the canvas's foot, over anything there
export function drawMadeInBar(
  canvas: HTMLCanvasElement,
  { mark, fontFamily }: MadeInBar,
  top: number,
  scale: number
) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = PETREL_950;
  // A whole pixel, so what's above leaves no see-through line between them
  const start = Math.floor(top * scale);
  context.fillRect(0, start, canvas.width, canvas.height - start);

  context.scale(scale, scale);
  const middle = top + MADE_IN_BAR_HEIGHT / 2;
  const write = ({ text, size, weight }: typeof WORDS, x: number, color: string) => {
    context.font = `${weight} ${size}px ${fontFamily}`;
    context.fillStyle = color;
    // Centered by its capitals, not its line
    context.fillText(text, x, middle + context.measureText('T').actualBoundingBoxAscent / 2);
  };
  let left = PADDING.x;
  if (mark) {
    context.drawImage(mark, left, middle - LOGO_HEIGHT / 2, LOGO_MARK_WIDTH, LOGO_HEIGHT);
    left += LOGO_MARK_WIDTH + MARK_GAP;
  }
  write(WORDS, left, PETREL_50);
  const addressWidth = textWidth(ADDRESS.text, fontFamily, ADDRESS.size, ADDRESS.weight);
  write(ADDRESS, canvas.width / scale - PADDING.x - addressWidth, PETREL_400);
  context.restore();
}
