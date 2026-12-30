// Magic: The Gathering's side of gameCards.ts (docs/notes/magic.md)

import SETS from './api/magic/sets.json';
import { getSearch, toItem, type CardItem, type CardResult } from './cards';
import type { SearchPage } from './gameCards';
import { parseImport, type ImportCard, type ImportLine } from './importText';
import type { Pool } from './pools';
import { toParams, type SearchOptions } from './searchOptions';
import type { CardSet } from './sets';

export const MAGIC_SETS: CardSet[] = SETS;
const SET_CODES = new Set(MAGIC_SETS.map((set) => set.code));

export function searchMagicCards(
  query: string,
  options: SearchOptions,
  page: number,
  signal?: AbortSignal
) {
  const params = toParams(query, options);
  if (page > 1) params.set('page', String(page));
  return getSearch<SearchPage>('/api/magic/search', params, signal);
}

// Deck lists as Arena, Moxfield and Archidekt export them: "1 Lightning Bolt (2X2) 117 *F*".
// The number can be left out. A set without its parentheses must be one we know, since a
// name can end in capitals and a number.
const COUNT = /^\d{1,3}x?\s+/i;
const IN_PARENS = /^(.+?)\s+\(([A-Za-z0-9]{2,8})\)(?:\s+([^\s*]{1,10}))?(?:\s.*)?$/;
const BARE = /^(.+?)\s+([A-Z0-9]{3,8})\s+([A-Z]*\d[^\s]{0,8})$/;
// Lines naming the parts of an exported deck
const HEADING = /^(?:about|commander|companion|deck|main ?deck|sideboard|maybeboard):?$/i;

export function parseMagicLine(line: string): ImportCard | null {
  if (HEADING.test(line)) return null;
  // Some exports write Fire // Ice with one slash
  const text = line.replace(COUNT, '').replace(/\s+\/\s+/g, ' // ');
  const inParens = text.match(IN_PARENS);
  // Hazmat Suit (Used) is a card's whole name
  if (inParens && (inParens[3] || SET_CODES.has(inParens[2].toUpperCase()))) {
    const [, name, set, number] = inParens;
    return { name, set: set.toUpperCase(), ...(number && { number }) };
  }
  const bare = text.match(BARE);
  if (bare && SET_CODES.has(bare[2])) return { name: bare[1], set: bare[2], number: bare[3] };
  return { name: text };
}

// Arena heads a deck with About, then a line naming it. Emptied rather than removed, so
// problems still give the right line.
const DECK_NAME = /^(about[ \t]*\r?\n)name .*$/gim;

export const parseMagicImport = (text: string) =>
  parseImport(text.replace(DECK_NAME, '$1'), parseMagicLine);

// The most Scryfall looks up at once
export const MAX_LOOKUP = 75;

export async function resolveMagicCards(lines: ImportLine[]): Promise<(CardItem | null)[]> {
  const found: (CardResult | null)[] = [];
  // One batch at a time: Scryfall allows two a second
  for (let i = 0; i < lines.length; i += MAX_LOOKUP) {
    const cards = lines
      .slice(i, i + MAX_LOOKUP)
      .map(({ name, set, number }) => ({ name, set, number }));
    const res = await fetch('/api/magic/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cards }),
    });
    if (!res.ok) throw new Error('Import Failed');
    found.push(...((await res.json()) as { cards: (CardResult | null)[] }).cards);
  }
  return found.map((card) => card && toItem(card));
}

// By Scryfall's id for the print
const poolCard = (set: string, number: string, name: string, id: string): CardResult => {
  const image = (size: string) =>
    `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.jpg`;
  return { set, number, name, image: image('large'), thumb: image('normal') };
};

export const MAGIC_POOLS: Pool[] = [
  {
    // EDHREC's most played of the past two years, in its order (edhrec.com/commanders,
    // December 2026), each in the print Scryfall gives for its name
    name: 'Top Commanders',
    cards: [
      poolCard('FIC', '7', "Y'shtola, Night's Blessed", 'c7f2c2d5-e052-49e8-b5de-712858c2ea78'),
      poolCard('INR', '234', 'Edgar Markov', 'a577ba08-0aa8-45be-aa83-d5078770127c'),
      poolCard('CMM', '361', 'The Ur-Dragon', '10d42b35-844f-4a64-9981-c6118d45e826'),
      poolCard('2XM', '190', "Atraxa, Praetors' Voice", 'd0d33d52-3d28-4635-b985-51e126289259'),
      poolCard('FIN', '248', 'Vivi Ornitier', 'ecc1027a-8c07-44a0-bdde-fa2844cff694'),
      poolCard('FDN', '204', 'Krenko, Mob Boss', '824b2d73-2151-4e5e-9f05-8f63e2bdcaa9'),
      poolCard('TDC', '8', 'Teval, the Balanced Scale', 'b5d1955a-9ff0-4f8b-9af8-341371957299'),
      poolCard('LTR', '224', 'Sauron, the Dark Lord', '034e0929-b2c7-4b5f-94f2-8eaf4fb1a2a1'),
      poolCard('MH3', '290', 'Kaalia of the Vast', 'e71c8c39-3fbb-4a42-9cf6-b3224f5a56fc'),
      poolCard('TLA', '220', 'Fire Lord Azula', 'bc6146bf-f0c6-4557-af6a-74c643d5fc01'),
      poolCard('FDN', '141', 'Giada, Font of Hope', '8ae6fc26-cfad-4da8-98d9-49c27c24d293'),
      poolCard('LCC', '4', 'Pantlaza, Sun-Favored', '2524645e-b066-4351-885b-10faa8d819d7'),
      poolCard('BLC', '3', 'Ms. Bumbleflower', '42bbedc1-6b83-46b4-8b3b-a4e05ce77d87'),
      poolCard('TLA', '247', 'Toph, the First Metalbender', '70b6670f-a9fa-4d75-b0a7-c01b5071a514'),
      poolCard('EOC', '1', 'Hearthhull, the Worldseed', '6b913e79-a9f6-44d4-bb37-c4f6f66b8151'),
      poolCard('FDN', '242', 'Lathril, Blade of the Elves', '8d4e5480-a287-4a25-b855-a26dae555b1c'),
      poolCard('FIC', '2', 'Cloud, Ex-SOLDIER', '07b4e4f8-6a31-4533-be51-668ce3ddc84f'),
      poolCard('SLD', '2455', 'The Wise Mothman', 'cfb80c75-4b1b-4f25-923a-933855e7345c'),
      poolCard('DMU', '203', 'Jodah, the Unifier', 'e4b1aa1e-b4e3-4346-8937-76b312501c70'),
      poolCard('FIN', '231', 'Kefka, Court Mage', '8fcf3fbb-1ddd-437e-81c1-f5a3133f5ee8'),
    ],
  },
  {
    // The 40 EDHREC ranks most played of Wizards' Game Changers list for Commander (Scryfall's
    // is:gamechanger, December 2026), in its order; the card tray can't hold all 59
    name: 'Game Changers',
    cards: [
      poolCard('J22', '114', 'Rhystic Study', '9f37c5b6-a59c-45cd-9a99-e9357fe9ea1b'),
      poolCard('RVR', '40', 'Cyclonic Rift', 'dfb7c4b9-f2f4-4d4e-baf2-86551c8150fe'),
      poolCard('CMM', '150', 'Demonic Tutor', 'a24b4cb6-cebb-428b-8654-74347a6a8d63'),
      poolCard('CMM', '57', 'Smothering Tithe', '861b5889-0183-4bee-afeb-a4b2aa700a8e'),
      poolCard('UMA', '236', 'Ancient Tomb', 'bd3d4b4b-cf31-4f89-8140-9650edb03c7b'),
      poolCard('CMM', '94', 'Fierce Guardianship', 'f7f3dd95-bd14-4e0f-a388-444f9cf1b0dc'),
      poolCard('LTR', '246', 'The One Ring', 'd5806e68-1054-458e-866d-1f2470f682b2'),
      poolCard('MKC', '156', "Jeska's Will", '99e0c371-1024-4432-9fd9-3bc29c8d38e4'),
      poolCard('2X2', '32', "Teferi's Protection", '483fa1cb-1e35-44f2-a143-98c0f107f5ca'),
      poolCard('DMR', '108', 'Vampiric Tutor', '34a0203f-9cce-43a4-9cb7-8ce6647895cd'),
      poolCard('2X2', '57', 'Mana Drain', '3c429c40-2389-41e5-8681-4bb274e25eba'),
      poolCard('DMR', '6', 'Enlightened Tutor', '1c9675fb-1a89-420f-aea8-50e0642f549c'),
      poolCard('2X2', '308', 'Mana Vault', 'c1a31d52-a407-4ded-bfca-cc812f11afa0'),
      poolCard('2XM', '240', 'Chrome Mox', 'f340cbf7-5bbe-45b9-a4bf-d1caa500ff93'),
      poolCard('DMR', '60', 'Mystical Tutor', '36fa9a0b-b0c9-43ea-ba11-99d7982f974e'),
      poolCard('DMR', '185', 'Worldly Tutor', 'f39aa2e9-e294-4ce6-bf5e-e1f579101a7a'),
      poolCard('TSR', '280', 'Gemstone Caverns', '7f273641-c5f3-48bc-b89e-3cff52d26a0b'),
      poolCard('MKC', '64', 'Farewell', '114d2180-093b-4838-97ad-badbc8ee50b0'),
      poolCard('DMR', '50', 'Force of Will', '89f612d6-7c59-4a7b-a87d-45f789e88ba5'),
      poolCard('DOM', '224', 'Mox Amber', '66024e69-ad60-4c9a-a0ca-da138d33ad80'),
      poolCard('DMR', '154', 'Crop Rotation', '523414cb-f8db-407a-808a-01454e03d8b9'),
      poolCard('DMR', '121', 'Gamble', '8e37fae5-ddd0-4e16-8581-71579f89d9c5'),
      poolCard('STH', '138', 'Mox Diamond', '28028830-83ed-45e2-b495-3b9ad9d3e988'),
      poolCard('2XM', '275', 'Mox Opal', '56001a36-126b-4c08-af98-a6cc4d84210e'),
      poolCard('LTR', '103', 'Orcish Bowmasters', '7c024bae-5631-4e20-ac69-df392ac9e109'),
      poolCard('WAR', '79', "Bolas's Citadel", 'd2124603-d20e-40eb-97f0-a66323397ac2'),
      poolCard('TDC', '268', 'Seedborn Muse', '76f58441-5674-4f1e-af9b-94e14ab7e619'),
      poolCard('DMR', '82', 'Entomb', '3caa9c55-5e3b-436b-84a9-b7ccebf63799'),
      poolCard('THB', '161', 'Underworld Breach', '0e51d796-7279-4c06-87f0-37adbdaa41df'),
      poolCard('USG', '321', "Gaea's Cradle", '25b0b816-0583-44aa-9dc5-f3ff48993a51'),
      poolCard('THB', '73', "Thassa's Oracle", '726e8b29-13e9-4138-b6a9-d2a0d8188d1c'),
      poolCard('M20', '247', 'Field of the Dead', '470ca3f4-29aa-4c4c-8ff2-8cdd70c69943'),
      poolCard('IMA', '98', 'Necropotence', 'c89c6895-b0f8-444a-9c89-c6b4fd027b3e'),
      poolCard('2X2', '79', 'Imperial Seal', 'e71a6bd3-7478-4c3a-8ae0-98352ce28492'),
      poolCard('CLB', '63', 'Displacer Kitten', 'c7a401b8-29fb-46ef-a663-427f66724d5c'),
      poolCard('CMR', '141', 'Opposition Agent', '086f97e9-8b62-44f3-b467-149c2ac5ca78'),
      poolCard('ULG', '126', 'Grim Monolith', '9ddc9fe1-17c8-4e1d-aeb8-c4214e881280'),
      poolCard('MIR', '307', "Lion's Eye Diamond", '63bacc32-d6ba-420c-9b49-299c08e5fb39'),
      poolCard('IKO', '11', 'Drannith Magistrate', '98b0a4a8-9319-451b-9b79-b0bca7a41e91'),
      poolCard('ODY', '164', 'Tainted Pact', 'c513f51b-a0db-4c08-8acc-1e91060b93b7'),
    ],
  },
];
