// Where TierBinder lives, and whether search engines may list it: the two things to
// change when it moves to its real domain (see docs/notes/launch.md)
export const SITE_URL = 'https://tierbinder.big-a.fun';

// Off until the real domain: pages carry `noindex`. Only production is ever indexed, so
// preview deployments stay out of search either way.
export const LAUNCHED = false;
export const INDEXED = LAUNCHED && process.env.VERCEL_ENV === 'production';

// Where this deployment's own links and share card point: a preview deployment's own
// address, so its card can be checked before it ships; production's SITE_URL otherwise
export const DEPLOY_URL =
  process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : SITE_URL;

export const SITE_NAME = 'TierBinder';
export const SITE_DESCRIPTION = 'Make TCG tier lists and graphics.';

// The browser bar's color and the web app manifest's, which can't read the CSS tokens: the
// workspace's petrel-950, which is the top bar's too under b8
export const THEME_COLOR = '#12171A';
