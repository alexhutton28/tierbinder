import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseCardItem, type CardItem } from '../src/app/cards';
import { isImageHost, isUploaded } from '../src/app/imageHosts';
import { readShareHash, shareLink, uploadedCards, withoutUploads } from '../src/app/share';
import { CENTERED, cropRect, nameFromFile, panCrop, wholeRect } from '../src/app/uploads';
import { cards, tierList } from './boards';

const IMAGE = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';

const uploaded = (id: string, fit?: 'whole'): CardItem => ({
  id,
  kind: 'card',
  name: `Image ${id}`,
  image: IMAGE,
  ...(fit && { fit }),
});

describe('uploaded images', () => {
  it('takes only images a browser just draws, and never as a card host', () => {
    expect(isUploaded(IMAGE)).toBe(true);
    expect(isUploaded('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isUploaded('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isUploaded('data:text/html;base64,PGI+')).toBe(false);
    expect(isUploaded(`${IMAGE}"),url(https://example.com/x.png`)).toBe(false);
    expect(isUploaded('https://assets.tcgdex.net/en/sv/sv03/1/high.webp')).toBe(false);
    expect(isImageHost(IMAGE)).toBe(false);
  });

  it('keeps a whole image whole when it’s read back', () => {
    expect(parseCardItem(uploaded('a', 'whole'))?.fit).toBe('whole');
    expect(parseCardItem(uploaded('a'))?.fit).toBeUndefined();
    expect(parseCardItem({ ...uploaded('a'), fit: 'stretch' })?.fit).toBeUndefined();
  });

  it('crops the largest card shape that fits, centered', () => {
    // 100 by 140 is a card's own shape
    expect(cropRect({ width: 200, height: 280 }, CENTERED)).toEqual({
      x: 0,
      y: 0,
      width: 200,
      height: 280,
    });
    const wide = cropRect({ width: 1000, height: 280 }, CENTERED);
    expect(wide).toEqual({ x: 400, y: 0, width: 200, height: 280 });
    const tall = cropRect({ width: 200, height: 1000 }, CENTERED);
    expect(tall).toEqual({ x: 0, y: 360, width: 200, height: 280 });
  });

  it('zooms in around the crop’s center and never leaves the image', () => {
    const image = { width: 1000, height: 1400 };
    expect(cropRect(image, { zoom: 2, x: 0.5, y: 0.5 })).toEqual({
      x: 250,
      y: 350,
      width: 500,
      height: 700,
    });
    expect(cropRect(image, { zoom: 2, x: 0, y: 1 })).toEqual({
      x: 0,
      y: 700,
      width: 500,
      height: 700,
    });
    // Past the edge, the crop stops there, and so does its center
    expect(panCrop(image, { zoom: 2, x: 0.5, y: 0.5 }, 1, 0)).toEqual({
      zoom: 2,
      x: 0.75,
      y: 0.5,
    });
  });

  it('fits a whole image in the card’s box', () => {
    const box = { width: 100, height: 140 };
    expect(wholeRect({ width: 200, height: 100 }, box)).toEqual({
      x: 0,
      y: 45,
      width: 100,
      height: 50,
    });
    expect(wholeRect({ width: 100, height: 280 }, box)).toEqual({
      x: 25,
      y: 0,
      width: 50,
      height: 140,
    });
  });

  it('names a card from its file', () => {
    expect(nameFromFile('my-deck_2.png')).toBe('my deck 2');
    expect(nameFromFile('.png')).toBe('Image');
  });
});

describe('share links and uploaded images', () => {
  beforeAll(() => vi.stubGlobal('window', { location: { href: 'https://example.com/' } }));
  afterAll(() => vi.unstubAllGlobals());

  it('leaves them out, on the board and in the card tray', async () => {
    const list = tierList('ab');
    list.tiers[1].items = [uploaded('u1'), ...cards(1, 'x')];
    list.tray.items = [uploaded('u2', 'whole'), ...cards(2)];
    expect(uploadedCards(list)).toBe(2);
    const read = await readShareHash(new URL(await shareLink(list)).hash);
    expect(read && uploadedCards(read)).toBe(0);
    expect(read?.kind === 'tier-list' && read.tiers[1].items.map((i) => i.name)).toEqual([
      'Card x0',
    ]);
    expect(read?.tray.items).toHaveLength(2);
  });

  it('drops a split card with an uploaded half', () => {
    const list = tierList('a');
    list.tiers[0].items[0].split = { name: 'Mine', image: IMAGE };
    const shared = withoutUploads(list);
    expect(shared.kind === 'tier-list' && shared.tiers[0].items).toEqual([]);
  });
});
