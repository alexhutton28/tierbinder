// Where TierBinder lives, and whether search engines may list it: the two things to
// change when it moves to its real domain (see docs/notes/launch.md)
export const SITE_URL = 'https://tierbinder.big-a.fun';

// Off until the real domain: pages carry `noindex`. Only production is ever indexed, so
// preview deployments stay out of search either way.
export const LAUNCHED = false;
export const INDEXED = LAUNCHED && process.env.VERCEL_ENV === 'production';

export const SITE_NAME = 'TierBinder';
export const SITE_DESCRIPTION = 'Make TCG tier lists and graphics.';
