import type Konva from 'konva';
import type { Graphic } from '../graphics';
import { BOARD_HEIGHT, CARD_WIDTH, boardWidth, exportScale, exportSize } from './size';
import { layoutTray, trayHeight } from './tray';

// Added to the image's size in pixels when asking Konva for it, which cuts the size to a
// whole number: half a pixel, so a float just short of 1080 is still 1080
const EXPORT_MARGIN = 0.5;

// The board's image at its shape's size, whatever the on-screen scale. An included card
// tray goes under the board at the board's width, its cards laid out again to fit, so the
// image is one rectangle. The nodes on screen are moved for it and put back: Konva draws as
// toBlob is called, so that's done before the screen next draws.
export function drawExport(stage: Konva.Stage, graphic: Graphic, includeTray: boolean) {
  const width = boardWidth(graphic.shape);
  const tallTray = includeTray ? trayHeight(graphic.tray.items.length, width) : 0;
  const size = exportSize(graphic.shape, BOARD_HEIGHT + tallTray);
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
      for (const place of layoutTray(graphic.tray, width)) {
        const cardScale = place.width / CARD_WIDTH;
        set(tray?.findOne(`#${place.item.id}`), {
          x: place.x,
          y: place.y,
          scaleX: cardScale,
          scaleY: cardScale,
        });
      }
    }
    const pixelRatio = exportScale(graphic.shape);
    return stage.toBlob({
      pixelRatio,
      x: 0,
      y: 0,
      width: (size.width + EXPORT_MARGIN) / pixelRatio,
      height: (size.height + EXPORT_MARGIN) / pixelRatio,
    }) as Promise<Blob>;
  } finally {
    editorOnly.forEach((node) => node.show());
    restore.reverse().forEach((put) => put());
  }
}
