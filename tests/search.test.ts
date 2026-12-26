import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planSearch } from '../src/app/cardNames';
import { defaultPrint, type CardResult } from '../src/app/cards';

const NAMES = [
  'Charizard',
  'Charizard ex',
  'Charizard-EX',
  'Mega Charizard Y ex',
  'Mew ex',
  'Mewtwo ex',
  'Mew & Mewtwo-GX',
  "Farfetch'd",
  'Farfetch’d',
  'Flabébé',
  'Poké Ball',
  'Mr. Mime',
  'Ho-Oh',
  "Boss's Orders",
  "N's Zoroark ex",
  'Unown [A]',
  'Pikachu',
  'ピカチュウ',
];
const matching = (query: string) => {
  const plan = planSearch(query, NAMES);
  return plan ? NAMES.filter(plan.matches) : [];
};

describe('matching card names', () => {
  it.each([
    ['Farfetch’d', ["Farfetch'd", 'Farfetch’d']],
    ["farfetch'd", ["Farfetch'd", 'Farfetch’d']],
    ['farfetchd', ["Farfetch'd", 'Farfetch’d']],
    ['Boss’s Orders', ["Boss's Orders"]],
    ['ns zoroark', ["N's Zoroark ex"]],
    ['flabebe', ['Flabébé']],
    ['poke ball', ['Poké Ball']],
    ['pokeball', ['Poké Ball']],
    ['mr mime', ['Mr. Mime']],
    ['ho oh', ['Ho-Oh']],
    ['hooh', ['Ho-Oh']],
    ['mew mewtwo', ['Mew & Mewtwo-GX']],
    ['unown a', ['Unown [A]']],
    ['ピカチュウ', ['ピカチュウ']],
  ])('ignores punctuation and accents: %s', (query, found) => {
    expect(matching(query)).toEqual(found);
  });

  it('takes the words in any order only when no name has them in the order typed', () => {
    expect(matching('mew ex')).toEqual(['Mew ex']);
    expect(matching('ex charizard')).toEqual([
      'Charizard ex',
      'Charizard-EX',
      'Mega Charizard Y ex',
    ]);
  });

  it('keeps to names with the apostrophe typed, while there are any', () => {
    const names = ["N's Zoroark ex", 'N’s Reshiram', 'Transceiver', "Farfetch'd"];
    const found = (query: string) => {
      const plan = planSearch(query, names);
      return names.filter((name) => plan?.matches(name));
    };
    expect(found("n's")).toEqual(["N's Zoroark ex", 'N’s Reshiram']);
    expect(found('N’s')).toEqual(["N's Zoroark ex", 'N’s Reshiram']);
    expect(planSearch("n's", names)?.spellings).toEqual(["n's", 'n’s']);
    expect(found("trans'ceiver")).toEqual(['Transceiver']);
  });

  it('needs a word of the name for each word typed', () => {
    expect(matching('mewtwo mew')).toEqual(['Mew & Mewtwo-GX']);
  });

  it('forgives a typo only when nothing matches as typed', () => {
    expect(matching('charzard ex')).toEqual(['Charizard ex', 'Charizard-EX']);
    expect(matching('pikahcu')).toEqual(['Pikachu']);
    expect(matching('mew')).not.toContain('Pikachu');
    expect(matching('qwertyuiop')).toEqual([]);
    expect(matching('zzz')).toEqual([]);
  });

  it('corrects a typo that happens to start another word', () => {
    const names = ['Scoop Up', 'Scope Lens', 'Scoparia'];
    const plan = planSearch('scop up', names);
    expect(names.filter((name) => plan?.matches(name))).toEqual(['Scoop Up']);
  });

  it('never guesses at Japanese, where one kana makes another Pokémon', () => {
    expect(planSearch('カイリュー', ['カイリキー'])).toBeNull();
  });

  it('gives the spellings to ask TCGdex for', () => {
    expect(planSearch('farfetchd', NAMES)?.spellings).toEqual(["farfetch'd", 'farfetch’d']);
    expect(planSearch('ex charizard', NAMES)?.spellings).toEqual(['charizard']);
  });
});

const print = (name: string, set = 'TWM', number = '1'): CardResult => ({
  name,
  set,
  number,
  image: '',
  thumb: '',
});

describe('the default print of a loosely typed name', () => {
  it('takes a name that differs only in punctuation or accents', () => {
    expect(defaultPrint([print('Poké Ball')], 'poke ball')?.name).toBe('Poké Ball');
    expect(defaultPrint([print("Boss's Orders")], 'Boss’s Orders')?.name).toBe("Boss's Orders");
  });

  it('keeps to the name as typed over one spelled nearly the same', () => {
    const found = [print('Charizard ex', 'OBF'), print('Charizard-EX', 'EVO')];
    expect(defaultPrint(found, 'Charizard-EX')?.set).toBe('EVO');
  });

  it('takes -EX for the older cards, however they’re spelled', () => {
    const found = [print('Charizard ex', 'PAF'), print('Charizard EX', 'EVO')];
    expect(defaultPrint(found, 'Charizard-EX')?.set).toBe('EVO');
    expect(defaultPrint(found, 'charizard-ex')?.set).toBe('EVO');
    expect(defaultPrint(found, 'Charizard ex')?.set).toBe('PAF');
  });

  it('doesn’t import a guess at a typo as if it were the card', () => {
    expect(defaultPrint([print('Charizard')], 'Charzard')).toBeUndefined();
  });

  it('still takes a card found by its Japanese name', () => {
    expect(defaultPrint([print('Pikachu')], 'ピカチュウ')?.name).toBe('Pikachu');
  });
});

describe('the search route’s source', () => {
  const asked: string[] = [];
  let answers: (path: string) => unknown = () => [];
  beforeEach(() => {
    vi.resetModules();
    asked.length = 0;
    vi.stubGlobal('fetch', async (url: string) => {
      const path = decodeURIComponent(new URL(url).href.replaceAll('+', ' ')).split('/v2/en')[1];
      asked.push(path);
      const answer = answers(path);
      return answer === null
        ? new Response(null, { status: 404 })
        : new Response(JSON.stringify(answer));
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const dragapult = {
    id: 'sv06-130',
    localId: '130',
    name: 'Dragapult ex',
    image: 'https://assets.tcgdex.net/en/sv/sv06/130',
  };
  const search = async (query: string, sets: string[] = []) => {
    const { searchCards } = await import('../src/app/api/cardSource');
    const { results } = await searchCards(query, { sets, reverse: false });
    return results.map((r) => `${r.name} ${r.set} ${r.number}`);
  };

  it.each(['TWM 130', 'twm 130', 'Dragapult ex TWM 130', 'TWM 130/167'])(
    'finds a card by its set and number: %s',
    async (query) => {
      answers = (path) => (path === '/sets/sv06/130' ? dragapult : []);
      expect(await search(query)).toEqual(['Dragapult ex TWM 130']);
    }
  );

  it('doesn’t show another card when the name before the number is wrong', async () => {
    answers = (path) => (path === '/sets/sv06/130' ? dragapult : []);
    expect(await search('Pikachu TWM 130')).toEqual([]);
  });

  it('takes ex after a name for the card, not the set EX', async () => {
    const charizard = { ...dragapult, id: 'ecard1-6', localId: '6', name: 'Charizard' };
    answers = (path) => (path.startsWith('/sets/ecard1/6') ? charizard : []);
    expect(await search('charizard ex 6')).toEqual([]);
    expect(await search('Charizard EX 6')).toEqual(['Charizard EX 6']);
    expect(await search('ex 6')).toEqual(['Charizard EX 6']);
  });

  it('reads the name before a number as loosely as any other', async () => {
    answers = (path) => (path === '/sets/sv06/130' ? { ...dragapult, name: 'Poké Ball' } : []);
    expect(await search('Pokeball TWM 130')).toEqual(['Poké Ball TWM 130']);
  });

  it('leaves guesses at previews out once TCGdex has the name as typed', async () => {
    const card = { ...dragapult, name: 'Sceptilx' };
    answers = (path) => (path.startsWith('/cards') && path.includes('Sceptilx') ? [card] : []);
    expect(await search('Sceptilx')).toEqual(['Sceptilx TWM 130']);
  });

  it('keeps to the ticked sets', async () => {
    answers = (path) => (path === '/sets/sv06/130' ? dragapult : []);
    expect(await search('TWM 130', ['OBF'])).toEqual([]);
  });

  it('finds a card newer than the saved names, as typed', async () => {
    const card = { ...dragapult, name: 'Zzyzxmon' };
    answers = (path) => (path.startsWith('/cards') && path.includes('Zzyzxmon') ? [card] : []);
    expect(await search('Zzyzxmon')).toEqual(['Zzyzxmon TWM 130']);
  });

  it('asks for every spelling at once', async () => {
    await search('farfetchd');
    expect(asked[0]).toContain("farfetch'd|farfetch’d");
  });

  it('falls back to the saved cards, as forgivingly, while TCGdex is down', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    answers = () => {
      throw new Error('down');
    };
    const found = await search('poke ball');
    expect(found.length).toBeGreaterThan(0);
    expect(found.every((name) => name.includes('Poké Ball'))).toBe(true);
  });
});
