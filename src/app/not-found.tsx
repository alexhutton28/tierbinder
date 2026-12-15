import Link from 'next/link';
import { Frame, FrameMessage } from './Loader';
import buttonStyles from './ui/Button.module.css';

// Any address but the editor's: the frame with a way back to it
export default function NotFound() {
  return (
    <Frame>
      <FrameMessage
        title="Page Not Found"
        actions={
          <Link
            href="/"
            className={`${buttonStyles.button} ${buttonStyles.primary} ${buttonStyles.large}`}
          >
            Open TierBinder
          </Link>
        }
      >
        There&apos;s nothing at this address.
      </FrameMessage>
    </Frame>
  );
}
