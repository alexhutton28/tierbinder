import type { ResolvingMetadata } from 'next';
import { POKEMON, boardPages } from '../../games';
import { boardMetadata } from '../../site';

type Props = { params: Promise<{ board: string }> };

// Any other address is a 404
export const dynamicParams = false;
export const generateStaticParams = () => boardPages(POKEMON).map(({ slug }) => ({ board: slug }));

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata) {
  const { board } = await params;
  return boardMetadata(
    boardPages(POKEMON).find(({ slug }) => slug === board)!,
    parent
  );
}

export default function Page() {
  return null;
}
