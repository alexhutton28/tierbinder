import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { SITE_DESCRIPTION } from './site';

// The card a shared link to TierBinder shows (X, Discord, iMessage and the rest), drawn
// once at build time: the logo on the top bar's Storm 400 over a sketch of a tier list on
// Petrel 900, its labels in the tier colors and its cards as blank shapes. A stand-in
// until the logo and share image are chosen (#82). ImageResponse can't read CSS
// variables, so the colors are read from design/theme.css's tokens.
export const alt =
  'The TierBinder logo over a sketch of a tier list, with red, orange, yellow and green tiers';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Each tier's token and how many cards the sketch puts in it
const TIERS = [
  { token: 'tier-goated', cards: 5 },
  { token: 'tier-solid', cards: 7 },
  { token: 'tier-mid', cards: 4 },
  { token: 'tier-fraud', cards: 2 },
];

// The sketch's sizes: the logo's band, a tier's label, and a card (about a card's shape
// at the rows' height)
const BAND_HEIGHT = 180;
const LABEL_WIDTH = 120;
const CARD_WIDTH = 52;

// The logo's own size (public/tierbinder-combined-dark.svg), drawn at LOGO_SCALE
const LOGO = { width: 114, height: 25 };
const LOGO_SCALE = 3.5;

export default async function Image() {
  const theme = await readFile(join(process.cwd(), 'design/theme.css'), 'utf8');
  const color = (name: string) => {
    const value = theme.match(new RegExp(`--color-${name}:\\s*(#[0-9A-Fa-f]{6})`))?.[1];
    if (!value) throw new Error(`opengraph-image: no --color-${name} in design/theme.css`);
    return value;
  };
  const logo = await readFile(join(process.cwd(), 'public/tierbinder-combined-dark.svg'));
  const logoSrc = `data:image/svg+xml;base64,${logo.toString('base64')}`;

  return new ImageResponse(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 64px',
          height: BAND_HEIGHT,
          background: color('storm-400'),
        }}
      >
        <img
          src={logoSrc}
          width={LOGO.width * LOGO_SCALE}
          height={LOGO.height * LOGO_SCALE}
          alt=""
        />
        <div style={{ display: 'flex', fontSize: 36, color: color('petrel-900') }}>
          {SITE_DESCRIPTION.replace(/\.$/, '')}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          gap: 8,
          padding: '32px 64px',
          background: color('petrel-900'),
        }}
      >
        {TIERS.map((tier, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              flex: 1,
              gap: 8,
              padding: 8,
              borderRadius: 12,
              background: color('petrel-800'),
            }}
          >
            <div style={{ width: LABEL_WIDTH, borderRadius: 8, background: color(tier.token) }} />
            {Array.from({ length: tier.cards }, (_, j) => (
              <div
                key={j}
                style={{ width: CARD_WIDTH, borderRadius: 4, background: color('petrel-700') }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>,
    size
  );
}
