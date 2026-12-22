import styles from './RatioPill.module.css';

// The hidden comma keeps screen readers from running it into the name ("Wide, 16:9", not
// "Wide16:9")
export default function RatioPill({ ratio }: { ratio: string }) {
  return (
    <span className={styles.pill}>
      <span className="sr-only">, </span>
      {ratio}
    </span>
  );
}
