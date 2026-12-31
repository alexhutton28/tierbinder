'use client';

// Add Cards' Upload Images: the picked files one at a time, each cropped to a card's shape
// (dragged and zoomed, the card-shaped box itself the preview of the card) or kept in its
// own shape, then all added at once. Its look is a first pass: see docs/notes/uploads.md.

import React from 'react';
import type { CardItem } from '../cards';
import { CARD_CORNER_RADIUS, CARD_HEIGHT, CARD_WIDTH } from '../canvas/size';
import {
  CENTERED,
  MAX_ZOOM,
  cropRect,
  forgetImage,
  makeUpload,
  nameFromFile,
  panCrop,
  readImage,
  type Crop,
} from '../uploads';
import Button from './Button';
import Toggle from './Toggle';
import styles from './UploadDialog.module.css';

// A share of the crop's width, per arrow key press
const KEY_STEP = 0.05;
const ZOOM_STEP = 0.1;

type Choice = { name: string; crop: Crop; whole: boolean };

const defaults = (file: File): Choice => ({
  name: nameFromFile(file.name),
  crop: CENTERED,
  whole: false,
});

// A JPEG is never see-through, so there's no need to look (uploads.ts)
const mayBeClear = (file: File) => !/jpe?g$/i.test(file.type);

const make = (img: HTMLImageElement, file: File, choice: Choice) =>
  makeUpload(img, { ...choice, clear: mayBeClear(file) });

export default function UploadDialog({
  files,
  onDone,
  onCancel,
}: {
  files: File[];
  // The cards made, and the names of files that couldn't be read or drawn
  onDone: (items: CardItem[], failed: string[]) => void;
  onCancel: () => void;
}) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const [index, setIndex] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const made = React.useRef<CardItem[]>([]);
  const failed = React.useRef<string[]>([]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    // It's modal, but the page's shortcuts are on the window, so keys stop here even when
    // focus has fallen to the page's body (as the shared-board dialog's do)
    const onKey = (e: KeyboardEvent) => {
      if (!(e.target instanceof Node && dialog.contains(e.target))) e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  function advance() {
    if (index + 1 >= files.length) onDone(made.current, failed.current);
    else setIndex(index + 1);
  }

  function record(item: CardItem | null, file: File) {
    if (item) made.current.push(item);
    else failed.current.push(file.name);
  }

  // This one as it's set, the rest centered in a card's shape
  async function addAll(img: HTMLImageElement, choice: Choice) {
    setBusy(true);
    record(make(img, files[index], choice), files[index]);
    for (const file of files.slice(index + 1)) {
      const read = await readImage(file).catch(() => null);
      record(read && make(read, file, defaults(file)), file);
      if (read) forgetImage(read);
    }
    onDone(made.current, failed.current);
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-title"
      className={`${styles.dialog} tierbinder-popup`}
      onCancel={(e) => {
        e.preventDefault();
        // Add All is under way: it ends by adding them, which Cancel would leave half done
        if (!busy) onCancel();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <h2 id="upload-title" className="tierbinder-heading">
        {files.length > 1 ? `Image ${index + 1} of ${files.length}` : 'Add Image'}
      </h2>
      <Step
        key={index}
        file={files[index]}
        left={files.length - index}
        busy={busy}
        onAdd={(img, choice) => {
          record(make(img, files[index], choice), files[index]);
          advance();
        }}
        onAddAll={addAll}
        onSkip={files.length > 1 ? advance : undefined}
        onUnreadable={() => {
          failed.current.push(files[index].name);
          advance();
        }}
        onCancel={onCancel}
      />
    </dialog>
  );
}

function Step({
  file,
  left,
  busy,
  onAdd,
  onAddAll,
  onSkip,
  onUnreadable,
  onCancel,
}: {
  file: File;
  // Files from this one on
  left: number;
  busy: boolean;
  onAdd: (img: HTMLImageElement, choice: Choice) => void;
  onAddAll: (img: HTMLImageElement, choice: Choice) => void;
  onSkip?: () => void;
  onUnreadable: () => void;
  onCancel: () => void;
}) {
  const frameRef = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ id: number; x: number; y: number } | null>(null);
  const [image, setImage] = React.useState<HTMLImageElement | null>(null);
  const [choice, setChoice] = React.useState(() => defaults(file));
  const unreadable = React.useEffectEvent(onUnreadable);

  // Not an image the browser reads (or a format it doesn't, as HEIC outside Safari): skipped
  React.useEffect(() => {
    let current = true;
    let read: HTMLImageElement | null = null;
    readImage(file).then(
      (img) => {
        read = img;
        if (current) setImage(img);
        else forgetImage(img);
      },
      () => current && unreadable()
    );
    return () => {
      current = false;
      if (read) forgetImage(read);
    };
  }, [file]);

  const size = image && { width: image.naturalWidth, height: image.naturalHeight };
  const setCrop = (crop: Crop) => setChoice((c) => ({ ...c, crop }));

  // From the latest crop, since a drag's moves can come faster than renders
  function pan(dx: number, dy: number) {
    if (size) setChoice((c) => ({ ...c, crop: panCrop(size, c.crop, dx, dy) }));
  }

  function onPointerMove(e: React.PointerEvent) {
    const from = drag.current;
    const frame = frameRef.current;
    if (!from || from.id !== e.pointerId || !frame || !size) return;
    const rect = cropRect(size, choice.crop);
    const box = frame.getBoundingClientRect();
    // Dragging the picture right shows more of its left
    const dx = (-(e.clientX - from.x) / box.width) * (rect.width / size.width);
    const dy = (-(e.clientY - from.y) / box.height) * (rect.height / size.height);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    pan(dx, dy);
  }

  function onFrameKey(e: React.KeyboardEvent) {
    if (!size || choice.whole) return;
    const rect = cropRect(size, choice.crop);
    const x = (KEY_STEP * rect.width) / size.width;
    const y = (KEY_STEP * rect.height) / size.height;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-x, 0],
      ArrowRight: [x, 0],
      ArrowUp: [0, -y],
      ArrowDown: [0, y],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    pan(move[0], move[1]);
  }

  const endDrag = () => {
    drag.current = null;
  };

  // Where the picture sits in the card-shaped box, in shares of the box
  const placed = size && !choice.whole ? cropRect(size, choice.crop) : null;
  const pictureStyle: React.CSSProperties | undefined =
    size && placed
      ? {
          width: `${(size.width / placed.width) * 100}%`,
          height: `${(size.height / placed.height) * 100}%`,
          left: `${(-placed.x / placed.width) * 100}%`,
          top: `${(-placed.y / placed.height) * 100}%`,
        }
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      <div
        ref={frameRef}
        role="application"
        aria-roledescription="crop"
        tabIndex={choice.whole ? -1 : 0}
        aria-label={
          choice.whole
            ? `${choice.name}, kept in its own shape`
            : `${choice.name}, cropped to a card: drag it or use the arrow keys to move it`
        }
        className={styles.frame}
        data-whole={choice.whole || undefined}
        style={
          {
            aspectRatio: `${CARD_WIDTH} / ${CARD_HEIGHT}`,
            borderRadius: `${(CARD_CORNER_RADIUS / CARD_WIDTH) * 100}% / ${(CARD_CORNER_RADIUS / CARD_HEIGHT) * 100}%`,
          } as React.CSSProperties
        }
        onKeyDown={onFrameKey}
        onPointerDown={(e) => {
          if (choice.whole || !image) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a file read on this device
          <img
            src={image.src}
            alt=""
            draggable={false}
            className={styles.picture}
            style={pictureStyle}
          />
        ) : (
          <span className={styles.loading}>Loading…</span>
        )}
      </div>

      <label className="tierbinder-prop">
        <span className="tierbinder-prop-label">Name</span>
        <input
          className="tierbinder-field"
          value={choice.name}
          autoComplete="off"
          onChange={(e) => {
            const name = e.target.value;
            setChoice((c) => ({ ...c, name }));
          }}
        />
      </label>

      {/* Kept in place while the shape is kept, so the toggle moves nothing under it (the
      design system's no layout shift) */}
      <label className="tierbinder-prop">
        <span className="tierbinder-prop-label">Zoom</span>
        <input
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={ZOOM_STEP}
          value={choice.crop.zoom}
          disabled={!image || choice.whole}
          onChange={(e) => setCrop({ ...choice.crop, zoom: Number(e.target.value) })}
        />
      </label>

      <Toggle checked={choice.whole} onChange={(whole) => setChoice((c) => ({ ...c, whole }))}>
        Keep original shape
      </Toggle>

      <div className="flex flex-wrap gap-3 b7:justify-end">
        <Button size="large" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        {onSkip && (
          <Button size="large" onClick={onSkip} disabled={busy}>
            Skip
          </Button>
        )}
        {left > 1 && (
          <Button
            size="large"
            onClick={() => image && onAddAll(image, choice)}
            disabled={!image || busy}
          >
            Add All {left}
          </Button>
        )}
        <Button
          size="large"
          variant="primary"
          onClick={() => image && onAdd(image, choice)}
          disabled={!image || busy}
        >
          {left > 1 ? 'Next' : 'Add to Card Tray'}
        </Button>
      </div>
    </div>
  );
}
