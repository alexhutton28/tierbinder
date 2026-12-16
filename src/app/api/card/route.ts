import { isCardRef, lookupCard } from '../cardSource';

// One card by set code and number: /api/card?set=TWM&number=130
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const set = params.get('set');
  const number = params.get('number');
  if (!isCardRef(set, number)) {
    return Response.json({ error: 'Need a Set Code and Card Number' }, { status: 400 });
  }
  try {
    const { card, fallback } = await lookupCard(set, number!);
    if (!card) return Response.json({ error: 'Card Not Found' }, { status: 404 });
    // The fallback's answer only until TCGdex is likely back
    const cache = fallback
      ? 'public, max-age=300, s-maxage=300'
      : 'public, max-age=86400, s-maxage=604800';
    return Response.json(card, { headers: { 'Cache-Control': cache } });
  } catch (e) {
    console.error('API /api/card error:', e);
    return Response.json({ error: 'Lookup Failed' }, { status: 502 });
  }
}
