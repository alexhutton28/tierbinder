import styles from './RatioPill.module.css';

// A shape's ratio ("16:9") as a small, quiet tag after its name. A hidden comma keeps
// screen readers from running the two together ("Wide, 16:9", not "Wide16:9")
export default function RatioPill({ ratio }: { ratio: string }) {
  return (
    <span className={styles.pill}>
      <span className="sr-only">, </span>
      {ratio}
    </span>
  );
}
