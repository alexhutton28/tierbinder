import NEWEST from '../api/magic/newest-set.json';
import { MAGIC } from '../games';
import Loader from '../Loader';

// Its own folder rather than one shared by every game: going from one game's address to
// another's must start a new editor, or it would save one game's board over the other's
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Loader game={MAGIC} newestPool={NEWEST} />
      {children}
    </>
  );
}
