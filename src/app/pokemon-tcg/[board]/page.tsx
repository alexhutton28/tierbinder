import type { ResolvingMetadata } from 'next';
import { POKEMON, boardPages } from '../../games';
import JsonLd from '../../JsonLd';
import { boardMetadata } from '../../site';

type Props = { params: Promise<{ board: string }> };

// Any other address is a 404
export const dynamicParams = false;
export const generateStaticParams = () => boardPages(POKEMON).map(({ slug }) => ({ board: slug }));

const pageFor = async ({ params }: Props) => {
  const { board } = await params;
  return boardPages(POKEMON).find(({ slug }) => slug === board)!;
};

export async function generateMetadata(props: Props, parent: ResolvingMetadata) {
  return boardMetadata(await pageFor(props), parent);
}

export default async function Page(props: Props) {
  return <JsonLd page={await pageFor(props)} />;
}
