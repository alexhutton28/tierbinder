// Board links are untrusted, so a card's image naming any other address is never requested,
// from the visitor's browser (cards.ts) or our server (api/image)
export const IMAGE_HOSTS = new Set([
  'assets.tcgdex.net',
  // CardCorpus: cards TCGdex has no image for (extra-images.json), previewed Japanese sets
  // and the search's fallback
  'img.cardcorpus.com',
  // pokemon-tcg-data: cards CardCorpus lacks too (extra-images.json), and boards saved
  // while it filled more (api/retired-images.json)
  'images.scrydex.com',
  'images.pokemontcg.io',
  // Scryfall: every Magic card
  'cards.scryfall.io',
]);

// These hosts answer for an image they don't have with a picture of a card back, which a
// browser loads as if it were the card. The proxy serves CardCorpus's picture for the ones
// it knows, and refuses a 404's.
const PROXY_ONLY = new Set(['images.scrydex.com', 'images.pokemontcg.io']);

export const isProxyOnly = (url: string) => PROXY_ONLY.has(new URL(url).hostname);

export function isImageHost(url: string) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && IMAGE_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

// An image someone uploaded (uploads.ts), kept in the board itself as a data URL; share links
// leave such cards out. Only the formats uploads.ts writes, never SVG, which can carry links
// and script. Never loaded by the server.
const UPLOADED = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export const isUploaded = (url: string) => UPLOADED.test(url);
