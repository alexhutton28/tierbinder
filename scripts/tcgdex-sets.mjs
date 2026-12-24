// Run with `npm run tcgdex:sets` and commit the six files it writes in src/app/api:
// tcgdex-sets.json (every English TCGdex set's official code, name and release date, which
// TCGdex only gives one set at a time), extra-images.json (images for cards the API gives
// none: TCGdex's own asset host first, then CardCorpus, then pokemon-tcg-data),
// tcgdex-skipped.json (TCG Pocket's sets), preview-sets.json and preview-cards.json
// (Japanese sets not out in English yet) and fallback-cards.json (for while TCGdex is
// down). Codes with no cards to show are marked `empty`: no card with an image anywhere, or
// a code the search can't take (EX5.5). See docs/notes/tcgdex.md.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const API = 'https://api.tcgdex.net/v2/en';
const ASSETS = 'https://assets.tcgdex.net/en';
const FILL_DATA = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master';
// cardcorpus.com: CC BY 4.0, no key. Its JSON API and its picture host.
const CORPUS = 'https://pokemon.cardcorpus.com/v1';
const PICTURES = 'https://img.cardcorpus.com/s1';
// ms, and how many requests each fill-in host refused
const FILL_TIMEOUT = 10_000;
const refused = {};
const isCorpus = (urls) => urls?.[0].startsWith(PICTURES);
const corpusPair = (id) => [960, 240].map((width) => `${PICTURES}/${width}/${id}.avif`);
// pokemon-tcg-data's promo codes, where they differ from TCGdex's
const FILL_CODES = { SMP: 'PR-SM', SVP: 'PR-SV', SWSHP: 'PR-SW', BWP: 'PR-BLW', XYP: 'PR-XY' };
// As in tcgdex.ts
const SET_CODE = /^[A-Za-z0-9-]{2,8}$/;
const CARD_NUMBER = /^[A-Za-z0-9-]{1,8}$/;
// TCG Pocket is a separate game with its own cards
const SKIP_SERIES = new Set(['tcgp']);

async function get(path, base = API) {
  const res = await fetch(`${base}${path}`);
  if (!res.ok) throw Object.assign(new Error(`${path}: ${res.status}`), { status: res.status });
  return res.json();
}

// Formatted as Prettier would, so formatting the repo leaves these files alone
async function writeJson(url, data) {
  const options = await prettier.resolveConfig(fileURLToPath(url));
  await writeFile(
    url,
    await prettier.format(JSON.stringify(data, null, 2), { ...options, parser: 'json' })
  );
}

// As in tcgdex.ts: sets left out, so their images aren't looked for
const MISNUMBERED = new Set(['30th-c']);

// Only a 404 or 410 means no image; anything else failing stops the run, so an outage or
// rate limit isn't written down as cards without images
const GONE = new Set([404, 410]);
async function loads(urls) {
  for (const url of urls) {
    const res = await fetch(url, { method: 'HEAD' });
    if (GONE.has(res.status)) return false;
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    if (!res.headers.get('Content-Type')?.startsWith('image/')) return false;
  }
  return true;
}

// `pairs` is [board image, thumbnail] by card id. Eight checked at a time.
async function loading(pairs) {
  const ok = {};
  for (let i = 0; i < pairs.length; i += 8) {
    const batch = pairs.slice(i, i + 8);
    const has = await Promise.all(batch.map(([, urls]) => loads(urls)));
    batch.forEach(([id, urls], j) => has[j] && (ok[id] = urls));
  }
  return ok;
}

// TCGdex files some images its API doesn't list: in the set's folder (some promos), or for
// a subset in its main set's (`main`: the galleries and Shiny Vault)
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

// For matching across sources: numbers without padding (073, SV001 and TG01 as 73, SV1 and
// TG1), and names in lower case letters and digits only (Zoroark GX, Zoroark-GX), without a
// leading "Basic" (Basic Grass Energy, Grass Energy)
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
// The set with a subset's code and no subset part (CRZ:GG's is CRZ)
const mains = new Map(
  details.filter((s) => !official(s).includes(':')).map((s) => [official(s), s.id])
);

const sets = {};
// By set id and card id; codes with a card that has an image; and the cards still without
// one, by set
const extra = {};
// So the API doesn't take them for sets newer than this file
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

// CardCorpus's cards are paired by TCGdex card id (its ids/tcgdex.json), never by set code:
// its codes differ for some sets and some clash. If it fails, the run goes on: the cards it
// filled last time keep those pictures unchecked, and pokemon-tcg-data fills the rest. The
// two sources name some cards differently (Dusknoir and Dusknoir LV.X, Mewtwo Star and
// Mewtwo ☆, Boss's Orders with and without "(Giovanni)", Impostor and Imposter Professor
// Oak), so names only need to start alike: enough to catch a card paired with another.
const sameCard = (a, b) => {
  const [x, y] = [nameKey(a), nameKey(b)];
  // A short name (N, Mew, Uxie) must be the whole other name or its first word (Uxie LV.X)
  if (x.length < 5 || y.length < 5) {
    const [short, long] = [a, b].map((n) => n.toLowerCase()).sort((m, n) => m.length - n.length);
    return x === y || long.startsWith(`${short} `);
  }
  return x.slice(0, 5) === y.slice(0, 5);
};
const corpus = await Promise.all([
  get('/ids/tcgdex.json', CORPUS),
  get('/cards/english.json', CORPUS),
])
  .then(([ids, english]) => {
    // A changed format fails here, like an outage, rather than crashing the run later
    if (typeof ids?.cards?.en !== 'object' || !ids.cards.en || !Array.isArray(english?.cards)) {
      throw new Error('its files changed format');
    }
    return {
      paired: ids.cards.en,
      cards: new Map(english.cards.map((card) => [`${card.set}/${card.id}`, card])),
    };
  })
  .catch((e) => {
    console.warn(`Couldn't read CardCorpus (${e.message}): kept the last run's pictures from it.`);
    return null;
  });
// Search's fallback takes names that only start alike (`sameCard`); a fill-in, which is the
// card's picture on boards, needs the same name (`exact`), so Pikachu is never shown as
// Pikachu V
function corpusPicture(card, exact = false) {
  const ref = corpus?.paired[card.id];
  const found = ref && corpus.cards.get(`${ref.set}/${ref.id}`);
  const id = found?.picture?.front?.image;
  if (typeof id !== 'string' || !/^[0-9a-f]+$/.test(id)) return { unpaired: true };
  const name = found.englishName ?? found.name ?? '';
  // A note in brackets at the end, as CardCorpus adds some (Birthday Pikachu), doesn't
  // count
  const bare = (n) => nameKey(n.replace(/\s*\([^)]*\)$/, ''));
  const same = exact ? bare(name) === bare(card.name) : sameCard(name, card.name);
  if (!same) return { mismatched: true };
  return { id };
}

const lastExtra = JSON.parse(
  await readFile(new URL('../src/app/api/extra-images.json', import.meta.url), 'utf8').catch(
    () => '{}'
  )
);
// Only pokemon-tcg-data's: not TCGdex's own or CardCorpus's, which keeps its own below
const lastFill = (setId, cardId) => {
  const urls = lastExtra[setId]?.[cardId];
  return urls && !urls[0].startsWith(ASSETS) && !isCorpus(urls) ? urls : undefined;
};

// pokemon-tcg-data's set list is read before CardCorpus's pictures are checked, so a run it
// stops (GitHub failing) doesn't leave those checks to be made again on the next. Sets that
// share a code can share numbers (Celebrations and its Classic Collection), so each number
// keeps every card, and only one with the same name is used. If its JSON is gone from
// GitHub (its API ends March 1, 2027, and the repo may follow), the cards the last run
// filled from it keep those images while they still load (`lastFill`).
const fillSets = await get('/sets/en.json', FILL_DATA).catch((e) => {
  if (!GONE.has(e.status)) throw e;
  return null;
});

// CardCorpus's pictures are checked once each, as it asks not to be crawled: one the last
// run used is taken as still there. One that can't be checked keeps the last run's picture
// for the card, if it had one. If CardCorpus's JSON fails, or pairs far fewer cards than
// the last run's (its files cut short or changing), every card keeps the last run's picture
// from it and nothing new is added.
const lastCorpus = (setId, cardId) => {
  const urls = lastExtra[setId]?.[cardId];
  return isCorpus(urls) ? urls : undefined;
};
const corpusPairs = new Map(
  stillMissing.map(({ s, missing }) => [
    s,
    missing.flatMap((card) => {
      const { id } = corpusPicture(card, true);
      return id ? [[card.localId, corpusPair(id)]] : [];
    }),
  ])
);
const lastCorpusCount = Object.values(lastExtra)
  .flatMap((cards) => Object.values(cards))
  .filter(isCorpus).length;
const pairedCount = [...corpusPairs.values()].reduce((n, pairs) => n + pairs.length, 0);
let corpusFill = !!corpus;
if (corpus && pairedCount < lastCorpusCount * 0.9) {
  console.warn(
    `CardCorpus paired only ${pairedCount} cards, down from ${lastCorpusCount}: kept the last run's pictures from it.`
  );
  corpusFill = false;
}
let fromCorpus = 0;
let corpusUnchecked = 0;
for (const entry of stillMissing) {
  const { s, code, missing } = entry;
  const found = {};
  if (!corpusFill) {
    for (const card of missing) {
      const urls = lastCorpus(s.id, card.localId);
      if (urls) found[card.localId] = urls;
    }
  } else {
    const fresh = [];
    for (const [cardId, urls] of corpusPairs.get(s)) {
      if (lastExtra[s.id]?.[cardId]?.[0] === urls[0]) found[cardId] = urls;
      else fresh.push([cardId, urls]);
    }
    for (let i = 0; i < fresh.length; i += 8) {
      const batch = fresh.slice(i, i + 8);
      const has = await Promise.all(batch.map(([, urls]) => fillLoads(urls.slice(0, 1))));
      batch.forEach(([cardId, urls], j) => {
        if (has[j]) found[cardId] = urls;
        else if (has[j] === undefined) {
          const last = lastCorpus(s.id, cardId);
          if (last) found[cardId] = last;
          corpusUnchecked++;
        }
      });
    }
  }
  if (Object.keys(found).length) {
    extra[s.id] = { ...extra[s.id], ...found };
    withImages.add(code);
    fromCorpus += Object.keys(found).length;
    entry.missing = missing.filter((card) => !found[card.localId]);
  }
}

// Sets whose cards' JSON was gone from it this run (the last run's images used instead)
const fillGone = new Set();
// A set whose cards' JSON is gone keeps the last run's pairs
async function fillPairs(s, code, missing) {
  const matches = fillSets.filter((f) =>
    f.ptcgoCode ? f.ptcgoCode === (FILL_CODES[code] ?? code) : f.name === s.name
  );
  const cards = new Map();
  for (const f of matches) {
    const list = await get(`/cards/en/${f.id}.json`, FILL_DATA).catch((e) => {
      if (!GONE.has(e.status)) throw e;
      fillGone.add(f.id);
      return [];
    });
    for (const card of list) {
      if (!card.images?.large || !card.images?.small) continue;
      const key = numberKey(card.number);
      cards.set(key, [...(cards.get(key) ?? []), card]);
    }
  }
  return missing.flatMap((card) => {
    // A different name means a different card under that number: left out
    const match = cards
      .get(numberKey(card.localId))
      ?.find((c) => nameKey(c.name) === nameKey(card.name));
    if (match) return [[card.localId, [match.images.large, match.images.small]]];
    const urls = matches.some((f) => fillGone.has(f.id)) && lastFill(s.id, card.localId);
    return urls ? [[card.localId, urls]] : [];
  });
}

// Unlike TCGdex's, a fill-in's image failing with anything but a 404 or 410 doesn't stop
// the run (a 401 or 403 can be a throttle as easily as a cut-off): whether it loads is
// unknown (`undefined`), and the card keeps the last run's pair unchecked. A host that
// keeps refusing isn't something one run should act on, so the run warns. Scrydex answers
// for an image it doesn't have with a 200 and a picture of a card back, known by its size
// in bytes (large, small).
const CARD_BACKS = new Set(['275368', '45551']);
async function fillLoads(urls) {
  try {
    for (const url of urls) {
      const res = await fetch(url, {
        method: 'HEAD',
        // Uncompressed, or Scrydex leaves out the size
        headers: { 'Accept-Encoding': 'identity' },
        signal: AbortSignal.timeout(FILL_TIMEOUT),
      });
      if (GONE.has(res.status)) return false;
      if (res.status === 401 || res.status === 403) {
        const host = new URL(url).host;
        refused[host] = (refused[host] ?? 0) + 1;
      }
      if (!res.ok) return undefined;
      if (!res.headers.get('Content-Type')?.startsWith('image/')) return false;
      const scrydex = new URL(url).host === 'images.scrydex.com';
      if (scrydex && CARD_BACKS.has(res.headers.get('Content-Length'))) return false;
    }
    return true;
  } catch {
    return undefined;
  }
}
// Cards kept from the last run because their images couldn't be checked
let unchecked = 0;
async function fillLoading(setId, pairs) {
  const ok = {};
  for (let i = 0; i < pairs.length; i += 8) {
    const batch = pairs.slice(i, i + 8);
    const has = await Promise.all(batch.map(([, urls]) => fillLoads(urls)));
    batch.forEach(([id, urls], j) => {
      if (has[j]) ok[id] = urls;
      else if (has[j] === undefined) {
        // The last run's pair, even if the JSON now names another (it may have moved hosts)
        const last = lastFill(setId, id);
        if (last) {
          ok[id] = last;
          unchecked++;
        }
      }
    });
  }
  return ok;
}
let fromFill = 0;
for (const { s, code, missing } of stillMissing) {
  // Sets CardCorpus filled whole don't need pokemon-tcg-data's JSON
  if (!missing.length) continue;
  const pairs = fillSets
    ? await fillPairs(s, code, missing)
    : missing.flatMap((card) => {
        const urls = lastFill(s.id, card.localId);
        return urls ? [[card.localId, urls]] : [];
      });
  const found = await fillLoading(s.id, pairs);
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
await writeJson(out, sorted);
const extraOut = new URL('../src/app/api/extra-images.json', import.meta.url);
const extraSorted = sortedKeys(
  Object.fromEntries(Object.entries(extra).map(([id, cards]) => [id, sortedKeys(cards)]))
);
await writeJson(extraOut, extraSorted);
const skippedOut = new URL('../src/app/api/tcgdex-skipped.json', import.meta.url);
await writeJson(skippedOut, skipped.sort());

// Japanese expansions from the last PREVIEW_DAYS whose English equivalent (CardCorpus's
// `links`) isn't among the codes above with images. A set drops out on the first run after
// both TCGdex has the English set's images and CardCorpus links to it, so search never has
// neither; a preview still unlinked after LINK_DAYS is reported, since it may be showing
// beside its English set. Codes are kept in upper case, as search options are. This runs
// after the TCGdex files are written: if CardCorpus fails, the run keeps the last preview
// files and says so.
const PREVIEW_TYPES = new Set(['expansion', 'special_expansion']);
const PREVIEW_DAYS = 365;
const LINK_DAYS = 90;
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
const previewSetsOut = new URL('../src/app/api/preview-sets.json', import.meta.url);
const previewCardsOut = new URL('../src/app/api/preview-cards.json', import.meta.url);
// Already checked on an earlier run: CardCorpus asks not to crawl its image host
const checked = new Set(
  Object.values(JSON.parse(await readFile(previewCardsOut, 'utf8').catch(() => '{}')))
    .flat()
    .map((card) => card[3])
);

// Each card is its number as printed (unpadded, as tcgdex.ts's printed()), English name,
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
      return [[id, corpusPair(id)]];
    });
    const loaded = await loading(pairs);
    // Only cards with a picture that loads, a number the API takes and a name, the first of
    // each number: one bad record would otherwise break every search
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
    previewSets[code] = { name: `${s.englishName ?? s.name} (JP)`, date: s.released.date };
    previewCards[code] = cards;
  }
  return { previewSets, previewCards };
}

let previewed;
try {
  const { previewSets, previewCards } = await previews();
  await writeJson(previewSetsOut, sortedKeys(previewSets));
  await writeJson(previewCardsOut, sortedKeys(previewCards));
  previewed = `Previewing ${Object.keys(previewSets).join(', ') || 'no'} Japanese sets.`;
} catch (e) {
  previewed = `Couldn't update the Japanese previews (${e.message}): kept the last ones.`;
}

// For api/fallback.ts: every card TCGdex's search would show (one with an image from it or
// extra-images.json), with the picture of the same card on CardCorpus. A pair whose names
// differ is left out. Pictures aren't checked: CardCorpus asks not to crawl its image host,
// and search hides a thumbnail that doesn't load. If CardCorpus fails, the last file is
// kept.
const fallbackOut = new URL('../src/app/api/fallback-cards.json', import.meta.url);
async function fallback() {
  if (!corpus) throw new Error("CardCorpus didn't load");
  const cards = {};
  let unpaired = 0;
  let mismatched = 0;
  for (const s of details) {
    if (!(s.id in sets) || MISNUMBERED.has(s.id) || empty.has(sets[s.id].code)) continue;
    const list = s.cards.flatMap((card) => {
      if (!card.image && !extra[s.id]?.[card.localId]) return [];
      if (!CARD_NUMBER.test(card.localId)) return [];
      const { id, unpaired: noPair, mismatched: otherName } = corpusPicture(card);
      if (noPair) unpaired++;
      if (otherName) mismatched++;
      if (!id) return [];
      const printed = /^\d+$/.test(card.localId) ? String(Number(card.localId)) : card.localId;
      return [[printed, card.name, id]];
    });
    if (list.length) cards[s.id] = list;
  }
  // A run that finds far fewer cards than the last (CardCorpus's files cut short or
  // changing) keeps the last file
  const count = Object.values(cards).reduce((n, list) => n + list.length, 0);
  const last = Object.values(
    JSON.parse(await readFile(fallbackOut, 'utf8').catch(() => '{}'))
  ).flat().length;
  if (count < last * 0.9) {
    throw new Error(`only ${count} cards paired, down from ${last}`);
  }
  await writeJson(fallbackOut, sortedKeys(cards));
  return `Fallback has ${count} cards (${unpaired} not on CardCorpus, ${mismatched} named differently there).`;
}

let fellBack;
try {
  fellBack = await fallback();
} catch (e) {
  fellBack = `Couldn't update the fallback cards (${e.message}): kept the last ones.`;
}

// The first featured pool (newestPool.ts) shows an English set's cards from the fallback, so
// it skips a new set that isn't in it yet
const NEW_SET_DAYS = 90;
const inFallback = new Set(
  Object.keys(JSON.parse(await readFile(fallbackOut, 'utf8').catch(() => '{}'))).map(
    (id) => sets[id]?.code
  )
);
for (const code of new Set(
  Object.values(sets)
    .filter((s) => !s.empty && s.date >= daysAgo(NEW_SET_DAYS))
    .map((s) => s.code)
)) {
  if (inFallback.has(code)) continue;
  console.warn(
    `${code} has no fallback cards yet, so the first featured pool skips it. Run it again once CardCorpus has paired its cards.`
  );
}

const left = stillMissing.reduce((n, m) => n + m.missing.length, 0) - fromFill;
if (!fillSets) {
  console.warn(
    `pokemon-tcg-data's JSON is gone from GitHub: kept ${fromFill - unchecked} of the last run's images from it that still load. See docs/notes/tcgdex.md.`
  );
} else if (fillGone.size) {
  console.warn(
    `pokemon-tcg-data's cards are gone from GitHub for ${fillGone.size} sets (${[...fillGone].join(', ')}): kept the last run's images for them that still load. See docs/notes/tcgdex.md.`
  );
}
if (unchecked) {
  console.warn(
    `Couldn't check ${unchecked} of pokemon-tcg-data's images: kept the last run's for them. Run it again later; if they keep failing, see docs/notes/tcgdex.md.`
  );
}
if (corpusUnchecked) {
  console.warn(
    `Couldn't check ${corpusUnchecked} of CardCorpus's pictures: kept the last run's where there was one. Run it again later.`
  );
}
for (const [host, count] of Object.entries(refused)) {
  const scrydex = host !== new URL(PICTURES).host;
  console.warn(
    `${host} refused ${count} requests (401 or 403). If that keeps happening it's cut access${scrydex ? ': see docs/notes/tcgdex.md' : ''}.`
  );
}
console.log(
  `Wrote ${Object.keys(sorted).length} sets (${empty.size} codes empty), and images for ${fromTcgdex} cards from TCGdex's asset host, ${fromCorpus} from CardCorpus and ${fromFill} from pokemon-tcg-data (${left} cards still without one). ${previewed} ${fellBack}`
);
