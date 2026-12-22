import { cardLabel, type CardItem } from './cards';
import { typeOf, type Graphic } from './graphics';

// Every place cards are in, in order, each with its cards: the graphic's own (each tier,
// the canvas), then the card tray while it shows. For screen readers and the arrow keys.
export function placesOf(graphic: Graphic) {
  const places: { name: string; items: CardItem[]; note?: string }[] = [
    ...typeOf(graphic.kind).describe(graphic),
    ...(graphic.tray.enabled ? [{ name: 'Card Tray', items: graphic.tray.items }] : []),
  ];
  return places.map((p) => ({ ...p, name: p.name.replaceAll('\n', ' ') }));
}

// The board for screen readers, a line for each place: its name, then its cards in order,
// or that it's empty
export function describeBoard(graphic: Graphic) {
  return placesOf(graphic).map(({ name, items, note }) => {
    const cards = items.length
      ? `${items.length} ${items.length === 1 ? 'card' : 'cards'}: ${items.map(cardLabel).join(', ')}`
      : note
        ? 'no cards'
        : 'empty';
    return `${name}: ${cards}${note ? `; ${note}` : ''}`;
  });
}

// A card as screen readers hear it once the arrow keys pick or move it: "Charizard ex
// (OBF 125), S, 2 of 3"
export function cardNews(graphic: Graphic, id: string) {
  for (const { name, items } of placesOf(graphic)) {
    const at = items.findIndex((i) => i.id === id);
    if (at >= 0) return `${cardLabel(items[at])}, ${name}, ${at + 1} of ${items.length}`;
  }
  return '';
}
