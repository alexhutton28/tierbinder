import type { ResolvingMetadata } from 'next';
import { POKEMON } from '../games';
import { gameMetadata } from '../site';

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) =>
  gameMetadata(POKEMON, parent);

export default function Page() {
  return null;
}
