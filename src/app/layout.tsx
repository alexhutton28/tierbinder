import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { figtree, inter } from './fonts';
import './globals.css';
import Measure from './Measure';
import { DEPLOY_URL, INDEXED, SITE_DESCRIPTION, SITE_NAME, SITE_URL, THEME_COLOR } from './site';
import { LOGO_HEIGHT } from './ui/Logo';

// The page's title and description, and its card where a link to it is shared (no image
// yet: Alex is making one; it goes in as opengraph-image.png beside this file). Kept out of
// search results until the real domain (site.ts).
export const metadata: Metadata = {
  metadataBase: new URL(DEPLOY_URL),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: { canonical: SITE_URL },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: 'summary', title: SITE_NAME, description: SITE_DESCRIPTION },
  robots: INDEXED ? { index: true, follow: true } : { index: false, follow: false },
};

// Lets the page draw under the iOS status bar. The browser bar's
// color matches the workspace, and the top bar under b8.
export const viewport: Viewport = {
  viewportFit: 'cover',
  // An on-screen keyboard overlays the page rather than shortening it, so it can't turn a
  // portrait tablet's page landscape and move the sidebar beside the board while typing
  interactiveWidget: 'resizes-visual',
  themeColor: THEME_COLOR,
};

// Own scroll container (html and body don't scroll); from b8 up and below it alike the
// editor fits the window, scrolling inside its own panels
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${figtree.variable} antialiased`}
        // The logo's height for CSS, which sizes the top bar from it (globals.css)
        style={{ '--tb-logo-height': `${LOGO_HEIGHT}px` } as CSSProperties}
      >
        {/* The status bar's strip in the top bar's color on phones (globals.css) */}
        <div aria-hidden className="tierbinder-status" />
        <main className="flex justify-center items-start overflow-y-auto h-dvh pb-[env(safe-area-inset-bottom)]">
          {children}
        </main>
        <Measure />
      </body>
    </html>
  );
}
