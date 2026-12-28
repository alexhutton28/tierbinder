import type { CSSProperties } from 'react';
import type { Game } from '../games';
import styles from './GameBadge.module.css';

// A card's own size in the drawing, and the middle of the fan
const CARD = { width: 18.5, height: 25.5, radius: 2.2 };
const CENTER = { x: 20.7, y: 12.9 };

// The game a page is for: its short name over a small hand of cards. The last card is in front.
export default function GameBadge({
  game,
  labeled = true,
}: {
  game: Game;
  // False inside a control that names it
  labeled?: boolean;
}) {
  return (
    <span
      {...(labeled
        ? { role: 'img', 'aria-label': game.name, title: game.name }
        : { 'aria-hidden': true })}
      className={styles.badge}
    >
      <svg
        viewBox="0 0 41.4 27.6"
        aria-hidden
        style={{ '--center': `${CENTER.x}px` } as CSSProperties}
      >
        {[-1, 0, 1].map((turn) => (
          <rect
            key={turn}
            className={styles.card}
            style={{ '--turn': turn } as CSSProperties}
            x={CENTER.x - CARD.width / 2}
            y={CENTER.y - CARD.height / 2}
            width={CARD.width}
            height={CARD.height}
            rx={CARD.radius}
          />
        ))}
        {/* Half the letter spacing right, since the last letter's is after it; and down to
            the fan's middle, its outer cards hanging lower */}
        <text className={styles.name} x={CENTER.x + 0.25} y={CENTER.y + 5.1}>
          {game.badge}
        </text>
      </svg>
    </span>
  );
}
