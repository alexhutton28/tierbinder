import type { MetadataRoute } from 'next';
import { GAMES } from './games';
import { INDEXED, SITE_URL } from './site';

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED
    ? GAMES.map(({ path }) => ({ url: `${SITE_URL}${path}`, changeFrequency: 'weekly' }))
    : [];
}
