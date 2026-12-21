// The hosts card images may come from, shared by the browser (cards.ts loads only these)
// and the image proxy (api/image, which fetches only these). Board links are untrusted,
// so a card's image naming any other address is never requested, from the visitor's
// browser or our server.
export const IMAGE_HOSTS = new Set([
  'assets.tcgdex.net',
  // CardCorpus's, for cards TCGdex has no image for (extra-images.json), Japanese sets
  // previewed until their English release (api/previews.ts) and the search's fallback
  'img.cardcorpus.com',
  // pokemon-tcg-data's, for cards CardCorpus lacks too (extra-images.json) and boards saved
  // while it filled more (api/retired-images.json)
  'images.scrydex.com',
  'images.pokemontcg.io',
]);

// Whether `url` is an https address on one of those hosts
export function isImageHost(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}
