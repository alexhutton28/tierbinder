import { fromParams, MAX_SETS } from '../../../searchOptions';
import { searchCards } from '../cardSource';
import { failed } from '../failed';

// Far more than any search has (every basic Forest is five)
const MAX_PAGE = 1000;

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const query = params.get('q')?.trim() ?? '';
  const options = fromParams(params);
  const page = Number(params.get('page') ?? 1);
  if (query.length > 100 || (!query && !options.sets.length)) {
    return Response.json(
      { error: 'Need a Search of up to 100 Characters, or Some Sets' },
      { status: 400 }
    );
  }
  if (options.sets.length > MAX_SETS) {
    return Response.json({ error: `Pick up to ${MAX_SETS} Sets` }, { status: 400 });
  }
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) {
    return Response.json({ error: 'Need a Page Number' }, { status: 400 });
  }
  try {
    return Response.json(await searchCards(query, options, page), {
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
    });
  } catch (e) {
    return failed('/api/magic/search', 'Search Failed', e);
  }
}
