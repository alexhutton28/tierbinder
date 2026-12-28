'use client';

import React from 'react';
import ColorField from '../../ui/ColorField';
import Toggle from '../../ui/Toggle';
import type { SettingsProps } from '../types';
import { MAX_CARD_WIDTH, MIN_CARD_WIDTH, setCardShape, type BlankCanvas } from './model';

export default React.memo(function BlankSettings({
  graphic: canvas,
  onChange,
  halves,
}: SettingsProps<BlankCanvas>) {
  return (
    <>
      <div className="flex flex-col gap-3">
        <h3 className="tierbinder-heading">Cards</h3>
        <CardSizeField
          value={canvas.cardWidth}
          onChange={(cardWidth) => onChange((c) => setCardShape(c, { cardWidth }))}
        />
        {halves && (
          <Toggle
            checked={canvas.topHalf}
            onChange={(topHalf) => onChange((c) => setCardShape(c, { topHalf }))}
          >
            Top Halves Only
          </Toggle>
        )}
      </div>
    </>
  );
});

export const BlankBoardSettings = React.memo(function BlankBoardSettings({
  graphic: canvas,
  onChange,
  halves,
}: SettingsProps<BlankCanvas>) {
  return (
    <div className="tierbinder-pair">
      <ColorField
        name="Background"
        label="Background color"
        value={canvas.background}
        onChange={(background) => onChange((c) => ({ ...c, background }))}
      />
      {halves && (
        <ColorField
          name="Split Card Border"
          label="Split card border color"
          value={canvas.border}
          onChange={(border) => onChange((c) => ({ ...c, border }))}
        />
      )}
    </div>
  );
});

// Applies as soon as the number is in range, so a size can be typed digit by digit
function CardSizeField({ value, onChange }: { value: number; onChange: (width: number) => void }) {
  const [draft, setDraft] = React.useState(String(value));
  const [shown, setShown] = React.useState(value);
  // Follow changes from outside without losing typing
  if (value !== shown) {
    setShown(value);
    setDraft(String(value));
  }

  return (
    <label className="tierbinder-prop">
      <span className="tierbinder-prop-label">Card Size</span>
      <span className="flex gap-3 items-center text-(--tb-text)">
        <input
          type="number"
          min={MIN_CARD_WIDTH}
          max={MAX_CARD_WIDTH}
          className="tierbinder-field tierbinder-number-field tabular-nums"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            const width = Number(e.target.value);
            if (Number.isInteger(width) && width >= MIN_CARD_WIDTH && width <= MAX_CARD_WIDTH) {
              setShown(width);
              onChange(width);
            }
          }}
          onBlur={() => {
            const width = Math.round(Number(draft));
            if (draft.trim() === '' || !Number.isFinite(width)) {
              setDraft(String(value));
              return;
            }
            const clamped = Math.min(MAX_CARD_WIDTH, Math.max(MIN_CARD_WIDTH, width));
            setDraft(String(clamped));
            if (clamped !== value) {
              setShown(clamped);
              onChange(clamped);
            }
          }}
        />
        px wide
      </span>
    </label>
  );
}
