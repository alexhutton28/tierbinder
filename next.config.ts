import type { NextConfig } from 'next';
import { POKEMON } from './src/app/games';
import { INDEXED, OLD_HOSTS, SITE_URL } from './src/app/site';

const nextConfig: NextConfig = {
  reactCompiler: true,
  // A text file can't carry the pages' noindex tag
  headers: async () =>
    INDEXED ? [] : [{ source: '/llms.txt', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] }],
  redirects: async () => [
    // Permanent (308), so search engines move old addresses' listings and links to SITE_URL.
    // The path, query and fragment come along, so old share links keep working. `has` values
    // are regular expressions, anchored here so preview deployments' tierbinder-*.vercel.app
    // addresses and SITE_URL itself never match.
    ...OLD_HOSTS.map((host) => ({
      source: '/:path*',
      has: [{ type: 'host' as const, value: `^${host.replaceAll('.', '\\.')}$` }],
      destination: `${SITE_URL}/:path*`,
      permanent: true,
    })),
    // Not permanent, which browsers would keep: / may become a page for picking a game.
    // Links shared before games had pages (/#board=…) keep their fragment through it.
    { source: '/', destination: POKEMON.path, permanent: false },
    { source: '/ptcg', destination: POKEMON.path, permanent: false },
  ],
};

export default nextConfig;
