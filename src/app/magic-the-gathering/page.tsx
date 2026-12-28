import type { ResolvingMetadata } from 'next';
import { MAGIC } from '../games';
import { gameMetadata } from '../site';

export const generateMetadata = (_: unknown, parent: ResolvingMetadata) =>
  gameMetadata(MAGIC, parent);

export default function Page() {
  return null;
}
