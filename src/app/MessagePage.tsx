import type { ReactNode } from 'react';
import Image from 'next/image';
import styles from './MessagePage.module.css';
import { Logo, LOGO_HEIGHT, LOGO_MARK_WIDTH } from './ui/Logo';

const BINDEY_HEIGHT = 80;
const BINDEY_WIDTH = (LOGO_MARK_WIDTH / LOGO_HEIGHT) * BINDEY_HEIGHT;

// `alert`: screen readers read the heading and line at once, but not the buttons
export default function MessagePage({
  title,
  children,
  actions,
  alert = false,
}: {
  title: string;
  children: ReactNode;
  actions: ReactNode;
  alert?: boolean;
}) {
  return (
    <div className={`tierbinder-page text-body ${styles.page}`}>
      <header className={styles.top}>
        {/* Not a Link: when the app itself has crashed, it's already at this address, so a
        Link would do nothing */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/">
          <Logo />
        </a>
      </header>
      <div className={styles.content}>
        <Image
          src="/bindey/bindey-solid.svg"
          alt=""
          loading="eager"
          width={BINDEY_WIDTH}
          height={BINDEY_HEIGHT}
        />
        <div role={alert ? 'alert' : undefined} className={styles.message}>
          <h1 className="tierbinder-heading">{title}</h1>
          <p className={styles.line}>{children}</p>
        </div>
        <div className={styles.actions}>{actions}</div>
      </div>
    </div>
  );
}
