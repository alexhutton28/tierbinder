// Draws design/card-backs/*.svg as the images the app shows (public/card-backs), since the
// sheen over a loading card redraws it every frame, too slow from an SVG for many cards.
// Run `npm run card-backs` after changing a drawing. sharp comes with Next.js.
import { readdir } from 'node:fs/promises';
import sharp from 'sharp';

const FROM = 'design/card-backs';
const TO = 'public/card-backs';
// Twice the drawings' size (330 × 461), for sharp screens
const WIDTH = 660;
const SVG_DPI = 72;

for (const file of await readdir(FROM)) {
  if (!file.endsWith('.svg')) continue;
  const to = `${TO}/${file.replace(/\.svg$/, '.webp')}`;
  const { size } = await sharp(`${FROM}/${file}`, { density: SVG_DPI * 2 })
    .resize({ width: WIDTH })
    .webp({ quality: 85 })
    .toFile(to);
  console.log(`${to}: ${Math.round(size / 1024)} KB`);
}
