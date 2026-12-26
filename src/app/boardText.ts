import { cardLabel, type CardItem } from './cards';
import { typeOf, type Graphic } from './graphics';

// In the order screen readers and the arrow keys go through them
export function placesOf(graphic: Graphic) {
  const places: { name: string; items: CardItem[]; note?: string }[] = [
    ...typeOf(graphic.kind).describe(graphic),
    ...(graphic.tray.enabled ? [{ name: 'Card Tray', items: graphic.tray.items }] : []),
  ];
  return places.map((p) => ({ ...p, name: p.name.replaceAll('\n', ' ') }));
}

// The places Home, End and the left and right arrows stay in
export function keyPlaces(graphic: Graphic) {
  const places = placesOf(graphic);
  if (!typeOf(graphic.kind).onePlace) return places;
  const count = typeOf(graphic.kind).describe(graphic).length;
  return [
    { name: 'Board', items: places.slice(0, count).flatMap((p) => p.items) },
    ...places.slice(count),
  ];
}

// In reading order, on to the next row past a row's end: by distance (`nextCard`), a card in
// another row can be nearer than the next one along. `shown`: the ids to choose from.
export function besideInPlace(
  graphic: Graphic,
  id: string,
  direction: 'left' | 'right',
  shown: string[]
) {
  const ids = keyPlaces(graphic)
    .map((p) => p.items.map((i) => i.id))
    .find((p) => p.includes(id))
    ?.filter((i) => shown.includes(i));
  return ids?.[ids.indexOf(id) + (direction === 'right' ? 1 : -1)] ?? null;
}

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

// "Charizard ex (OBF 125), S, 2 of 3"
export function cardNews(graphic: Graphic, id: string) {
  for (const { name, items } of placesOf(graphic)) {
    const at = items.findIndex((i) => i.id === id);
    if (at >= 0) return `${cardLabel(items[at])}, ${name}, ${at + 1} of ${items.length}`;
  }
  return '';
}
