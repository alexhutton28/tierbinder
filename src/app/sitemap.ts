import type { MetadataRoute } from 'next';
import { INDEXED, SITE_URL } from './site';

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED ? [{ url: SITE_URL, changeFrequency: 'weekly', priority: 1 }] : [];
}
