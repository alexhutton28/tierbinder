import type { Metadata, Viewport } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { figtree, inter } from './fonts';
import './globals.css';
import Measure from './Measure';
import {
  DEPLOY_URL,
  INDEXED,
  pageMetadata,
  SITE_DESCRIPTION,
  SITE_NAME,
  THEME_COLOR,
} from './site';
import { LOGO_HEIGHT, LOGO_MARK_WIDTH } from './ui/Logo';

// The share image is opengraph-image.png beside this file, which Next adds the tags for
export const metadata: Metadata = {
  metadataBase: new URL(DEPLOY_URL),
  ...pageMetadata(SITE_NAME, SITE_DESCRIPTION, '/'),
  applicationName: SITE_NAME,
  // Google may show the share image large in results and Discover
  robots: INDEXED
    ? { index: true, follow: true, googleBot: { 'max-image-preview': 'large' } }
    : { index: false, follow: false },
};

// `cover` lets the page draw under the iOS status bar
export const viewport: Viewport = {
  viewportFit: 'cover',
  // An on-screen keyboard overlays the page rather than shortening it, so it can't turn a
  // portrait tablet's page landscape and move the sidebar beside the board while typing
  interactiveWidget: 'resizes-visual',
  themeColor: THEME_COLOR,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body
        className={`${inter.variable} ${figtree.variable} antialiased`}
        style={
          {
            '--tb-logo-height': `${LOGO_HEIGHT}px`,
            '--tb-mark-width': `${LOGO_MARK_WIDTH}px`,
          } as CSSProperties
        }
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
