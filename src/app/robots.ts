import type { MetadataRoute } from 'next';
import { INDEXED, SITE_URL } from './site';

// Crawlers may always fetch pages: link previews (X's among them) obey robots.txt, so
// blocking here would also blank every shared link's card. Whether a page is listed in
// search is the `robots` meta tag's job (layout.tsx, from INDEXED). The API is left out.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: INDEXED ? `${SITE_URL}/sitemap.xml` : undefined,
  };
}
