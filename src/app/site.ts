// This and LAUNCHED are what to change when it moves to its real domain
// (docs/notes/launch.md)
export const SITE_URL = 'https://tierbinder.big-a.fun';

// Off until the real domain: pages carry `noindex`. Only production is ever indexed.
export const LAUNCHED = false;
export const INDEXED = LAUNCHED && process.env.VERCEL_ENV === 'production';

// A preview deployment's own address, so its share card can be checked before it ships
export const DEPLOY_URL =
  process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : SITE_URL;

export const SITE_NAME = 'TierBinder';
export const SITE_DESCRIPTION = 'Make TCG tier lists and graphics.';

// Petrel 950, for the browser bar and the manifest, which can't read the CSS tokens
export const THEME_COLOR = '#12171A';
