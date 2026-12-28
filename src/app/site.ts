import type { Metadata, ResolvingMetadata } from 'next';
import { boardPage, type BoardPage, type Game } from './games';

// Where it lives (docs/notes/launch.md). The bare tierbinder.com redirects here in Vercel.
export const SITE_URL = 'https://www.tierbinder.com';

// Addresses it used to live at, which redirect permanently to SITE_URL (next.config.ts)
export const OLD_HOSTS = ['tierbinder.big-a.fun', 'tierbinder.vercel.app'];

// Off until Alex decides to be listed: pages carry `noindex`. Only production is ever indexed.
export const LAUNCHED = false;
export const INDEXED = LAUNCHED && process.env.VERCEL_ENV === 'production';

// A preview deployment's own address, so its share card can be checked before it ships
export const DEPLOY_URL =
  process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : SITE_URL;

export const SITE_NAME = 'TierBinder';
export const SITE_DESCRIPTION =
  'Make trading card game tier lists and graphics with any card. Free, with no sign-up: drag cards into tiers, then export an image or share a link.';

export function pageMetadata(title: string, description: string, path: string): Metadata {
  return {
    title,
    description,
    openGraph: { type: 'website', url: path, siteName: SITE_NAME, title, description },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export const pageTitle = (title: string) => `${title} | ${SITE_NAME}`;

// A page's own share card replaces the layout's whole, so its image is passed on
async function withCard(
  { title, description, path }: { title: string; description: string; path: string },
  canonical: string,
  parent: ResolvingMetadata
): Promise<Metadata> {
  const { openGraph, twitter } = await parent;
  const page = pageMetadata(pageTitle(title), description, path);
  return {
    ...page,
    openGraph: { ...page.openGraph, images: openGraph?.images },
    twitter: { ...page.twitter, images: twitter?.images },
    alternates: { canonical: `${SITE_URL}${canonical}` },
  };
}

export const boardMetadata = (page: BoardPage, parent: ResolvingMetadata) =>
  withCard(page, page.path, parent);

// A game's own address starts as a tier list, so searches are given that page instead
export const gameMetadata = (game: Game, parent: ResolvingMetadata) =>
  withCard(game, boardPage(game, 'tier-list').path, parent);

// What search engines read as the site's name and as a free web app (schema.org JSON-LD),
// for the page at `path`; JsonLd.tsx writes it into the page
export function structuredData({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}) {
  const site = `${SITE_URL}/`;
  const url = `${SITE_URL}${path}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${site}#website`, name: SITE_NAME, url: site },
      {
        '@type': 'WebApplication',
        '@id': `${url}#app`,
        name: title,
        url,
        description,
        applicationCategory: 'DesignApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        isPartOf: { '@id': `${site}#website` },
      },
    ],
  };
}

// JSON inside a <script>: `<` escaped, so no text in it can close the tag
export const scriptJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

// Petrel 950, for the browser bar and the manifest, which can't read the CSS tokens
export const THEME_COLOR = '#12171A';
