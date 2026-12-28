import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planSearch } from '../src/app/cardNames';
import { parseMagicImport, parseMagicLine, resolveMagicCards } from '../src/app/magic';

const NAMES = [
  '"Ach! Hans, Run!"',
  '"Lifetime" Pass Holder',
  'Delver of Secrets // Insectile Aberration',
  'Fire // Ice',
  'Jötun Grunt',
  'Lightning Bolt',
  'Lightning Helix',
  "Lim-Dûl's Vault",
  'Llanowar Elves',
  "Urza's Saga",
];

const image = (id: string) => ({ normal: `https://x/n/${id}.jpg`, large: `https://x/l/${id}.jpg` });
const print = (name: string, set: string, collector_number: string) => ({
  name,
  set,
  collector_number,
  image_status: 'highres_scan',
  image_uris: image(name),
});
const DELVER = {
  ...print('Delver of Secrets // Insectile Aberration', 'isd', '51'),
  image_uris: undefined,
  card_faces: [
    { name: 'Delver of Secrets', image_uris: image('front') },
    { name: 'Insectile Aberration', image_uris: image('back') },
  ],
};

// Scryfall, answering from `answers` by the start of the path
type Answer = unknown | ((url: URL, body: string) => unknown);
let asked: { path: string; q: string | null; params: URLSearchParams; body: string }[];
let answers: Record<string, Answer>;
let source: typeof import('../src/app/api/magic/cardSource');
beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 100 });
  asked = [];
  answers = { '/catalog/card-names': { data: NAMES } };
  vi.stubGlobal('fetch', async (address: string, init?: { body?: string }) => {
    const url = new URL(address);
    const body = init?.body ?? '';
    const { pathname: path, searchParams: params } = url;
    asked.push({ path, q: params.get('q'), params, body });
    const answer = answers[Object.keys(answers).find((key) => path.startsWith(key)) ?? ''];
    if (answer instanceof Response) return answer;
    const data = typeof answer === 'function' ? answer(url, body) : answer;
    return data ? Response.json(data) : new Response('{}', { status: 404 });
  });
  // Afresh, since it keeps the names and its turn between requests
  vi.resetModules();
  source = await import('../src/app/api/magic/cardSource');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const found = (...data: unknown[]) => ({ data, total_cards: data.length, has_more: false });
const search = (query: string, sets: string[] = [], reverse = false, page = 1) =>
  source.searchCards(query, { sets, reverse }, page);
const searches = () => asked.filter(({ path }) => path === '/cards/search');

describe('the Magic search', () => {
  it.each([
    ['bolt', 'name:"bolt"'],
    ['fire ice', 'name:"fire // ice"'],
    ['lim-duls vault', 'name:"lim-dûl\'s vault"'],
    ['urzas saga', 'name:"urza\'s saga"'],
    ['llanowar elvs', '!"Llanowar Elves"'],
    ['bolt lightning', '!"Lightning Bolt"'],
    ['lifetime pass', '(name:"lifetime" name:"pass")'],
    ['jotungrunt', '!"Jötun Grunt"'],
    ['ach hans', `!'"Ach! Hans, Run!"'`],
  ])('asks for %s as Scryfall spells it', async (query, name) => {
    answers['/cards/search'] = found();
    await search(query);
    expect(searches().map(({ q }) => q)).toEqual([`(${name}) game:paper`]);
  });

  it('never sends what was typed as search syntax', async () => {
    answers['/cards/search'] = found();
    for (const query of ['bolt" or t:land', 'e:lea', 'xyzzyx', '"']) await search(query);
    expect(searches().every(({ q }) => !q!.includes('t:land') && !q!.includes('e:lea'))).toBe(true);
  });

  it('keeps a long search within what Scryfall takes', async () => {
    const names = Array.from({ length: 500 }, (_, i) => `Red Creature Number ${i} Dragon`);
    const plan = planSearch('dragon red', names)!;
    const query = source.nameQuery(plan, names, 900);
    expect(query.length).toBeLessThanOrEqual(900);
    expect(query).toMatch(/^\(!"Red Creature Number \d Dragon" or .*"\)$/);
  });

  it('lists newest first, or one set by number', async () => {
    answers['/cards/search'] = found();
    const order = async (...args: Parameters<typeof search>) => {
      await search(...args);
      const { q, params } = searches().at(-1)!;
      return [q, params.get('order'), params.get('dir')];
    };
    const sets = '(e:lea or e:2x2)';
    expect(await order('', ['LEA'])).toEqual(['game:paper (e:lea)', 'set', 'asc']);
    expect(await order('', ['LEA'], true)).toEqual(['game:paper (e:lea)', 'set', 'desc']);
    expect(await order('', ['LEA', '2X2'])).toEqual([`game:paper ${sets}`, 'released', 'desc']);
    expect((await order('', ['LEA', '2X2'], true))[2]).toBe('asc');
  });

  it('shows a double-faced card by its front, and leaves out one with no picture', async () => {
    const none = { ...print('Lightning Bolt', 'lea', '1'), image_status: 'missing' };
    answers['/cards/search'] = found(DELVER, none);
    expect((await search('delver')).results).toEqual([
      {
        set: 'ISD',
        number: '51',
        name: 'Delver of Secrets',
        image: 'https://x/l/front.jpg',
        thumb: 'https://x/n/front.jpg',
      },
    ]);
  });

  it('says which page is next', async () => {
    answers['/cards/search'] = { ...found(DELVER), total_cards: 300, has_more: true };
    expect(await search('delver', [], false, 2)).toMatchObject({ total: 300, next: 3 });
    expect(searches()[0].params.get('page')).toBe('2');
  });

  it('finds a card by its set and number', async () => {
    answers['/cards/2x2/117'] = print('Lightning Bolt', '2x2', '117');
    for (const query of ['2X2 117', '(2x2) 117', 'lightning bolt 2x2 117']) {
      expect((await search(query)).results).toMatchObject([{ set: '2X2', number: '117' }]);
    }
    expect((await search('llanowar elves 2x2 117')).results).toEqual([]);
  });

  it('leaves Scryfall alone once told to slow down', async () => {
    answers['/cards/search'] = new Response('', { status: 429 });
    await expect(search('bolt')).rejects.toThrow('slow down');
    const count = asked.length;
    await expect(search('bolt')).rejects.toThrow('as Scryfall asked');
    expect(asked).toHaveLength(count);
  });

  it('drops searches already waiting when told to slow down', async () => {
    answers['/cards/search'] = found();
    await search('bolt');
    answers['/cards/search'] = new Response('', { status: 429 });
    const count = asked.length;
    const waiting = await Promise.allSettled(['bolt', 'helix', 'elves'].map((q) => search(q)));
    expect(waiting.map(({ status }) => status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(asked).toHaveLength(count + 1);
  });
});

describe('importing Magic cards', () => {
  it('reads deck lists as other sites export them', () => {
    const bolt = { name: 'Lightning Bolt' };
    for (const [line, card] of [
      ['Lightning Bolt', bolt],
      ['4 Lightning Bolt', bolt],
      ['4x Lightning Bolt', bolt],
      ['1 Lightning Bolt (2X2) 117', { ...bolt, set: '2X2', number: '117' }],
      ['1 Lightning Bolt (2x2) 117 *F*', { ...bolt, set: '2X2', number: '117' }],
      ['1 Lightning Bolt (2X2)', { ...bolt, set: '2X2' }],
      ['Lightning Bolt 2X2 117', { ...bolt, set: '2X2', number: '117' }],
      ['Pink Horror (40K) 136★', { name: 'Pink Horror', set: '40K', number: '136★' }],
      ['1 Fire / Ice (DMR) 215', { name: 'Fire // Ice', set: 'DMR', number: '215' }],
      ['1996 World Champion', { name: '1996 World Champion' }],
      ['Borrowing 100,000 Arrows', { name: 'Borrowing 100,000 Arrows' }],
      ['1 Hazmat Suit (Used)', { name: 'Hazmat Suit (Used)' }],
      ['Sideboard', null],
      ['Commander:', null],
    ] as const) {
      expect(parseMagicLine(line), line).toEqual(card);
    }
  });

  it('groups them as every import does', () => {
    expect(parseMagicImport('Deck\n1 Sol Ring\n# S\nFire // Ice')).toEqual({
      tray: [{ name: 'Sol Ring', line: 2 }],
      groups: [{ name: 'S', cards: [{ name: 'Fire // Ice', line: 4 }] }],
    });
  });

  it('skips the deck’s name in an Arena export', () => {
    expect(parseMagicImport('About\nName My Deck\n\nDeck\n1 Sol Ring').tray).toEqual([
      { name: 'Sol Ring', line: 5 },
    ]);
    expect(parseMagicImport('Name Sticker Goblin').tray).toHaveLength(1);
  });

  it('looks SP//dr up whole', async () => {
    answers['/cards/collection'] = found(print('SP//dr, Piloted by Peni', 'spm', '147'));
    expect(await source.importCards([{ name: 'SP//dr, Piloted by Peni' }])).toMatchObject([
      { set: 'SPM' },
    ]);
    expect(asked[0].body).toContain('SP//dr, Piloted by Peni');
  });

  it('takes the print named, else the usual one, in the order asked', async () => {
    const bolt = print('Lightning Bolt', '2x2', '117');
    const usual = [print('Fire // Ice', 'dmr', '215'), print('Jötun Grunt', 'cmd', '16'), DELVER];
    answers['/cards/collection'] = (_: URL, body: string) =>
      body.includes('collector_number') ? found(bolt) : found(...usual);
    const cards = await source.importCards([
      { name: 'Delver of Secrets' },
      { name: 'Lightning Bolt', set: '2X2', number: '117' },
      // Another card's number
      { name: 'Jotun Grunt', set: '2X2', number: '117' },
      { name: 'Fire // Ice' },
      { name: 'No Such Card' },
    ]);
    expect(cards.map((card) => card && `${card.name} ${card.set} ${card.number}`)).toEqual([
      'Delver of Secrets ISD 51',
      'Lightning Bolt 2X2 117',
      'Jötun Grunt CMD 16',
      'Fire // Ice DMR 215',
      null,
    ]);
    // The batch, then those it didn't have
    expect(asked).toHaveLength(2);
    expect(JSON.parse(asked[1].body).identifiers).toContainEqual({ name: 'Fire' });
  });

  it('looks cards up in batches Scryfall takes, keeping their order', async () => {
    const sizes: number[] = [];
    vi.stubGlobal('fetch', async (_: string, { body }: { body: string }) => {
      const { cards } = JSON.parse(body) as { cards: { name: string }[] };
      sizes.push(cards.length);
      return Response.json({ cards: cards.map(({ name }) => ({ name, image: 'i', set: 'S' })) });
    });
    const lines = Array.from({ length: 160 }, (_, i) => ({ name: `Card ${i}`, line: i + 1 }));
    const items = await resolveMagicCards(lines);
    expect(sizes).toEqual([75, 75, 10]);
    expect(items.map((item) => item?.name)).toEqual(lines.map((line) => line.name));
  });
});
