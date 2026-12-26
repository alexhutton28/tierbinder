import { Figtree, Inter } from 'next/font/google';

// Text on the board: 900, but for a grid's slot labels
export const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  weight: ['500', '900'],
});

// The interface
export const figtree = Figtree({
  variable: '--font-figtree',
  subsets: ['latin'],
});
