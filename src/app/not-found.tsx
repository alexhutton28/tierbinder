import type { Metadata } from 'next';
import Link from 'next/link';
import MessagePage from './MessagePage';
import { SITE_NAME } from './site';
import buttonStyles from './ui/Button.module.css';

export const metadata: Metadata = { title: `Page Not Found | ${SITE_NAME}` };

export default function NotFound() {
  return (
    <MessagePage
      title="Page Not Found"
      actions={
        <Link
          href="/"
          className={`${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.large}`}
        >
          Go to TierBinder
        </Link>
      }
    >
      This page didn&apos;t make the list.
    </MessagePage>
  );
}
