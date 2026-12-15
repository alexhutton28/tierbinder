import type { MetadataRoute } from 'next';
import { INDEXED, SITE_URL } from './site';

// The one page, once it may be listed in search (site.ts)
export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED ? [{ url: SITE_URL, changeFrequency: 'weekly', priority: 1 }] : [];
}
