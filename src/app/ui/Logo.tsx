import Image from 'next/image';
import styles from './Logo.module.css';

// Its viewBox is 56×66 around the binder
export const BINDER_SRC = '/bindey/bindey.svg';
export const LOGO_HEIGHT = 25;
export const LOGO_MARK_WIDTH = (56 * LOGO_HEIGHT) / 66;

// `markless` keeps the mark's room, for the Bindey button that stands over it (ui/Bindey.tsx)
export function Logo({ markless = false }: { markless?: boolean }) {
  return (
    <span className={styles.logo}>
      {markless ? (
        <span className={styles.markRoom} />
      ) : (
        // Eager: lazy, iOS Safari drew it a few frames after the name, so it popped in as the
        // folded sidebar's bar appeared
        <Image
          src={BINDER_SRC}
          alt=""
          loading="eager"
          width={LOGO_MARK_WIDTH}
          height={LOGO_HEIGHT}
        />
      )}
      <span className={styles.name}>TierBinder</span>
    </span>
  );
}
