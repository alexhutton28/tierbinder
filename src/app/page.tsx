import Loader from './Loader';
import { newestPool } from './newestPool';

export default async function Page() {
  return <Loader newestPool={await newestPool()} />;
}
