import { Figtree, Inter } from 'next/font/google';

// Tier labels: Inter Black
export const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: '900',
});

// The controls
export const figtree = Figtree({
  variable: '--font-figtree',
  subsets: ['latin'],
});
