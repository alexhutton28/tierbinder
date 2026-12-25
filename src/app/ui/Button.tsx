import type { ComponentProps } from 'react';
import styles from './Button.module.css';

// `icon` buttons need an aria-label (and a title for the tooltip); tools show as selected
// from aria-pressed
const VARIANTS = {
  default: '',
  primary: styles.primary,
  secondary: styles.secondary,
  tool: styles.tool,
  icon: styles.icon,
  quiet: `${styles.icon} ${styles.quiet}`,
  quietText: styles.quietText,
  text: styles.text,
  tertiary: styles.tertiary,
};

const SIZES = { default: '', large: styles.large };

type Props = ComponentProps<'button'> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
};

export default function Button({
  variant = 'default',
  size = 'default',
  className = '',
  ...props
}: Props) {
  const classes = [styles.button, VARIANTS[variant], SIZES[size], className]
    .filter(Boolean)
    .join(' ');
  return <button {...props} className={classes} />;
}
