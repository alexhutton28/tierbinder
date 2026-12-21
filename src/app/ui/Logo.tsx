import Image from 'next/image';
import styles from './Logo.module.css';

// Bindey's binder (public/bindey/bindey.svg, its viewBox 56×66 around the binder), drawn
// 25px tall everywhere: before the name in the logo, and alone where the top bar's logo
// was while the sidebar is hidden
const BINDER_SRC = '/bindey/bindey.svg';
export const LOGO_HEIGHT = 25;
export const LOGO_MARK_WIDTH = (56 * LOGO_HEIGHT) / 66;

// Bindey alone
export function LogoMark() {
  return <Image src={BINDER_SRC} alt="" width={LOGO_MARK_WIDTH} height={LOGO_HEIGHT} />;
}

// The logo: Bindey, then the name as text in Figtree (the font the page already loads),
// which names the logo for screen readers
export function Logo() {
  return (
    <span className={styles.logo}>
      <LogoMark />
      <span className={styles.name}>TierBinder</span>
    </span>
  );
}
