// Matching typed card names to printed ones: phones type ’ for ', and few people type Poké
// Ball's accent, Mr. Mime's period or Ho-Oh's hyphen.

const DROPPED = /['’‘`´".“”[\]()&,\u0300-\u036f]/;
const SPACED = /[\s\-–—_:/]/;

// The folded text, and where in the original each of its characters came from
function foldMapped(text: string) {
  let folded = '';
  const from: number[] = [];
  let at = 0;
  for (const char of text) {
    // Only Latin accents come off: splitting Japanese would take the marks off its kana
    const plain = /[\u00c0-\u024f]/.test(char) ? char.normalize('NFD') : char;
    for (const c of plain.toLowerCase()) {
      if (DROPPED.test(c)) continue;
      const next = SPACED.test(c) ? ' ' : c;
      if (next === ' ' && (!folded || folded.endsWith(' '))) continue;
      folded += next;
      for (let i = 0; i < next.length; i++) from.push(at);
    }
    at += char.length;
  }
  return { folded, from };
}

export const foldName = (text: string) => foldMapped(text).folded.trimEnd();
const straight = (text: string) => text.toLowerCase().replaceAll('’', "'");
export const compactName = (text: string) => foldName(text).replaceAll(' ', '');

export type SearchPlan = {
  matches: (name: string) => boolean;
  // Some name holds the query as typed, rather than run together, reordered or corrected
  asTyped: boolean;
  // How the names spell what TCGdex is asked for. It may find more than `matches` takes.
  spellings: string[];
};

export const isJapanese = (text: string) => /[\u3040-\u30ff\u3400-\u9fff]/.test(text);

// Letters that may be wrong in a word, by its length. None in Japanese, where names are
// short and one kana often makes another Pokémon (カイリュー, カイリキー).
const typosIn = (word: string) =>
  word.length < 4 || isJapanese(word) ? 0 : word.length < 8 ? 1 : 2;

// The slices of the names that fold to `part` (its spaces and theirs left out when
// `joined`), without those holding a shorter one
function spellingsOf(part: string, names: string[], joined = false) {
  const found = new Set<string>();
  for (const name of names) {
    let { folded, from } = foldMapped(name);
    if (joined) {
      from = from.filter((_, i) => folded[i] !== ' ');
      folded = folded.replaceAll(' ', '');
    }
    for (let i = folded.indexOf(part); i >= 0; i = folded.indexOf(part, i + 1)) {
      const last = from[i + part.length - 1];
      const end = last + String.fromCodePoint(name.codePointAt(last)!).length;
      found.add(name.slice(from[i], end).toLowerCase());
    }
  }
  const all = [...found];
  return all.filter((s) => !all.some((other) => other !== s && s.includes(other)));
}

// Letters added, dropped, changed or swapped with the next, up to `max`
function distance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1];
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
        swapped ? before[j - 2] + 1 : Infinity
      );
    }
    before = row;
    row = next;
  }
  return row[b.length];
}

function closestWords(word: string, vocabulary: Set<string>) {
  let best = typosIn(word);
  let closest: string[] = [];
  if (!best) return closest;
  for (const known of vocabulary) {
    if (!typosIn(known)) continue;
    const d = distance(word, known, best);
    if (d < best) closest = [];
    if (d <= best) {
      best = d;
      closest.push(known);
    }
  }
  return closest;
}

// Each word typed starts a different word of the name, so "mew mewtwo" isn't Mewtwo alone.
// The longest go first, leaving Mewtwo to "mewtwo" rather than to "mew".
const hasWords = (name: string, words: string[]) => {
  const left = name.split(' ');
  return words
    .toSorted((a, b) => b.length - a.length)
    .every((word) => {
      const at = left.findIndex((w) => w.startsWith(word));
      if (at >= 0) left.splice(at, 1);
      return at >= 0;
    });
};

// The names holding the query as typed, else run together, else its words in any order
function planFor(query: string, names: string[], folded: string[]): SearchPlan | null {
  const pick = (test: (folded: string) => boolean) => {
    const found = names.filter((_, i) => test(folded[i]));
    return found.length ? { found, matches: (name: string) => test(foldName(name)) } : null;
  };

  const phrase = pick((name) => name.includes(query));
  if (phrase) {
    return { matches: phrase.matches, asTyped: true, spellings: spellingsOf(query, phrase.found) };
  }

  const compact = query.replaceAll(' ', '');
  const joined = compact.length > 3 && pick((name) => name.replaceAll(' ', '').includes(compact));
  if (joined) {
    const spellings = spellingsOf(compact, joined.found, true);
    return { matches: joined.matches, asTyped: false, spellings };
  }

  const words = query.split(' ');
  const anyOrder = words.length > 1 && pick((name) => hasWords(name, words));
  if (!anyOrder) return null;
  // The longest finds the fewest cards to go through
  const longest = words.toSorted((a, b) => b.length - a.length)[0];
  const spellings = spellingsOf(longest, anyOrder.found);
  return { matches: anyOrder.matches, asTyped: false, spellings };
}

// Guesses are tried only once nothing matches, so an exact search never has them mixed in
const MAX_GUESSES = 24;

// `folded`: the names through foldName, for a caller that keeps them
export function planSearch(
  query: string,
  names: string[],
  folded = names.map(foldName)
): SearchPlan | null {
  const typed = foldName(query);
  if (!typed) return null;

  // Without its apostrophe, "n's" is also in Transceiver
  const literal = straight(query).trim();
  if (literal.includes("'")) {
    const matches = (name: string) => straight(name).includes(literal);
    const spellings = [literal, literal.replaceAll("'", '’')];
    if (names.some(matches)) return { matches, asTyped: true, spellings };
  }

  const plan = planFor(typed, names, folded);
  if (plan) return plan;

  const vocabulary = new Set(folded.flatMap((name) => name.split(' ')));
  const words = typed.split(' ').map((word) => ({
    word,
    known: [...vocabulary].some((w) => w.startsWith(word)),
    closest: closestWords(word, vocabulary),
  }));
  const plansFrom = (choices: string[][]) =>
    choices
      .reduce(
        (guesses, options) =>
          guesses
            .flatMap((start) => options.map((option) => `${start} ${option}`.trimStart()))
            .slice(0, MAX_GUESSES),
        ['']
      )
      .flatMap((guess) => planFor(guess, names, folded) ?? []);
  let plans = plansFrom(words.map(({ word, known, closest }) => (known ? [word] : closest)));
  // A typo can start some other name's word ("scop" for Scoop Up, but also Scope Lens)
  if (!plans.length) plans = plansFrom(words.map(({ word, closest }) => [word, ...closest]));
  if (!plans.length) return null;
  return {
    matches: (name) => plans.some((p) => p.matches(name)),
    asTyped: false,
    spellings: [...new Set(plans.flatMap((p) => p.spellings))],
  };
}
