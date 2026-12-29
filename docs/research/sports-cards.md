# Sports cards: feasibility

Could TierBinder add basketball, football and baseball cards, real or from video games, and where would their data and images come from? Researched December 29, 2026, from each provider's own pages and terms. Nothing was signed up for, so anything that needs an API key to check is marked as unchecked. This is a write-up only: no code changes.

## Recommendation

Both kinds are reachable, in different ways. Real sports cards have no free, keyless, openly licensed source like Pokémon's (TCGdex) and Magic's (Scryfall); the closest is CardSight AI's free plan, which needs a key and stops at 750 searches a month, with paid plans above it. Of the video game cards (Madden Ultimate Team, EA SPORTS FC Ultimate Team, MLB The Show's Diamond Dynasty, NBA 2K's MyTEAM), only MLB The Show has a public API, and it's free, needs no key and gives a finished picture of every card. Madden, FC and 2K have none open to us.

1. **Now, for free:** uploaded images (open PR #168) already let anyone put their own sports cards on any board. Nothing more is needed to try the idea.
2. **Easiest next game: MLB The Show.** Its official API (from the game's own site) lists every Diamond Dynasty card, about 3,650 in MLB The Show 26, with card pictures, much like Scryfall does for Magic. It's baseball only, and its terms are the open question (see "Video game cards" below), so ask the studio before launching it.
3. **Real football cards, free to start:** CardSight AI's free plan is the one free source with pictures (see "Football: free options" below). Its pricing page says card pictures and autocomplete don't count against the plan, so the 750 calls a month go on searches alone: enough for a small football page with cached, deliberate searches, not for a busy one. It covers all three sports back to 1933, and paid plans ($14.95 to $74.95 a month) take over if it grows. Before building, get a free key (an account in Alex's name) to check how many football cards have pictures, and ask CardSight in writing whether a free public site may show them.
4. **Video game football and basketball** have no route: Madden and NBA 2K cards have no API, and FC's is closed to new sites.

That fits `CLAUDE.md`'s rule to stay on free plans until the tool is solid: MLB The Show and a small CardSight football page could both start at no cost, paid plans can wait until either outgrows its free limits (along with the move to Vercel Pro), and uploads cover the rest until then.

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
- **Not counted:** its pricing page says card picture endpoints and autocomplete don't count toward a plan's calls. Searches, catalog lookups, sets and prices presumably do. The Free plan has no overage: at 750 calls it stops until the next month.
- **Unchecked, needs a free key:** how many cards (and parallels) actually have pictures, what autocomplete returns (card suggestions or only words), and how long a picture may sit in Vercel's cache.

**What the calls would cost:** pictures don't count, so a board costs only its searches: one 30-card board is roughly 5 searches, so Free covers about 150 boards a month for all visitors together, Pro about 1,000 and Premium about 6,000. Opening a shared board costs nothing. Caching each search's results for a day (as Magic's are) stretches that further, since many people search for the same stars.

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

## Football: free options

Alex's follow-up (December 29): there must be some free source, even if it doesn't cover everything, so start with football. Looked again for free tiers, open datasets, checklist sites with exports and free marketplace or grading APIs.

**Answer:** one free source is usable with pictures, CardSight AI's free plan. Everything else free either has no pictures, isn't allowed on a public site, or would mean scraping.

| Source                                  | Football coverage                                                                                     | Pictures                                                                     | Cost and limits                                                                   | Public web app                                                              | Usable                                   |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------- |
| CardSight AI, Free plan                 | Every era, 1933 on, all makers                                                                        | Yes, per card; not counted against the plan                                  | Free, no card; 750 counted calls a month (searches), 4 a second, stops at the cap | Allowed for end users; needs our own terms of use; pictures at our own risk | **Yes, small scale**                     |
| My Card Checklist (mycardchecklist.com) | 320 sets, 2019 to 2026, about 430,000 cards (Panini and Topps)                                        | Shows maker pictures, no rights to reuse stated                              | CSV or Excel export, free with an account                                         | Terms unread; data is the makers' own checklists                            | Names only, maybe                        |
| Makers' own checklists (Panini, Topps)  | Each new release                                                                                      | No                                                                           | Free downloads                                                                    | Facts like names and numbers, not pictures                                  | Names only                               |
| PSA Public API                          | Any graded card                                                                                       | Not documented                                                               | Free, 100 calls a day, needs a PSA account                                        | Its End User Agreement wasn't readable here                                 | No: looks up one slab by its cert number |
| eBay Browse API                         | Whatever is listed                                                                                    | Listing photos                                                               | Free, needs an eBay developer account                                             | Only to help people buy on eBay, at most 6 hours old                        | No                                       |
| The Met's Burdick Collection            | Football cards 1894 to 1959                                                                           | Only public domain ones, and the football cards checked had none to download | Free, no key                                                                      | CC0 for public domain items                                                 | No: too few, too old                     |
| TCDB (tcdb.com)                         | Huge, every era                                                                                       | Member scans                                                                 | No API or export                                                                  | n/a                                                                         | No (scraping)                            |
| GitHub and Kaggle                       | Nothing licensed for football found; one personal gist of about 100 hand-picked cards with no license | Some                                                                         | Free                                                                              | No license                                                                  | No                                       |
| Madden Ultimate Team                    | Game cards                                                                                            | On fan sites only                                                            | No API                                                                            | n/a                                                                         | No                                       |

### How a free football page could work

1. **Search through CardSight's free plan**, with the free autocomplete for suggestions while typing and a counted search only when someone picks or presses Enter. Each search's results are cached for a day (as Magic's are), so popular players cost one call a day, not one per visitor.
2. **Pictures through our own route** with the key added (`PROXY_ONLY`-style), which costs no calls. Shared boards load free.
3. **When the month's 750 searches run out**, search says so and suggests uploads (#168) until the 1st. A daily cap of about 25 searches spreads them over the month.
4. **Optionally, names without pictures** from the makers' checklists or My Card Checklist's export (if its terms allow), to match typed names locally as Pokémon and Magic do, so fewer searches reach CardSight. Pictures would still come from CardSight or uploads.

What this still needs from Alex: a free CardSight account (his name, no card), short terms of use for TierBinder (CardSight requires them), and a yes on the picture-rights risk in "Card pictures and rights".

## Video game cards

Alex's idea (December 29): cards from sports video games might be easier to get than real ones. They're a different thing to rank: virtual player cards with ratings, made fresh each year by the game's publisher, rather than printed cards. Checked the same way as the real-card sources.

| Game                              | Sport      | Official API                                   | Pictures                                               | Cost | Terms                                             | Fit               |
| --------------------------------- | ---------- | ---------------------------------------------- | ------------------------------------------------------ | ---- | ------------------------------------------------- | ----------------- |
| MLB The Show 26 (Diamond Dynasty) | Baseball   | Yes: public JSON on the game's site, no key    | A finished card picture per card, small and large WebP | Free | No API terms; PlayStation's site terms are strict | **Best of these** |
| EA SPORTS FC 26 (Ultimate Team)   | Soccer     | Only the FC Community API, closed to new sites | n/a                                                    | n/a  | n/a                                               | No                |
| Madden NFL 27 (Ultimate Team)     | Football   | None                                           | Only on fan sites (MUT.GG), with no public API         | n/a  | n/a                                               | No (scraping)     |
| NBA 2K26 (MyTEAM)                 | Basketball | None found                                     | Only on fan sites, with no public API                  | n/a  | n/a                                               | No (scraping)     |

### MLB The Show

- **The API:** each year's game has its own site (`mlb26.theshow.com`) with documented public APIs under `/apis/docs`: Items, Item, Listings, Player Search, Meta Data, Roster Updates and more. `GET /apis/items.json?type=mlb_card&page=N` returns 25 cards a page; MLB The Show 26 had 146 pages (about 3,650 cards) when checked. No key or sign-in, except for a player's own inventory.
- **Pictures:** each card has `baked_img` and `baked_img_lg`, the whole finished card as WebP on `cards.theshow.com`, so a card looks as it does in the game.
- **Data:** name, team, position, overall rating (`ovr`), rarity, series (for example Live), year, and every rating. Enough for search, a set filter (by series) and pools (for example the top Diamonds).
- **Fit:** almost exactly Magic's pattern: a `games.ts` entry, a card source like `api/magic/`, `cards.theshow.com` in `IMAGE_HOSTS`, and a small local list for search like Magic's `sets.json`, refreshed by the weekly card data run. No key means nothing to hide and no proxy needed beyond the existing one for export. It's portrait like our cards (to check across series), and there are few enough cards that search could match names locally as Pokémon and Magic do.
- **Yearly reset:** each March brings a new game on a new address (`mlb27.theshow.com`) with new cards. Past years' sites have stayed up (MLB The Show 25's API docs still load), but saved boards would name last year's pictures, so a board could break if an old year's host goes. The page could offer the current year only, or one game page per year.
- **Terms, the open question:** the API pages state no terms of their own. Their footer links PlayStation's website terms, which give content for personal, non-commercial viewing and forbid publicly showing it, building your own database from it and automated data mining. Read strictly, that covers the API too; but the API is published openly, with docs, for anyone to call. The cards also carry MLB and players' union licenses through Sony, which the footer notes are "used with permission". So, as with CardSight: ask San Diego Studio (or Sony's licensing contact) in writing before launch, and keep a "not affiliated" line in the credits.
- **Limits:** none stated. Treat it as Scryfall: spaced requests, cached a day, one per thing a person does. Not checked directly: this environment's network refused the API's host, so the fields above come from the docs and one response read through a fetch tool.

### EA SPORTS FC

- EA's FC Community API (July 2026) lets players connect their own EA account to approved sites, which can read that account's Ultimate Team players, formations and tactics. Only FUT.GG, FUTBIN and FUTWIZ are approved, and EA says it's "not accepting requests at this time". It's account data, not a catalog of every card, and has no pictures.
- The card databases (FUTBIN, FUT.GG, FUTWIZ) have no public API; using them would be scraping, which `CLAUDE.md` rules out.
- EA's content policy is friendlier than PlayStation's: fan sites may show EA game content, passive ads are fine, and a "not endorsed by or affiliated with EA or its licensors" line is required. But it gives no permission for licensed content (players, clubs, leagues), which is used "at your own risk", and that's most of what a card is.

### Madden NFL

No official API for Ultimate Team items; EA's site publishes player ratings, not cards. The card databases (MUT.GG and others) offer no public API or export. Out, for the same scraping reason. EA's content policy would apply as for FC.

### NBA 2K

Not asked about, but it's the basketball equivalent: no official API for MyTEAM cards was found, only fan databases. Out.

### Compared with real cards

- **Cost:** MLB The Show is free, like Scryfall; real cards cost $15 to $75 a month or more.
- **Sports:** MLB The Show covers baseball only; the paid real-card APIs cover all three.
- **Pictures:** The Show's are finished, consistent card art for every card. Real-card pictures depend on the provider's scans, and coverage of parallels is unknown.
- **Rights:** neither is clear. Real cards have no fan policy at all and the APIs pass the risk on; The Show has an open API but strict site terms. Both call for asking in writing first.
- **Audience:** a different crowd. Real cards suit collectors (rookie cards, "9 cards that made me"); game cards suit players ranking the best cards to use this season, which is closer to TierBinder's Pokémon and Magic tier lists.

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
- **Pictures:** the key can't reach the browser, so a picture would load through our server: either the existing `api/image` taught to add the key for CardSight's host only (like `PROXY_ONLY` hosts, which never load straight from the browser), or a new `api/sports/image?id=`. A card would save the picture's CardSight address, as Magic cards save Scryfall's, so share links stay valid. Pictures don't count against CardSight's plans, so caching them is only for speed.
- **Parallels:** a single player-year can have dozens of parallels (Silver Prizm, refractors numbered /99 and so on). Search would show base cards first and let people pick a parallel, ideally only where it has its own picture.
- **Sideways cards:** many sports cards are printed landscape, but every card on a board is portrait (100 by 140, `canvas/size.ts`). A landscape picture would need turning, or showing whole inside the card's space, which #168's "Keep original shape" (`fit: 'whole'`) already does for uploads.
- **Split cards:** nothing found forbids cutting sports cards to their top halves, unlike Scryfall's rule for Magic, but CardSight's terms bar removing copyright notices, so `halves: false` is the cautious start.
- **Pools and sets:** featured pools (for example rookie cards of a season) would be listed by hand, as Magic's Top Commanders is. A set filter is possible but has tens of thousands of sets across years, so it would need a year picker first.
- **Abuse protection:** the API routes' existing guard (`vercel.json`) and firewall rule (`launch.md`) cover new routes, which matters more when searches are capped or cost money. A daily cap in our own code would stop one visitor using up the month's searches, or a runaway bill on a paid plan.

Rough size: comparable to adding Magic, plus the picture proxy with a key and the parallels picker. Most of the editor needs no change.

## Main risks

1. **Cost against the free-plan rule.** Real use needs a paid plan ($14.95 to $74.95 a month on CardSight, $99 and up elsewhere), and Vercel Pro is needed before anything commercial anyway.
2. **Picture rights.** No fan policy covers sports cards, and the APIs leave the risk with us.
3. **Free-plan ceiling.** At about 5 searches a board, CardSight's free plan covers roughly 150 boards a month for everyone together, then search stops until the next month.
4. **Picture coverage.** Unknown until tested with a key: parallels and older cards may lack pictures.
5. **One provider.** CardSight is young; if it stopped, boards would lose their pictures with no fallback like TCGdex's to CardCorpus.

## Next steps, if wanted

1. For MLB The Show: ask San Diego Studio whether a free public tier list site may use the items API and card pictures, and check its card shapes across series. If yes, it can be built like Magic, at no cost.
2. For football: sign up for CardSight's free plan (Alex's call, since it's an account in his name) and check picture coverage for a range of football cards, old and new, base and parallels, and what autocomplete returns. Ask CardSight in writing whether a free public tier list site may show its pictures, and how long they may be cached. If both check out, build a football page on the free plan as in "How a free football page could work".
3. Decide on three pages or one for real cards, and the badges and card backs.
4. Build search for one sport first behind a flag, using uploads (#168) for the rest until it proves itself.
