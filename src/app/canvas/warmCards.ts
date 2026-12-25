import { requestedImage, type CardItem } from '../cards';

// ms without another change
const SETTLE = 600;

// Chrome decodes an image afresh for each size step it's drawn at, on first use: growing the
// board as the sidebar goes froze the slide for a moment while every card was decoded at
// once. Drawing each at that size beforehand puts it in the browser's own cache, which
// bounds the memory (keeping them decoded ourselves takes 2MB a card).
export function warmCards(cards: { item: CardItem; width: number }[], scale: number) {
  const context = document.createElement('canvas').getContext('2d');
  let stopped = false;
  const warm = async () => {
    for (const { item, width } of cards) {
      for (const face of item.split ? [item, item.split] : [item]) {
        const image = await requestedImage(face.image)?.catch(() => null);
        await new Promise(requestAnimationFrame);
        if (stopped || !context) return;
        if (!image) continue;
        const drawn = width * scale * window.devicePixelRatio;
        context.imageSmoothingQuality = 'high';
        context.drawImage(image, 0, 0, drawn, (drawn * image.height) / image.width);
      }
    }
  };
  const timer = setTimeout(warm, SETTLE);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
