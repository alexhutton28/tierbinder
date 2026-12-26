import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import styles from './not-found.module.css';
import { SITE_NAME } from './site';
import buttonStyles from './ui/Button.module.css';
import { Logo, LOGO_HEIGHT, LOGO_MARK_WIDTH } from './ui/Logo';

export const metadata: Metadata = { title: `Page Not Found | ${SITE_NAME}` };

const BINDEY_HEIGHT = 80;
const BINDEY_WIDTH = (LOGO_MARK_WIDTH / LOGO_HEIGHT) * BINDEY_HEIGHT;

export default function NotFound() {
  return (
    <div className={`tierbinder-page text-body ${styles.page}`}>
      <header className={styles.top}>
        <Link href="/">
          <Logo />
        </Link>
      </header>
      <div className={styles.content}>
        <Image
          src="/bindey/bindey-solid.svg"
          alt=""
          loading="eager"
          width={BINDEY_WIDTH}
          height={BINDEY_HEIGHT}
        />
        <div className={styles.message}>
          <h1 className="tierbinder-heading">Page Not Found</h1>
          <p className={styles.line}>This page didn&apos;t make the list.</p>
        </div>
        <Link
          href="/"
          className={`${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.large} ${styles.action}`}
        >
          Go to TierBinder
        </Link>
      </div>
    </div>
  );
}
