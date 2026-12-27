// Writes the Magic set filter's sets and the newest set's pool from Scryfall
// (docs/notes/magic.md). Run weekly by .github/workflows/card-data.yml.
import { readFileSync, writeFileSync } from 'node:fs';
import { format, resolveConfig } from 'prettier';

const DIR = 'src/app/api/magic';
const HEADERS = {
  'User-Agent': 'TierBinder/1.0',
  Accept: 'application/json;q=0.9,*/*;q=0.8',
};

// Tokens, art cards and the like, which the card search leaves out too
const NOT_CARDS = new Set(['token', 'memorabilia', 'minigame']);
// The sets people open packs of, so the newest isn't a promo or a Commander deck
const MAIN = new Set(['expansion', 'core', 'masters', 'draft_innovation']);
const FULL_SET = 50;
// As newestPool.ts: six shown, and as many spares
const CANDIDATES = 12;
// Fewer than this share of the sets there were means Scryfall answered wrong
const KEPT = 0.95;

async function get(path) {
  const res = await fetch(`https://api.scryfall.com${path}`, {
    headers: HEADERS,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Scryfall ${path}: ${res.status}`);
  return res.json();
}

const read = (name) => {
  try {
    return JSON.parse(readFileSync(`${DIR}/${name}`, 'utf8'));
  } catch {
    return null;
  }
};
// As the repo formats it, so a refresh's diff shows only what changed. A set a line: Prettier
// keeps an object on the line it's given on.
const lines = (list) => `[\n${list.map((item) => JSON.stringify(item)).join(',\n')}\n]`;
const write = async (name, text) => {
  const filepath = `${DIR}/${name}`;
  const options = { ...(await resolveConfig(filepath)), filepath };
  writeFileSync(filepath, await format(text, options));
};

const listed = (await get('/sets')).data.filter(
  (set) => !set.digital && set.card_count > 0 && !NOT_CARDS.has(set.set_type)
);
const sets = listed
  .map((set) => ({ code: set.code.toUpperCase(), name: set.name, date: set.released_at }))
  .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));
const before = read('sets.json') ?? [];
if (sets.length < before.length * KEPT) {
  throw new Error(`Only ${sets.length} sets, from ${before.length}: nothing written`);
}

const today = new Date().toISOString().slice(0, 10);
const newest = listed
  .filter((set) => MAIN.has(set.set_type) && set.card_count >= FULL_SET && set.released_at <= today)
  .sort((a, b) => b.released_at.localeCompare(a.released_at))[0];
const params = new URLSearchParams({
  q: `e:${newest.code} game:paper r:mythic`,
  unique: 'cards',
  order: 'set',
});
const cards = (await get(`/cards/search?${params}`)).data
  .flatMap((card) => {
    const front = card.image_uris ? card : card.card_faces?.[0];
    if (!front?.image_uris || ['missing', 'placeholder'].includes(card.image_status)) return [];
    return {
      set: card.set.toUpperCase(),
      number: card.collector_number,
      name: front.name,
      image: front.image_uris.large,
      thumb: front.image_uris.normal,
    };
  })
  .slice(0, CANDIDATES);
if (!cards.length) throw new Error(`${newest.name} has no cards to show: nothing written`);

const had = new Set(before.map((set) => set.code));
for (const set of sets)
  if (!had.has(set.code)) console.log(`New Magic set: ${set.name} (${set.code})`);
console.log(`${sets.length} Magic sets; the newest is ${newest.name}`);
await write('sets.json', lines(sets));
await write(
  'newest-set.json',
  JSON.stringify({ name: newest.name, filter: newest.code.toUpperCase(), cards }, null, 2)
);
