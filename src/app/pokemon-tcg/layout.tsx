import { POKEMON } from '../games';
import Loader from '../Loader';
import { newestPool } from '../newestPool';

// The editor's here rather than in the pages, which only carry their titles and structured
// data, so going from one board's address to another keeps it as it is, undo included
export default async function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Loader game={POKEMON} newestPool={await newestPool()} />
      {children}
    </>
  );
}
