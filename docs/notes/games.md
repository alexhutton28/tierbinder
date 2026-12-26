# Game pages

Part of TierBinder's notes, indexed in `CLAUDE.md`. Keep them matching the code in the same PR that changes it.

- Each game has its own page, with its own search, sets, pools and saved boards, and a board holds one game's cards. There's one so far: `/pokemon-tcg`.
- `games.ts` lists them (`GAMES`): name, address, title, description and `storageKey`, where the page's boards are saved. The page passes its game to `Loader`, which passes it to `Editor`; `error.tsx` works it out from the address (`gameAt`), so a new game's page must be in `GAMES`: on one that isn't, Start a New Board only reloads, and a board that breaks the editor would keep breaking it.
- Pokémon's `storageKey` is `tierbinder-doc`, from before games had pages. Never change it: everyone's boards are there. Another game gets its own (`tierbinder-doc-magic`), and its backup is that key with `-backup`.
- `/` redirects to `/pokemon-tcg` (`next.config.ts`). It's temporary (a 307), since browsers keep permanent ones and `/` is meant to become the home page once there are two games: a tile for each, those with a saved board first. Share links from before (`/#board=…`) still open: browsers carry the fragment through a redirect. When `/` becomes a page, it has to send those on to `/pokemon-tcg` itself.
- `/ptcg` is a shortcut that redirects to `/pokemon-tcg` too, for typing and sharing. The full name stays the real address, since it's clearer in search results and links, and other games get theirs in full as well. It's also a 307, so the choice can still change.
- A share link opens on the page it was made on, so its address says its game. Cards don't save their game: one without it is Pokémon, so it can be added with the second game.
- A page's title, description, canonical address and share card come from `gameMetadata` (`site.ts`). Next replaces the layout's share card whole rather than merging it, so it passes the layout's image on.
- Still Pokémon's alone, for the second game to sort out: the API routes, `sets.ts`, `pools.ts`, the bulk import example, and the logo's link, which goes to the game's own page and would go home. People switch games on the home page, not in a dropdown beside the logo (tried in December 2026): a game changes the whole page, and there may be many.
