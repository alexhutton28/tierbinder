// Japanese sets not out in English yet. `npm run tcgdex:sets` writes both files from
// CardCorpus (cardcorpus.com) and drops a set once TCGdex has the English one's images.
// Nothing here calls CardCorpus: only the card images load from its host.
import CARDS from './preview-cards.json';
import SETS from './preview-sets.json';
import type { CardResult, Found } from './tcgdex';

// Number as printed (unpadded), English name, Japanese name, picture id
type PreviewCard = [string, string, string, string];

const sets: Record<string, { name: string; date: string }> = SETS;
const cards: Record<string, PreviewCard[]> = CARDS as never;

// CardCorpus's pictures come in fixed widths; cards scanned smaller come at their own size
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

export const PREVIEW_NAMES = Object.values(cards).flatMap((list) =>
  list.flatMap(([, name, japanese]) => [name, japanese])
);

export function searchPreviews(matches: (name: string) => boolean): Found[] {
  return Object.entries(cards).flatMap(([code, list]) =>
    list
      .filter(([, name, japanese]) => matches(name) || matches(japanese))
      .map((card) => toFound(code, card))
  );
}

export function previewSetCards(codes: string[]): Found[] {
  return codes.flatMap((code) => (cards[code] ?? []).map((card) => toFound(code, card)));
}

// The number may be padded or not (001 or 1)
export function lookupPreview(code: string, number: string): CardResult | null {
  const upper = code.toUpperCase();
  const wanted = /^\d+$/.test(number) ? String(Number(number)) : number.toUpperCase();
  const card = cards[upper]?.find(([n]) => n === wanted);
  if (!card) return null;
  const { set, image, thumb, name } = toFound(upper, card);
  return { set, number: card[0], image, thumb, name };
}
