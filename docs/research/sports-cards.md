# Sports cards: feasibility

Could TierBinder add basketball, football and baseball cards, and where would their data and images come from? Researched December 29, 2026, from each provider's own pages and terms. Nothing was signed up for, so anything that needs an API key to check is marked as unchecked. This is a write-up only: no code changes.

## Recommendation

Sports cards are feasible, but not on free plans. Unlike Pokémon (TCGdex) and Magic (Scryfall), there is no free, keyless, openly licensed source of sports card data and images. Every source that can show card pictures on a public site is a paid API.

1. **Now, for free:** uploaded images (open PR #168) already let anyone put their own sports cards on any board. Nothing more is needed to try the idea.
2. **When paying is fine:** CardSight AI is the best fit for search. It covers all three sports back to 1933, has a picture endpoint per card, and its plans run $14.95 to $74.95 a month for real traffic, with a free tier to test on.
3. **Before building on it:** get a free CardSight key to check the two things its public docs don't say (how many cards have pictures, and whether each picture counts as a call), and ask CardSight in writing whether a free public site may show its card pictures.

That fits `CLAUDE.md`'s rule to stay on free plans until the tool is solid: the search can wait for the move to paid plans (Vercel Pro and the rest), and uploads cover sports cards until then.

## What a source has to give us

To match the other two games, a source needs:

- **Search** by player, year, set and card number, for the three sports.
- **A picture per card**, loadable by our image proxy (`api/image`), so canvas export works.
- **Terms that allow showing pictures** in a free public web app, to anyone, with no sign-in.
- **Stable ids**, so a saved board or share link keeps its cards.
- **A price and limits** that a hobby project can live with, since one board can mean dozens of searches and pictures.
- **No scraping**: `CLAUDE.md` rules that out, so unofficial wrappers of sites that have no API are out too.

## The options

| Source                                       | Sports                              | Pictures                                   | Cost                                            | Public display                                     | Fit            |
| -------------------------------------------- | ----------------------------------- | ------------------------------------------ | ----------------------------------------------- | -------------------------------------------------- | -------------- |
| CardSight AI                                 | All three, 1933 on, about 17M cards | One endpoint per card, behind the key      | Free 750 calls a month; $14.95, $74.95, $199.95 | Allowed for end users; pictures at our own risk    | **Best**       |
| Hobby Card Index                             | All three, about 16M cards          | `imageUrl` on results (may be null or 404) | Commercial plans from $99 a month               | Only on Commercial plans                           | Runner-up      |
| SportsCardsPro (PriceCharting)               | All three                           | None in the API                            | Paid subscription                               | Internal use only without a commercial license     | No             |
| Zyla Labs "Sports Card and Trading Card API" | Shown with basketball               | Image URL per card                         | $49.99 a month for 2,000 calls                  | Unclear; the data's source isn't named             | No             |
| eBay Browse API                              | Everything listed                   | Listing photos                             | Free                                            | Only to promote eBay listings, at most 6 hours old | No             |
| TCDB, Beckett, sportscarddatabase.com        | All three                           | On their sites                             | n/a                                             | No official API; only third-party scrapers         | No (scraping)  |
| Ximilar                                      | All three                           | Identifies a photo; not a catalog          | Free 1,000 credits a month; 10 a card           | n/a                                                | Not for search |
| JunkWaxData/cardlists (GitHub)               | Baseball only                       | None                                       | Free, MIT                                       | n/a                                                | Too small      |

### CardSight AI (recommended)

[cardsight.ai](https://cardsight.ai), API reference at cardsight.ai/documentation/api-reference, SDKs on GitHub (CardSightAI).

- **Coverage:** baseball, football, basketball, hockey, soccer and more, plus Pokémon and Magic. About 17 million cards in 14,000+ sets from 50+ makers, sports from 1933. Cards carry year, maker, release, set, number, parallels (with print runs) and variations.
- **Search:** fuzzy search across cards, sets, releases and parallels, plus listing a set's cards, so both our search and a set filter could be built on it.
- **Pictures:** `images.getCard(cardId)` returns the picture itself (JPEG or PNG), with an option for a placeholder instead of a 404. There's no public picture address: every picture needs our key, so it would load through a route of ours, never straight from the browser.
- **Plans** (requests a month, per second): Free 750 at 4; Pro $14.95 for 5,000 at 6; Premium $74.95 for 30,000 at 8; Ultra $199.95 for 100,000 at 10. No credit card for Free.
- **Terms** (cardsight.ai/terms and its TDM Policy):
  - We may build it into our app and show its data and pictures to our users. The TDM Policy says so and allows resizing and converting pictures.
  - Caching is allowed only to make the app faster, must be refreshed regularly, mustn't hold the whole database and must be deleted when we stop. So no weekly copy of every set like `tcgdex-sets.json`; a set list for the filter is probably fine as a cache, which is worth confirming.
  - We'd need terms of use of our own that restrict use at least as much as theirs (section 3(d)). TierBinder has none today.
  - Card pictures are "Third-Party Materials" (section 9): CardSight doesn't stand behind their copyright and can remove them. Its legal cover excludes them.
  - No training AI on its data or pictures. Not removing copyright or trademark notices.
- **Unchecked, needs a free key:** how many cards (and parallels) actually have pictures, whether a picture fetch counts as a call, and how long a picture may sit in Vercel's cache.

**What the calls would cost:** if every search and every picture is a call, one 30-card board is roughly 5 searches and 30 pictures, about 35 calls. That's about 20 boards a month for all visitors on Free, 140 on Pro and 850 on Premium. Our proxy's cache helps for cards many people use, but the terms want caches refreshed, and opening a shared board loads its pictures again for each new visitor. If pictures don't count as calls, the numbers get much better. This is the main thing the free key should answer.

### Hobby Card Index (runner-up)

hobbycardindex.com's developer API: search with filters for sport, set, year and more, up to 100 results a call, each with an `imageUrl` (null when it has no picture yet, and links can later 404, so it says to keep a placeholder ready).

- Showing its data in an app or site for other people needs a **Commercial** plan: Lite $99, Growth Lite $249, Growth $499 a month. The $49.99 Enterprise plan is for your own business's internal use only.
- Limits are generous for us (Lite: 10 lookups a second).
- Unchecked: its terms' data license (section 8), and which host its `imageUrl`s are on.

It's simpler to wire up than CardSight (plain picture addresses could go in `IMAGE_HOSTS`), but costs more than twice CardSight's middle plan before anything else.

### The rest

- **SportsCardsPro** (PriceCharting's sports side): prices only, no pictures in the API, 1 call a second, and showing its data to others needs a commercial license and written permission.
- **Zyla Labs:** a resold API that doesn't name where its data comes from. $49.99 a month for 2,000 calls is worse than CardSight on every count.
- **eBay Browse API:** free and full of card photos, but its license only lets us show listings to help people buy on eBay, kept no more than 6 hours old. A tier list isn't that.
- **TCDB, Beckett, sportscarddatabase.com:** none has an official API. What turns up in searches are third-party scrapers of their sites, which `CLAUDE.md` rules out.
- **Ximilar:** recognizes a photo of a card (10 credits a card, 1,000 free a month). Useful later for "scan a card to add it", not for search.
- **JunkWaxData/cardlists:** free MIT-licensed JSON checklists, but baseball only, no pictures and untouched since January 2025.
- **TheSportsDB:** player and team artwork, not cards. Only relevant if TierBinder ever ranked players rather than cards.

## Card pictures and rights

This is the biggest risk, and no API makes it go away. (Not legal advice.)

- A sports card's picture holds the maker's copyright (Topps, Panini, Upper Deck, Bowman, Donruss), the player's name and likeness (licensed through the players' unions) and team and league marks. Magic has Wizards' Fan Content Policy and Scryfall's image rules; sports cards have no fan policy at all.
- Makers do enforce: Upper Deck sued a print-on-demand site over Michael Jordan card pictures that its users uploaded (Upper Deck v. Pixels, S.D. Cal., opinion March 2026, still going). That was about selling prints, which TierBinder doesn't do, but it shows the pictures are watched.
- CardSight and Hobby Card Index both pass the risk on: their terms treat card pictures as third-party material we use at our own risk.
- Price guides and collection apps show these pictures all the time, and a free tool for ranking cards is close to that use. Still, it's worth a lawyer's look before ads or payments go live, along with the terms of use CardSight requires.
- Uploads (PR #168) are the low-risk path: people's own photos stay on their device and are left out of share links.
- Names: pages should say "Baseball Cards", never MLB, NFL or NBA, and use no league or team logos.

## How it would fit TierBinder

Adding a game is well trodden (`docs/notes/games.md`). For sports cards:

- **Pages:** three games in `GAMES` (`games.ts`), each with its own folder, address and `storageKey`, as `games.md` requires so boards never mix: for example `/baseball-cards`, `/football-cards` and `/basketball-cards`. They'd share one card source, one search route and one picture route, with the sport fixed per page. One `/sports-cards` page with a sport filter is the other option; three pages match how people search and how the game badge works. Badges need about four letters each (for example BASE, FTBL, BSKT), and Alex would draw three card backs (`design/card-backs/<id>.svg`).
- **Card source:** a new entry in `gameCards.ts` (`search`, `sets`, `pools`, `halves`, bulk import), much like Magic's, with an `api/sports/` folder beside `api/magic/` holding the client, request spacing (4 a second on Free) and caching. Magic's `scryfall.ts` is the pattern.
- **Search is different:** Pokémon and Magic match what's typed against a full local list of card names (`planSearch`). CardSight's terms rule out keeping a full copy, so search would ask the API each time, with typos left to its fuzzy search, and each search costs a call. Results are paged, which `loadMore` in `Editor.tsx` already handles for Magic.
- **Pictures:** the key can't reach the browser, so a picture would load through our server: either the existing `api/image` taught to add the key for CardSight's host only (like `PROXY_ONLY` hosts, which never load straight from the browser), or a new `api/sports/image?id=`. A card would save the picture's CardSight address, as Magic cards save Scryfall's, so share links stay valid. The proxy's cache headers decide how often a picture is paid for again.
- **Parallels:** a single player-year can have dozens of parallels (Silver Prizm, refractors numbered /99 and so on). Search would show base cards first and let people pick a parallel, ideally only where it has its own picture.
- **Sideways cards:** many sports cards are printed landscape, but every card on a board is portrait (100 by 140, `canvas/size.ts`). A landscape picture would need turning, or showing whole inside the card's space, which #168's "Keep original shape" (`fit: 'whole'`) already does for uploads.
- **Split cards:** nothing found forbids cutting sports cards to their top halves, unlike Scryfall's rule for Magic, but CardSight's terms bar removing copyright notices, so `halves: false` is the cautious start.
- **Pools and sets:** featured pools (for example rookie cards of a season) would be listed by hand, as Magic's Top Commanders is. A set filter is possible but has tens of thousands of sets across years, so it would need a year picker first.
- **Abuse protection:** the API routes' existing guard (`vercel.json`) and firewall rule (`launch.md`) cover new routes, which matters more when every call costs money. A daily cap in our own code would stop a runaway bill.

Rough size: comparable to adding Magic, plus the picture proxy with a key and the parallels picker. Most of the editor needs no change.

## Main risks

1. **Cost against the free-plan rule.** Real use needs a paid plan ($14.95 to $74.95 a month on CardSight, $99 and up elsewhere), and Vercel Pro is needed before anything commercial anyway.
2. **Picture rights.** No fan policy covers sports cards, and the APIs leave the risk with us.
3. **Calls per board.** If each picture is a call, the free tier lasts about 20 boards a month for everyone together.
4. **Picture coverage.** Unknown until tested with a key: parallels and older cards may lack pictures.
5. **One provider.** CardSight is young; if it stopped, boards would lose their pictures with no fallback like TCGdex's to CardCorpus.

## Next steps, if wanted

1. Sign up for CardSight's free tier (Alex's call, since it's an account in his name) and check picture coverage for a few players per sport, old and new, base and parallels, and whether picture fetches count as calls.
2. Ask CardSight in writing whether a free public tier list site may show its pictures, and how long they may be cached.
3. Decide on three pages or one, and the badges and card backs.
4. Build search for one sport first behind a flag, using uploads (#168) for the rest until it proves itself.
