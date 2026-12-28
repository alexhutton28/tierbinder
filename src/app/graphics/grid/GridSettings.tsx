'use client';

import React from 'react';
import { inkOn } from '../../color';
import Button from '../../ui/Button';
import ColorField from '../../ui/ColorField';
import Dropdown from '../../ui/Dropdown';
import Stepper from '../../ui/Stepper';
import Toggle from '../../ui/Toggle';
import type { SettingsProps } from '../types';
// The rows and their remove buttons are the tiers'
import styles from '../tier-list/TierListSettings.module.css';
import {
  AUTO_COLUMNS,
  GRID_TEMPLATES,
  MAX_COLUMNS,
  MAX_SLOTS,
  MIN_SLOTS,
  addSlot,
  applyTemplate,
  gridLayout,
  removeSlot,
  templateOf,
  type Grid,
  type GridTemplateId,
} from './model';

export default React.memo(function GridSettings({
  graphic: grid,
  onChange,
  focus,
  onNotify,
}: SettingsProps<Grid>) {
  const titleRef = React.useRef<HTMLInputElement>(null);
  const nameRefs = React.useRef<(HTMLInputElement | null)[]>([]);
  const removeRefs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const addRef = React.useRef<HTMLButtonElement>(null);
  // Where focus goes once the slots change
  const focusNext = React.useRef<{ added: true } | { removed: number } | null>(null);

  // The one it mounts with was for before: switching the board's type and back would select
  // a name again
  const lastFocus = React.useRef(focus);
  React.useEffect(() => {
    if (!focus || focus === lastFocus.current) return;
    lastFocus.current = focus;
    const slot = focus.key.match(/^slot:(\d+)$/)?.[1];
    const field =
      focus.key === 'title'
        ? titleRef.current
        : slot === undefined
          ? null
          : nameRefs.current[Number(slot)];
    field?.focus();
    field?.select();
  }, [focus]);

  const count = grid.slots.length;
  React.useEffect(() => {
    const next = focusNext.current;
    focusNext.current = null;
    if (!next) return;
    if ('added' in next) {
      // Not on touch screens, where it would bring up the keyboard
      if (matchMedia('(pointer: coarse)').matches) return;
      nameRefs.current[count - 1]?.focus();
      nameRefs.current[count - 1]?.select();
      return;
    }
    // The last slot left can't be removed, so its button is disabled
    if (count <= MIN_SLOTS) addRef.current?.focus();
    else removeRefs.current[Math.min(next.removed, count - 1)]?.focus();
  }, [count]);

  const remove = (index: number) => {
    const removed = removeSlot(grid, index);
    if (!removed) return;
    focusNext.current = { removed: index };
    onChange((g) => removeSlot(g, index)?.grid ?? g);
    onNotify(
      [
        removed.moved ? 'Slot Removed; Moved 1 Card to the Card Tray' : 'Slot Removed',
        ...(removed.left ? ["1 Card Didn't Fit in the Card Tray and Was Removed"] : []),
      ].join('\n'),
      { undo: true }
    );
  };

  const pickTemplate = (id: GridTemplateId) => {
    if (id === grid.template) return;
    const applied = applyTemplate(grid, id);
    onChange((g) => applyTemplate(g, id).grid);
    const cards = (n: number) => `${n} ${n === 1 ? 'Card' : 'Cards'}`;
    onNotify(
      [
        `Grid Set to ${templateOf(id).label}`,
        ...(applied.moved ? [`Moved ${cards(applied.moved)} to the Card Tray`] : []),
        ...(applied.left
          ? [
              `${cards(applied.left)} Didn't Fit in the Card Tray and ${applied.left === 1 ? 'Was' : 'Were'} Removed`,
            ]
          : []),
      ].join('\n'),
      { undo: true }
    );
  };

  const rename = (index: number, name: string) =>
    onChange((g) => ({
      ...g,
      slots: g.slots.map((s, i) => (i === index ? { ...s, name } : s)),
    }));

  return (
    <>
      <div className="flex flex-col gap-3">
        <h3 className="tierbinder-heading">Grid</h3>
        <Dropdown
          label="Template"
          prop
          hint="Sets the title, slots, labels and shape, keeping the colors and cards"
          value={grid.template}
          options={GRID_TEMPLATES.map((t) => ({ value: t.id, label: t.label }))}
          onChange={pickTemplate}
        />
        <Toggle
          checked={grid.showTitle}
          onChange={(showTitle) => onChange((g) => ({ ...g, showTitle }))}
        >
          Show Title
        </Toggle>
        {grid.showTitle && (
          <label className="tierbinder-prop">
            <span className="tierbinder-prop-label">Title</span>
            <input
              ref={titleRef}
              type="text"
              spellCheck={false}
              placeholder="No title"
              className="tierbinder-field"
              value={grid.title}
              onChange={(e) => {
                const title = e.target.value;
                onChange((g) => ({ ...g, title }));
              }}
            />
          </label>
        )}
        {grid.showTitle && (
          <div className="tierbinder-pair">
            <ColorField
              name="Title Color"
              label="Title color"
              value={grid.titleColor ?? inkOn(grid.background)}
              onChange={(titleColor) => onChange((g) => ({ ...g, titleColor }))}
            />
          </div>
        )}
        <Toggle
          checked={grid.columns === AUTO_COLUMNS}
          // Off, it starts from what Auto chose, so nothing moves until it's changed
          onChange={(auto) =>
            onChange((g) => ({
              ...g,
              columns: auto ? AUTO_COLUMNS : Math.min(gridLayout(g).columns, MAX_COLUMNS),
            }))
          }
        >
          Auto Columns
        </Toggle>
        {grid.columns !== AUTO_COLUMNS && (
          <Stepper
            label="Columns"
            // More than there are slots would look the same
            value={Math.min(grid.columns, count)}
            min={1}
            max={Math.min(MAX_COLUMNS, count)}
            onChange={(columns) => onChange((g) => ({ ...g, columns }))}
          />
        )}
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="tierbinder-heading">Slots</h3>
        {/* Over the rows, not after them: a long list would put it far from its heading */}
        <Toggle
          checked={grid.showLabels}
          onChange={(showLabels) => onChange((g) => ({ ...g, showLabels }))}
        >
          Show Labels
        </Toggle>
        {grid.showLabels && (
          <div className="tierbinder-pair">
            <ColorField
              name="Label Color"
              label="Label color"
              value={grid.labelColor ?? inkOn(grid.background)}
              onChange={(labelColor) => onChange((g) => ({ ...g, labelColor }))}
            />
          </div>
        )}
        <div className={styles.rows}>
          {grid.slots.map((slot, i) => (
            <div key={slot.id} className="flex gap-3 items-center">
              <input
                ref={(el) => {
                  nameRefs.current[i] = el;
                }}
                type="text"
                aria-label={`Slot ${i + 1} name`}
                spellCheck={false}
                placeholder={`Slot ${i + 1}`}
                className="tierbinder-field flex-1 min-w-0"
                value={slot.name}
                onChange={(e) => rename(i, e.target.value)}
              />
              <Button
                ref={(el) => {
                  removeRefs.current[i] = el;
                }}
                variant="quiet"
                className={styles.remove}
                disabled={count <= MIN_SLOTS}
                aria-label={`Remove slot ${i + 1}${slot.name.trim() ? `: ${slot.name.trim()}` : ''}`}
                title={count <= MIN_SLOTS ? 'A grid needs at least one slot' : 'Remove slot'}
                // A double click's second click would land on the slot that took its place
                onClick={(e) => {
                  if (e.detail <= 1) remove(i);
                }}
              >
                <span aria-hidden className={styles.removeIcon} />
              </Button>
            </div>
          ))}
        </div>
        <Button
          ref={addRef}
          variant="secondary"
          size="large"
          disabled={count >= MAX_SLOTS}
          title={count >= MAX_SLOTS ? `${MAX_SLOTS} slots at most` : undefined}
          className="self-start"
          onClick={() => {
            focusNext.current = { added: true };
            onChange((g) => addSlot(g) ?? g);
          }}
        >
          Add Slot
        </Button>
      </div>
    </>
  );
});

export const GridBoardSettings = React.memo(function GridBoardSettings({
  graphic: grid,
  onChange,
  halves,
}: SettingsProps<Grid>) {
  return (
    <div className="tierbinder-pair">
      <ColorField
        name="Background"
        label="Background color"
        value={grid.background}
        onChange={(background) => onChange((g) => ({ ...g, background }))}
      />
      {halves && (
        <ColorField
          name="Split Card Border"
          label="Split card border color"
          value={grid.border}
          onChange={(border) => onChange((g) => ({ ...g, border }))}
        />
      )}
    </div>
  );
});
