# Magic: The Gathering

Part of TierBinder's notes, indexed in `CLAUDE.md`. Keep them matching the code in the same PR that changes it.

Magic's page, `/magic-the-gathering`, mirrors Pokémon's (see `games.md` for what they share). What differs is in `magic.ts` and `api/magic/`.

- **Cards come from [Scryfall](https://scryfall.com/docs/api)**: free, no key. Its rules, as far as we know them (its docs refuse automated readers, so check them in a browser before relying on one):
  - It asks for a `User-Agent` and an `Accept` header, and refuses an HTTP library's default `User-Agent`, on its image host too: the image proxy sends ours (`USER_AGENT`).
  - Searches and bulk lookups are limited to two a second and everything else to ten, for all visitors together, since the server asks. `scryfall.ts` spaces requests out (`turn`), per server instance, and leaves Scryfall alone after a 429; responses are cached for a day. Too much gets the caller blocked, so make one request per thing a person does. The image host has no limit.
  - A card's image mustn't have its artist or copyright line cropped off or covered, nor be recolored or watermarked. A split card shows only its top half, so **Magic's cards are never cut** (`halves` in `gameCards.ts`; Alex chose no split cards, December 2026): no Make Split Card, Split Card Border or Top Halves Only, a result dropped on a card is added where it lands, and a link's cards open whole (`withWholeCards`).
  - The data can't be put behind a paywall.
- Wizards' [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy) gives the wording of the Legal note (`ui/Credits.tsx`), and forbids its logos and the mana symbols. Ads are allowed; charging for access isn't.
- **Search** (`api/magic/cardSource.ts`): what's typed is matched to Scryfall's list of every card name (`planSearch`, as Pokémon's is), then Scryfall is asked for the names found, so typos and word order work and what was typed never reaches it as search syntax. A name typed right is searched for as a part of names, anything else as the exact names meant, as many as fit in the 1,000 characters Scryfall takes. "2X2 117" finds a card by its set and number.
- Every print is listed, newest first, or by number in one set, printed cards only (`game:paper`). Scryfall gives 175 a page (there are 875 Forests), so results come a page at a time: `next` is the page to ask for, and `loadMore` in `Editor.tsx` asks as the end of the list comes into view. If that fails, a Load More Cards button takes its place (`stuck`).
- A double-faced card is its front, by name and image.
- **Bulk import** reads deck lists as Arena, Moxfield and Archidekt export them (`parseMagicLine`) and looks up 75 cards at a time. A name alone, or a set and number that are another card's, gives Scryfall's usual print.
- There's no fallback while Scryfall is down, unlike Pokémon's: searches say they failed.
- `npm run magic:sets` writes `sets.json` (the set filter: no digital sets, tokens or art cards) and `newest-set.json` (the first pool: the newest released main set's mythics). The weekly refresh runs it (`tcgdex.md`); if it fails, or finds far fewer sets than before, it writes nothing and last week's stay.
- **Top Commanders** (`MAGIC_POOLS`) is the top 20 of EDHREC's most played commanders of the past two years (edhrec.com/commanders, December 2026), listed by hand. Nothing updates it; the credits give its date, so change that with it.
- **Game Changers** (`MAGIC_POOLS`) is the 40 most played, by EDHREC's rank, of the 59 cards on Wizards' Game Changers list for Commander (Scryfall's `is:gamechanger game:paper`, ordered by `edhrec`, December 2026). 40 because the card tray holds 48. It's listed by hand too: Alex decided it needn't refresh itself, so update it, and its date in the credits, when Wizards changes the list. Copy the prints that search gives: a lookup by name can give a digital-only one.
