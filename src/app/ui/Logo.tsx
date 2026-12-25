import Image from 'next/image';
import styles from './Logo.module.css';

// Its viewBox is 56×66 around the binder
const BINDER_SRC = '/bindey/bindey.svg';
export const LOGO_HEIGHT = 25;
export const LOGO_MARK_WIDTH = (56 * LOGO_HEIGHT) / 66;

export function LogoName() {
  return <span className={styles.name}>TierBinder</span>;
}

// `markless` keeps the mark's room, for the Bindey button that stands over it (ui/Bindey.tsx)
export function Logo({ markless = false }: { markless?: boolean }) {
  return (
    <span className={styles.logo}>
      {markless ? (
        <span className={styles.markRoom} />
      ) : (
        <Image src={BINDER_SRC} alt="" width={LOGO_MARK_WIDTH} height={LOGO_HEIGHT} />
      )}
      <LogoName />
    </span>
  );
}
