import type { ResolvingMetadata } from 'next';
import { POKEMON } from '../games';
import Loader from '../Loader';
import { newestPool } from '../newestPool';
import { gameMetadata } from '../site';

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) =>
  gameMetadata(POKEMON, parent);

export default async function Page() {
  return <Loader game={POKEMON} newestPool={await newestPool()} />;
}
