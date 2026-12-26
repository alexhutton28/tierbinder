import type { MetadataRoute } from 'next';
import { GAMES, boardPages } from './games';
import { INDEXED, SITE_URL } from './site';

export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXED
    ? GAMES.flatMap(boardPages).map(({ path }) => ({
        url: `${SITE_URL}${path}`,
        changeFrequency: 'weekly',
      }))
    : [];
}
