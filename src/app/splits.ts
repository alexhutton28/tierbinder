import { insertTrayCard, mapTray, type Tray } from './canvas/tray';
import { faceOf, newId, type CardItem } from './cards';
import { typeOf, type Graphic } from './graphics';
import { setCardShape } from './graphics/blank/model';
import type { Placed } from './graphics/types';

// Null removes the card
export function mapEveryCard(g: Graphic, change: (item: CardItem) => CardItem | null): Graphic {
  return { ...typeOf(g.kind).mapCards(g, change), tray: mapTray(g.tray, change) } as Graphic;
}

// For a game whose cards mustn't be cut (gameCards.ts): a link can hold anything
export function withWholeCards(g: Graphic): Graphic {
  const whole = mapEveryCard(g, (item) => {
    const { split, ...card } = item;
    return split ? card : item;
  });
  return whole.kind === 'blank' ? setCardShape(whole, { topHalf: false }) : whole;
}

function findCard(g: Graphic, id: string) {
  let found: CardItem | undefined;
  mapEveryCard(g, (item) => {
    if (item.id === id) found = item;
    return item;
  });
  return found;
}

// The card `bottomId` leaves its place to be the bottom half of the card `id`. The graphic
// as it was when either is already split.
export function joinCards(g: Graphic, id: string, bottomId: string): Graphic {
  const top = findCard(g, id);
  const bottom = findCard(g, bottomId);
  if (!top || !bottom || top.split || bottom.split || id === bottomId) return g;
  return mapEveryCard(g, (item) => {
    if (item.id === bottomId) return null;
    return item.id === id ? { ...item, split: faceOf(bottom) } : item;
  });
}

// Next to the card with this id: on the board where the graphic puts it, in the tray just after
function placeBeside(g: Graphic, id: string, item: CardItem): Placed<Graphic> {
  const trayIndex = g.tray.items.findIndex((i) => i.id === id);
  if (trayIndex < 0) return typeOf(g.kind).addBeside(g, id, item);
  const tray: Tray | { error: string } = insertTrayCard(g.tray, item, trayIndex + 1);
  return 'error' in tray ? tray : { ...g, tray };
}

// Its bottom half becomes a card of its own, next to it
export function separateCard(g: Graphic, id: string): Placed<Graphic> {
  const face = findCard(g, id)?.split;
  if (!face) return g;
  const bottom: CardItem = { id: newId(), kind: 'card', ...face };
  const apart = mapEveryCard(g, (i) => (i.id === id ? { ...i, split: undefined } : i));
  return placeBeside(apart, id, bottom);
}

// A copy with its own id (`copyId`), next to it; a split card's copy is split too, with both
// halves
export function duplicateCard(g: Graphic, id: string, copyId = newId()): Placed<Graphic> {
  const item = findCard(g, id);
  if (!item) return g;
  const copy: CardItem = {
    ...faceOf(item),
    id: copyId,
    kind: 'card',
    ...(item.split && { split: faceOf(item.split) }),
  };
  return placeBeside(g, id, copy);
}
