// Regenerates src/app/api/tcgdex-sets.json: every English TCGdex set's official code
// (TWM, PRE, MEG), name and release date, which TCGdex only gives one set at a time.
// Search sorts by the date, its set filter lists the names, and imports and saved boards
// use the codes. Sets released after the last run still work: the API looks up any set
// missing here (see tcgdex.ts), though the set filter won't list them until the next run.
// It also writes src/app/api/extra-images.json (read only by the API, so it stays out of
// the page's code): images for the cards the API gives none, by TCGdex set id and card id.
// First TCGdex's own, when the asset host has one anyway, in the set's folder (some
// promos) or, for a subset, its main set's (the galleries and Shiny Vault, filed there);
// then pokemon-tcg-data's (the JSON behind pokemontcg.io, on GitHub, images hosted by
// Scrydex and pokemontcg.io), matched by set code, number and name. Every image is checked
// to load. Codes with no cards to show are marked `empty` and left out of the set filter:
// no card with an image anywhere, or a code the search can't take (EX5.5).
// It also lists the sets it leaves out (TCG Pocket's) in src/app/api/tcgdex-skipped.json,
// and writes the Japanese sets previewed until their English release (from CardCorpus) to
// src/app/api/preview-sets.json and preview-cards.json.
// Run with `npm run tcgdex:sets` and commit the five files.
import { readFile, writeFile } from 'node:fs/promises';

const API = 'https://api.tcgdex.net/v2/en';
const ASSETS = 'https://assets.tcgdex.net/en';
const FILL_DATA = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master';
// pokemon-tcg-data's promo codes, where they differ from TCGdex's
const FILL_CODES = { SMP: 'PR-SM', SVP: 'PR-SV', SWSHP: 'PR-SW', BWP: 'PR-BLW', XYP: 'PR-XY' };
// As in tcgdex.ts
const SET_CODE = /^[A-Za-z0-9-]{2,8}$/;
const CARD_NUMBER = /^[A-Za-z0-9-]{1,8}$/;
// TCG Pocket is a separate game with its own cards
const SKIP_SERIES = new Set(['tcgp']);

async function get(path, base = API) {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

// As in tcgdex.ts: sets left out, so their images aren't looked for
const MISNUMBERED = new Set(['30th-c']);

// Whether both of a card's images (the board's and the thumbnail) load. Only a 404 means
// no image; anything else failing stops the run, so an outage or rate limit isn't written
// down as cards without images.
async function loads(urls) {
  for (const url of urls) {
    const res = await fetch(url, { method: 'HEAD' });
    if (res.status === 404) return false;
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    if (!res.headers.get('Content-Type')?.startsWith('image/')) return false;
  }
  return true;
}

// Of these cards' [board image, thumbnail] pairs (by card id), the ones that load, eight
// checked at a time
async function loading(pairs) {
  const ok = {};
  for (let i = 0; i < pairs.length; i += 8) {
    const batch = pairs.slice(i, i + 8);
    const has = await Promise.all(batch.map(([, urls]) => loads(urls)));
    batch.forEach(([id, urls], j) => has[j] && (ok[id] = urls));
  }
  return ok;
}

// TCGdex's own images for the cards of a set the API gives none, by card id: in the set's
// folder (series/set), then for a subset in its main set's (`main`)
async function onAssetHost(s, main, missing) {
  const found = {};
  for (const id of [s.id, main].filter(Boolean)) {
    const base = `${ASSETS}/${s.serie.id}/${id}`;
    const left = missing.filter((card) => !found[card]);
    Object.assign(
      found,
      await loading(
        left.map((card) => [card, ['high', 'low'].map((q) => `${base}/${card}/${q}.webp`)])
      )
    );
  }
  return found;
}

// For matching across sources: numbers without padding (073, SV001 and TG01 as 73, SV1
// and TG1), and names in lower case letters and digits only (Zoroark GX, Zoroark-GX),
// without a leading "Basic" (Basic Grass Energy, Grass Energy)
const numberKey = (n) => n.replace(/^([A-Za-z]*)0+(?=\d)/, '$1').toUpperCase();
const nameKey = (n) =>
  n
    .toLowerCase()
    .replace(/^basic /, '')
    .replace(/[^a-z0-9]/g, '');

const list = await get('/sets');
const details = [];
for (let i = 0; i < list.length; i += 8) {
  details.push(...(await Promise.all(list.slice(i, i + 8).map((s) => get(`/sets/${s.id}`)))));
}
const official = (s) => s.abbreviation?.official ?? s.tcgOnline ?? s.id.toUpperCase();
// A subset's main set: the set with its code and no subset part (CRZ:GG's is CRZ)
const mains = new Map(
  details.filter((s) => !official(s).includes(':')).map((s) => [official(s), s.id])
);

const sets = {};
// Images for cards the API gives none, by set id and card id; codes with a card that has
// an image; and the cards still without one, by set
const extra = {};
// Sets left out (TCG Pocket's), so the API doesn't take them for sets newer than this file
const skipped = [];
const withImages = new Set();
const stillMissing = [];
let fromTcgdex = 0;
for (const s of details) {
  if (SKIP_SERIES.has(s.serie?.id)) {
    skipped.push(s.id);
    continue;
  }
  // Subsets (SIT:TG, CRZ:GG) share their main set's code, as on the cards
  const [code, part] = official(s).split(':');
  sets[s.id] = { code, name: s.name, date: s.releaseDate ?? '' };
  if (s.cards?.some((card) => card.image)) withImages.add(code);
  if (MISNUMBERED.has(s.id)) continue;
  const missing = s.cards?.filter((card) => !card.image) ?? [];
  const found = await onAssetHost(
    s,
    part ? mains.get(code) : undefined,
    missing.map((c) => c.localId)
  );
  if (Object.keys(found).length) {
    extra[s.id] = found;
    withImages.add(code);
    fromTcgdex += Object.keys(found).length;
  }
  const left = missing.filter((card) => !found[card.localId]);
  if (left.length) stillMissing.push({ s, code, missing: left });
}

// The rest from pokemon-tcg-data: its sets by code (or by name, for the few without one).
// Sets that share a code can share numbers (Celebrations and its Classic Collection), so
// each number keeps every card, and only one with the same name is used.
const fillSets = await get('/sets/en.json', FILL_DATA);
let fromFill = 0;
for (const { s, code, missing } of stillMissing) {
  const matches = fillSets.filter((f) =>
    f.ptcgoCode ? f.ptcgoCode === (FILL_CODES[code] ?? code) : f.name === s.name
  );
  const cards = new Map();
  for (const f of matches) {
    for (const card of await get(`/cards/en/${f.id}.json`, FILL_DATA)) {
      if (!card.images?.large || !card.images?.small) continue;
      const key = numberKey(card.number);
      cards.set(key, [...(cards.get(key) ?? []), card]);
    }
  }
  const pairs = missing.flatMap((card) => {
    // A different name means a different card under that number: left out
    const match = cards
      .get(numberKey(card.localId))
      ?.find((c) => nameKey(c.name) === nameKey(card.name));
    return match ? [[card.localId, [match.images.large, match.images.small]]] : [];
  });
  const found = await loading(pairs);
  if (Object.keys(found).length) {
    extra[s.id] = { ...extra[s.id], ...found };
    withImages.add(code);
    fromFill += Object.keys(found).length;
  }
}

const codes = [...new Set(Object.values(sets).map((s) => s.code))];
const empty = new Set(codes.filter((code) => !withImages.has(code) || !SET_CODE.test(code)));
for (const set of Object.values(sets)) if (empty.has(set.code)) set.empty = true;

const sortedKeys = (o) =>
  Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
const sorted = sortedKeys(sets);
const out = new URL('../src/app/api/tcgdex-sets.json', import.meta.url);
await writeFile(out, JSON.stringify(sorted, null, 2) + '\n');
const extraOut = new URL('../src/app/api/extra-images.json', import.meta.url);
const extraSorted = sortedKeys(
  Object.fromEntries(Object.entries(extra).map(([id, cards]) => [id, sortedKeys(cards)]))
);
await writeFile(extraOut, JSON.stringify(extraSorted, null, 2) + '\n');
const skippedOut = new URL('../src/app/api/tcgdex-skipped.json', import.meta.url);
await writeFile(skippedOut, JSON.stringify(skipped.sort(), null, 2) + '\n');

// Japanese sets not out in English yet, from CardCorpus (cardcorpus.com: CC BY 4.0, no
// key), previewed until TCGdex has the English set: Japanese expansions from the last
// PREVIEW_DAYS whose English equivalent (CardCorpus's `links`) isn't among the codes above
// with images. A set drops out on the first run after both TCGdex has the English set's
// images and CardCorpus links to it, so search never has neither; a preview still unlinked
// after LINK_DAYS is reported, since it may be showing beside its English set. Their codes
// are kept in upper case, as search options are. This runs after the TCGdex files are
// written: if CardCorpus fails, the run keeps the last preview files and says so.
const CORPUS = 'https://pokemon.cardcorpus.com/v1';
const PICTURES = 'https://img.cardcorpus.com/s1';
const PREVIEW_TYPES = new Set(['expansion', 'special_expansion']);
const PREVIEW_DAYS = 365;
const LINK_DAYS = 90;
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const previewSetsOut = new URL('../src/app/api/preview-sets.json', import.meta.url);
const previewCardsOut = new URL('../src/app/api/preview-cards.json', import.meta.url);
// The cards' pictures already checked on an earlier run, which aren't checked again:
// CardCorpus asks not to crawl its image host
const checked = new Set(
  Object.values(JSON.parse(await readFile(previewCardsOut, 'utf8').catch(() => '{}')))
    .flat()
    .map((card) => card[3])
);

// By code: the set's name and date (for the page's set filter), and its cards (read only
// by the API): number as printed (unpadded, as tcgdex.ts's printed()), English name,
// Japanese name and picture id
async function previews() {
  const served = new Set(codes.filter((code) => !empty.has(code)));
  const englishCodes = new Map(
    (await get('/sets/english.json', CORPUS)).sets.map((s) => [s.id, s.code])
  );
  const previewSets = {};
  const previewCards = {};
  for (const brief of (await get('/sets/japanese.json', CORPUS)).sets) {
    if (!PREVIEW_TYPES.has(brief.type) || !(brief.released?.date >= daysAgo(PREVIEW_DAYS))) {
      continue;
    }
    const s = await get(`/sets/${brief.id}.json`, CORPUS);
    const english = (s.links ?? []).filter((l) => l.catalog === 'english');
    if (english.some((l) => served.has(englishCodes.get(l.id)))) continue;
    const code = s.code?.toUpperCase();
    if (!code || !SET_CODE.test(code) || !Array.isArray(s.cards) || !s.released?.date) continue;
    if (codes.includes(code) || code in previewSets) {
      console.warn(`Skipped Japanese ${s.id}: its code ${code} is taken`);
      continue;
    }
    if (s.released.date < daysAgo(LINK_DAYS)) {
      console.warn(
        `Japanese ${s.id} is still previewed ${LINK_DAYS}+ days after release: check whether TCGdex has its English set`
      );
    }
    const picture = (card) => card.picture?.front?.image;
    const pairs = s.cards.flatMap((card) => {
      const id = picture(card);
      if (!id || !/^[0-9a-f]+$/.test(id) || checked.has(id)) return [];
      return [[id, [960, 240].map((width) => `${PICTURES}/${width}/${id}.avif`)]];
    });
    const loaded = await loading(pairs);
    // Only cards with a picture that loads, a number the API takes and a name, the first
    // of each number: one bad record would otherwise break every search
    const numbers = new Set();
    const cards = s.cards.flatMap((card) => {
      const id = picture(card);
      const number = card.number?.short;
      const name = card.englishName ?? card.name;
      if (!id || !(checked.has(id) || loaded[id])) return [];
      if (typeof number !== 'string' || !CARD_NUMBER.test(number)) return [];
      if (typeof name !== 'string' || typeof card.name !== 'string') return [];
      const printed = /^\d+$/.test(number) ? String(Number(number)) : number.toUpperCase();
      if (numbers.has(printed)) return [];
      numbers.add(printed);
      return [[printed, name, card.name, id]];
    });
    if (!cards.length) continue;
    previewSets[code] = { name: `${s.englishName ?? s.name} (Japanese)`, date: s.released.date };
    previewCards[code] = cards;
  }
  return { previewSets, previewCards };
}

let previewed;
try {
  const { previewSets, previewCards } = await previews();
  await writeFile(previewSetsOut, JSON.stringify(sortedKeys(previewSets), null, 2) + '\n');
  await writeFile(previewCardsOut, JSON.stringify(sortedKeys(previewCards), null, 2) + '\n');
  previewed = `Previewing ${Object.keys(previewSets).join(', ') || 'no'} Japanese sets.`;
} catch (e) {
  previewed = `Couldn't update the Japanese previews (${e.message}): kept the last ones.`;
}

const left = stillMissing.reduce((n, m) => n + m.missing.length, 0) - fromFill;
console.log(
  `Wrote ${Object.keys(sorted).length} sets (${empty.size} codes empty), and images for ${fromTcgdex} cards from TCGdex's asset host and ${fromFill} from pokemon-tcg-data (${left} cards still without one). ${previewed}`
);
