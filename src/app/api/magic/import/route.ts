import type { ImportCard } from '../../../importText';
import { MAX_LOOKUP } from '../../../magic';
import { importCards } from '../cardSource';
import { failed } from '../failed';

const isText = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max;

function parseCards(body: unknown): ImportCard[] | null {
  const cards = (body as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(cards) || cards.length > MAX_LOOKUP) return null;
  const read: ImportCard[] = [];
  for (const card of cards as Partial<ImportCard>[]) {
    if (!isText(card?.name, 1000)) return null;
    // An overlong name isn't a card's, but shouldn't stop the others
    read.push({
      name: card.name!.slice(0, 200),
      ...(isText(card.set, 8) && { set: card.set }),
      ...(isText(card.number, 12) && { number: card.number }),
    });
  }
  return read;
}

export async function POST(req: Request) {
  const cards = parseCards(await req.json().catch(() => null));
  if (!cards) return Response.json({ error: `Need up to ${MAX_LOOKUP} Cards` }, { status: 400 });
  try {
    return Response.json({ cards: await importCards(cards) });
  } catch (e) {
    return failed('/api/magic/import', 'Import Failed', e);
  }
}
