import type { CardItem } from '../src/app/cards';
import { typeOf } from '../src/app/graphics';
import { defaultBlankCanvas, type BlankCanvas } from '../src/app/graphics/blank/model';
import { defaultTierList, type TierList } from '../src/app/graphics/tier-list/model';

export const card = (id: string): CardItem => ({
  id,
  kind: 'card',
  name: `Card ${id}`,
  set: 'OBF',
  number: id,
  image: `https://assets.tcgdex.net/en/sv/sv03/${id}/high.webp`,
});

export const cards = (count: number, prefix = 'c') =>
  Array.from({ length: count }, (_, i) => card(`${prefix}${i}`));

// Each argument is a tier's card ids: tierList('ab', '', 'c')
export function tierList(...rows: string[]): TierList {
  const list = defaultTierList();
  return {
    ...list,
    tiers: list.tiers.map((t, i) => ({ ...t, items: [...(rows[i] ?? '')].map(card) })),
  };
}

export const rowsOf = (list: TierList) => list.tiers.map((t) => t.items.map((i) => i.id).join(''));

export function canvasWith(...spots: [id: string, x: number, y: number][]): BlankCanvas {
  return {
    ...defaultBlankCanvas(),
    items: spots.map(([id, x, y]) => ({ ...card(id), x, y })),
  };
}

export const throughJson = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));

export const kinds = ['tier-list', 'blank'] as const;
export const create = (kind: (typeof kinds)[number]) => typeOf(kind).create();
