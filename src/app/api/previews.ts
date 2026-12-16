// Japanese sets not out in English yet, previewed from CardCorpus (cardcorpus.com) until
// TCGdex has the English set: `npm run tcgdex:sets` writes them to preview-sets.json (also
// read by the page's set filter) and preview-cards.json (read only here), and drops a set
// once TCGdex has the English one's images. Nothing here calls CardCorpus: only the card
// images load from its host. Cards go by their English names, so "lucario" finds them,
// and by their Japanese ones.
import CARDS from './preview-cards.json';
import SETS from './preview-sets.json';
import type { CardResult, Found } from './tcgdex';

// Number as printed (unpadded), English name, Japanese name, picture id
type PreviewCard = [string, string, string, string];

const sets: Record<string, { name: string; date: string }> = SETS;
const cards: Record<string, PreviewCard[]> = CARDS as never;

// CardCorpus's pictures come in these widths: the board's (cards scanned smaller come at
// their own size) and the thumbnail
const PICTURES = 'https://img.cardcorpus.com/s1';
const picture = (id: string, width: number) => `${PICTURES}/${width}/${id}.avif`;

function toFound(code: string, [number, name, , id]: PreviewCard): Found {
  return {
    set: code,
    number,
    image: picture(id, 960),
    thumb: picture(id, 240),
    name,
    date: sets[code]?.date ?? '',
  };
}

export const isPreview = (code: string) => code.toUpperCase() in sets;

// Every preview card whose English or Japanese name contains the query
export function searchPreviews(query: string): Found[] {
  const q = query.toLowerCase();
  return Object.entries(cards).flatMap(([code, list]) =>
    list
      .filter(([, name, japanese]) => name.toLowerCase().includes(q) || japanese.includes(query))
      .map((card) => toFound(code, card))
  );
}

// Every card in the preview sets with these codes
export function previewSetCards(codes: string[]): Found[] {
  return codes.flatMap((code) => (cards[code] ?? []).map((card) => toFound(code, card)));
}

// One card by code and number, padded or not (001 or 1)
export function lookupPreview(code: string, number: string): CardResult | null {
  const upper = code.toUpperCase();
  const wanted = /^\d+$/.test(number) ? String(Number(number)) : number.toUpperCase();
  const card = cards[upper]?.find(([n]) => n === wanted);
  if (!card) return null;
  const { set, image, thumb, name } = toFound(upper, card);
  return { set, number: card[0], image, thumb, name };
}
