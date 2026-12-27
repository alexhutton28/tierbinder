# Third-party notices

TierBinder includes material from these projects, under their licenses.

## TCGdex

Card data (`src/app/api/tcgdex-sets.json`, built by `npm run tcgdex:sets`) comes from the
[TCGdex](https://tcgdex.dev) database ([tcgdex/cards-database](https://github.com/tcgdex/cards-database)).
Card images are loaded from TCGdex's image host and aren't covered by this license.

```
MIT License

Copyright (c) 2021 TCGdex

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

## pokemon-tcg-data

For cards neither TCGdex nor CardCorpus has an image for (none in December 2026),
`npm run tcgdex:sets` takes image links from
[pokemon-tcg-data](https://github.com/PokemonTCG/pokemon-tcg-data), the data behind the
Pokémon TCG API (pokemontcg.io), into `src/app/api/extra-images.json`. The repository states no
license; the images are hosted by Scrydex and pokemontcg.io and aren't copied here.

## CardCorpus

Japanese sets not out in English yet are previewed from [CardCorpus](https://www.cardcorpus.com)
([cardcorpus/pokemon-card-dataset](https://github.com/cardcorpus/pokemon-card-dataset)):
`npm run tcgdex:sets` writes their set names, dates, card numbers, names and picture ids into
`src/app/api/preview-sets.json` and `src/app/api/preview-cards.json`. It also pairs English
cards with CardCorpus's through its TCGdex ids, for the pictures of cards TCGdex has no image
for (`src/app/api/extra-images.json`), the search's fallback (`src/app/api/fallback-cards.json`)
and boards saved with pokemon-tcg-data's images (`src/app/api/retired-images.json`). Card data from CardCorpus
(cardcorpus.com), under the [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/)
license, with the card numbers left unpadded and set names marked "(JP)". Card images
are loaded from CardCorpus's image host and aren't covered by this license.

## Feather

The interface icons in `public/` (all but the logo and the main nav's `add-card.svg`, which was drawn for TierBinder) come from [Feather](https://feathericons.com), set to 16px with lighter lines.

```
The MIT License (MIT)

Copyright (c) 2013-2023 Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

Pokémon and its trading card game are trademarks of Nintendo, Creatures, GAME FREAK and
The Pokémon Company. TierBinder isn't affiliated with or endorsed by them.

## Scryfall and Magic: The Gathering

Magic's set list and card data (`src/app/api/magic/`) and card images come from [Scryfall](https://scryfall.com), which isn't affiliated with TierBinder.

TierBinder is unofficial Fan Content permitted under the [Fan Content Policy](https://company.wizards.com/en/legal/fancontentpolicy). Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
