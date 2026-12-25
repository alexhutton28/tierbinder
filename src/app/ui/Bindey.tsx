import React from 'react';
import Image from 'next/image';
import { LOGO_HEIGHT, LOGO_MARK_WIDTH } from './Logo';
import styles from './Bindey.module.css';

// All three stay mounted, so a face is never still loading as it's swapped in
const FACES = [
  ['awake', '/bindey/bindey.svg'],
  ['startled', '/bindey/bindey-solid.svg'],
  ['napping', '/bindey/bindey-mid.svg'],
] as const;

// The button that puts the sidebar away and brings it back. He naps while it's away.
export default function Bindey({
  napping,
  className = '',
  ...props
}: React.ComponentProps<'button'> & { napping: boolean }) {
  // Nothing plays until he's first pressed, or he'd wake up on every page load
  const [initial] = React.useState(napping);
  const [played, setPlayed] = React.useState(false);
  if (!played && napping !== initial) setPlayed(true);
  return (
    <button
      type="button"
      {...props}
      aria-expanded={!napping}
      className={`${styles.bindey} ${className}`}
      data-napping={napping || undefined}
      data-played={played || undefined}
    >
      <span aria-hidden className={styles.body}>
        {FACES.map(([face, src]) => (
          <Image
            key={face}
            src={src}
            alt=""
            loading="eager"
            data-face={face}
            width={LOGO_MARK_WIDTH}
            height={LOGO_HEIGHT}
          />
        ))}
      </span>
    </button>
  );
}
