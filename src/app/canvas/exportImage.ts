import type Konva from 'konva';
import { typeOf, type Graphic } from '../graphics';
import { MADE_IN_BAR_HEIGHT, drawMadeInBar, type MadeInBar } from './madeInBar';
import { BOARD_HEIGHT, CARD_WIDTH, boardWidth, exportScale, exportSize } from './size';
import { imageTrayHeight, layoutImageTray } from './tray';

// Konva cuts the size to a whole number: half a pixel more, so a float just short of 1080
// is still 1080
const EXPORT_MARGIN = 0.5;

// The nodes on screen are moved for the image and put back. Konva draws as toCanvas is
// called, so that's done before the screen next draws.
export function drawExport(
  stage: Konva.Stage,
  graphic: Graphic,
  includeTray: boolean,
  // Null for none
  madeInBar: MadeInBar | null
) {
  const width = boardWidth(graphic.shape);
  const tallTray = includeTray ? imageTrayHeight(graphic.tray.items.length, width) : 0;
  const barTop = BOARD_HEIGHT + tallTray;
  const size = exportSize(graphic.shape, barTop + (madeInBar ? MADE_IN_BAR_HEIGHT : 0));
  const editorOnly = stage.find('.editor');
  editorOnly.forEach((node) => node.hide());
  const restore: (() => void)[] = [];
  const set = (node: Konva.Node | undefined, attrs: Record<string, unknown>) => {
    if (!node) return;
    const before = Object.fromEntries(Object.keys(attrs).map((k) => [k, node.getAttr(k)]));
    restore.push(() => node.setAttrs(before));
    node.setAttrs(attrs);
  };
  try {
    set(stage, { x: 0, scaleX: 1, scaleY: 1 });
    // Cards parted around a dragged one, or still sliding into place
    for (const { item, x, y } of typeOf(graphic.kind).layout(graphic)) {
      set(stage.findOne(`#${item.id}`), { x, y });
    }
    if (includeTray) {
      const tray = stage.findOne<Konva.Group>('.tray');
      set(tray, { x: 0, y: BOARD_HEIGHT });
      set(stage.findOne('.trayClip'), {
        clipX: undefined,
        clipY: undefined,
        clipWidth: undefined,
        clipHeight: undefined,
      });
      set(stage.findOne('.trayCards'), { x: 0 });
      set(stage.findOne('.trayBox'), { width, height: tallTray, cornerRadius: 0 });
      for (const place of layoutImageTray(graphic.tray, width)) {
        const cardScale = place.width / CARD_WIDTH;
        set(tray?.findOne(`#${place.item.id}`), {
          x: place.x,
          y: place.y,
          scaleX: cardScale,
          scaleY: cardScale,
          // Mid-fade, changing rows
          opacity: 1,
        });
      }
    }
    const pixelRatio = exportScale(graphic.shape);
    const canvas = stage.toCanvas({
      pixelRatio,
      x: 0,
      y: 0,
      width: (size.width + EXPORT_MARGIN) / pixelRatio,
      height: (size.height + EXPORT_MARGIN) / pixelRatio,
    });
    if (madeInBar) drawMadeInBar(canvas, madeInBar, barTop, pixelRatio);
    return new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image'))), 'image/png')
    );
  } finally {
    editorOnly.forEach((node) => node.show());
    restore.reverse().forEach((put) => put());
  }
}
