import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { SITE_DESCRIPTION } from './site';

// The card a shared link to TierBinder shows (X, Discord, iMessage and the rest), drawn
// once at build time: the logo on the top bar's Storm 400 over a sketch of a tier list on
// Petrel 900, its labels in the tier colors and its cards as blank shapes. A stand-in
// until the logo and share image are chosen (#82); colors are design/theme.css's.
export const alt = 'TierBinder: make TCG tier lists and graphics';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const STORM_400 = '#78A5BD';
const PETREL_900 = '#1B2125';
const PETREL_800 = '#2D373D';
const PETREL_700 = '#3E4B53';

// Each tier's color and how many cards the sketch puts in it
const TIERS = [
  { color: '#F0392B', cards: 5 },
  { color: '#F78C1E', cards: 7 },
  { color: '#FFCB2E', cards: 4 },
  { color: '#3CC65A', cards: 2 },
];

// The logo's own size (public/tierbinder-combined-dark.svg), drawn at LOGO_SCALE
const LOGO = { width: 114, height: 25 };
const LOGO_SCALE = 3.5;

export default async function Image() {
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
          height: 180,
          background: STORM_400,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- drawn by ImageResponse */}
        <img
          src={logoSrc}
          width={LOGO.width * LOGO_SCALE}
          height={LOGO.height * LOGO_SCALE}
          alt=""
        />
        <div style={{ display: 'flex', fontSize: 36, color: PETREL_900 }}>
          {SITE_DESCRIPTION.replace(/\.$/, '')}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          gap: 12,
          padding: '32px 64px',
          background: PETREL_900,
        }}
      >
        {TIERS.map((tier, i) => (
          <div
            key={i}
            style={{
              display: 'flex',
              flex: 1,
              gap: 12,
              padding: 8,
              borderRadius: 12,
              background: PETREL_800,
            }}
          >
            <div style={{ width: 120, borderRadius: 8, background: tier.color }} />
            {Array.from({ length: tier.cards }, (_, j) => (
              <div key={j} style={{ width: 52, borderRadius: 4, background: PETREL_700 }} />
            ))}
          </div>
        ))}
      </div>
    </div>,
    size
  );
}
