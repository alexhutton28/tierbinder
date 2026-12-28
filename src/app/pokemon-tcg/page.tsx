import type { ResolvingMetadata } from 'next';
import { POKEMON, boardPage } from '../games';
import JsonLd from '../JsonLd';
import { gameMetadata } from '../site';

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) =>
  gameMetadata(POKEMON, parent);

// The tier list's, as its canonical address is (gameMetadata)
export default function Page() {
  return <JsonLd page={boardPage(POKEMON, 'tier-list')} />;
}
