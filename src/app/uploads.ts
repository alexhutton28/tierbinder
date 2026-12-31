// Cards made from someone's own images (Add Cards' Upload Images, ui/UploadDialog.tsx). The
// image is shrunk and kept in the board itself as a data URL, so it saves and undoes as any
// card does; share links leave these cards out (`withoutUploads` in share.ts), since an
// image would make a link tens of kilobytes long.

import { newId, type CardItem } from './cards';
import { CARD_HEIGHT, CARD_WIDTH } from './canvas/size';
import { isUploaded } from './imageHosts';

// Pixels. About what the largest export draws a card at (1920 / 675 × 100 is 284), with
// room for View; each image is then some 20 to 60 KB, since the whole board is kept in
// localStorage (about 5 MB a site).
export const UPLOAD_WIDTH = 360;
export const UPLOAD_HEIGHT = Math.round((UPLOAD_WIDTH * CARD_HEIGHT) / CARD_WIDTH);
const QUALITY = 0.85;
// How far in the crop can zoom
export const MAX_ZOOM = 4;

// Where the card-shaped crop sits: `zoom` 1 is the largest crop that fits the image, and
// `x` and `y` (0 to 1) are where its center is across the image
export type Crop = { zoom: number; x: number; y: number };
export const CENTERED: Crop = { zoom: 1, x: 0.5, y: 0.5 };

type Size = { width: number; height: number };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

// The part of the image the card shows, in its own pixels
export function cropRect(image: Size, crop: Crop) {
  // Multiplied first, so a card-shaped picture's crop is exactly the picture
  const fit =
    image.width * CARD_HEIGHT > image.height * CARD_WIDTH
      ? { width: (image.height * CARD_WIDTH) / CARD_HEIGHT, height: image.height }
      : { width: image.width, height: (image.width * CARD_HEIGHT) / CARD_WIDTH };
  const zoom = clamp(crop.zoom, 1, MAX_ZOOM);
  const width = fit.width / zoom;
  const height = fit.height / zoom;
  return {
    x: clamp(crop.x * image.width - width / 2, 0, image.width - width),
    y: clamp(crop.y * image.height - height / 2, 0, image.height - height),
    width,
    height,
  };
}

// Moving the crop's center by a share of the image, kept where the crop still covers the card
export function panCrop(image: Size, crop: Crop, dx: number, dy: number): Crop {
  const rect = cropRect(image, { ...crop, x: crop.x + dx, y: crop.y + dy });
  return {
    zoom: crop.zoom,
    x: (rect.x + rect.width / 2) / image.width,
    y: (rect.y + rect.height / 2) / image.height,
  };
}

// The whole image inside the card's box, as large as fits
export function wholeRect(image: Size, box: Size) {
  const scale = Math.min(box.width / image.width, box.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

// A card's name from its file's: "my-deck_2.png" is "my deck 2"
export function nameFromFile(file: string) {
  const name = file
    .replace(/\.[^.]*$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return name || 'Image';
}

// Its address is the file's own (an object URL), shown in the crop: let it go with
// `forgetImage` once it's done with
export async function readImage(file: File) {
  const img = new window.Image();
  img.src = URL.createObjectURL(file);
  await img.decode().catch((e) => {
    forgetImage(img);
    throw e;
  });
  return img;
}

export const forgetImage = (img: HTMLImageElement) => URL.revokeObjectURL(img.src);

const OPAQUE = 255;

function seeThrough(context: CanvasRenderingContext2D) {
  const { data } = context.getImageData(0, 0, context.canvas.width, context.canvas.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] < OPAQUE) return true;
  return false;
}

// WebP where the browser writes it (not Safari), else JPEG, or PNG for a picture that's
// partly see-through (a JPEG would turn that black; a PNG photo is many times larger)
function encode(context: CanvasRenderingContext2D, mayBeClear: boolean) {
  const { canvas } = context;
  const webp = canvas.toDataURL('image/webp', QUALITY);
  if (webp.startsWith('data:image/webp')) return webp;
  return mayBeClear && seeThrough(context)
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', QUALITY);
}

// Null when the canvas can't be drawn (out of memory, or a picture too large for it)
export function makeUpload(
  img: HTMLImageElement,
  { name, crop, whole, clear }: { name: string; crop: Crop; whole: boolean; clear: boolean }
): CardItem | null {
  const image = { width: img.naturalWidth, height: img.naturalHeight };
  const source = whole ? { x: 0, y: 0, ...image } : cropRect(image, crop);
  const size = whole
    ? wholeRect(image, { width: UPLOAD_WIDTH, height: UPLOAD_HEIGHT })
    : { width: UPLOAD_WIDTH, height: UPLOAD_HEIGHT };
  // Never larger than the picture itself
  const scale = Math.min(1, source.width / size.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(size.width * scale));
  canvas.height = Math.max(1, Math.round(size.height * scale));
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    img,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    canvas.width,
    canvas.height
  );
  const url = encode(context, clear);
  if (!isUploaded(url)) return null;
  return {
    id: newId(),
    kind: 'card',
    name: name.trim() || 'Image',
    image: url,
    ...(whole && { fit: 'whole' }),
  };
}
