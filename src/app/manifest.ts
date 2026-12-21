import type { MetadataRoute } from 'next';
import { SITE_DESCRIPTION, SITE_NAME, THEME_COLOR } from './site';

// The web app manifest: the name, colors and icons Android uses when TierBinder is saved to
// the home screen (iPhones use apple-icon.png). It opens in a normal browser tab: like an
// app, with no browser bars (`standalone`), would first need the status bar strip and safe
// areas checked. The maskable icon is the one Android crops to its own shape.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    start_url: '/',
    display: 'browser',
    background_color: THEME_COLOR,
    theme_color: THEME_COLOR,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
