import Image from 'next/image';
import styles from './Logo.module.css';

// Its viewBox is 56×66 around the binder
const BINDER_SRC = '/bindey/bindey.svg';
export const LOGO_HEIGHT = 25;
export const LOGO_MARK_WIDTH = (56 * LOGO_HEIGHT) / 66;

export function LogoMark() {
  return <Image src={BINDER_SRC} alt="" width={LOGO_MARK_WIDTH} height={LOGO_HEIGHT} />;
}

export function Logo() {
  return (
    <span className={styles.logo}>
      <LogoMark />
      <span className={styles.name}>TierBinder</span>
    </span>
  );
}
