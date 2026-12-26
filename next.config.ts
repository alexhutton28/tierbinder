import type { NextConfig } from 'next';
import { POKEMON } from './src/app/games';

const nextConfig: NextConfig = {
  reactCompiler: true,
  // Not permanent, which browsers would keep: / may become a page for picking a game.
  // Links shared before games had pages (/#board=…) keep their fragment through it.
  redirects: async () => [
    { source: '/', destination: POKEMON.path, permanent: false },
    { source: '/ptcg', destination: POKEMON.path, permanent: false },
  ],
};

export default nextConfig;
