'use client';

import Konva from 'konva';
import Link from 'next/link';
import React from 'react';
import { flushSync } from 'react-dom';
import { Group, Layer, Rect, Stage } from 'react-konva';
import { PETREL_50, PETREL_950 } from './color';
import {
  BOARD_HEIGHT,
  SHAPES,
  shapeOf,
  boardWidth,
  CARD_CORNER_RADIUS,
  CARD_HEIGHT,
  CARD_WIDTH,
} from './canvas/size';
import {
  CARD_IMAGE_CORS,
  cardLabel,
  imageSrc,
  faceOf,
  loadImage,
  mapLimit,
  proxied,
  resolveCard,
  searchCards,
  toFace,
  toItem,
  type CardFace,
  type CardItem,
  type CardResult,
} from './cards';
import { isImageHost } from './imageHosts';
import CardTray from './canvas/CardTray';
import { drawExport } from './canvas/exportImage';
import { ARROWS, nextCard, type Direction } from './canvas/keyboard';
import {
  MAX_TRAY_CARDS,
  TRAY_GAP,
  importTrayCards,
  insertTrayCard,
  layoutTray,
  trayRowWidth,
  rowCardWidthFor,
  mapTray,
  TRAY_WIDTH,
  trayCardWidth,
  trayHeight,
  moveTrayCard,
  trayDropIndex,
  type Tray,
} from './canvas/tray';
import { currentGraphic, newDoc, parseSaved, type TierBinderDoc } from './document';
import { GRAPHIC_TYPES, typeOf, type Graphic, type GraphicKind } from './graphics';
import { DEFAULT_TIERS } from './graphics/tier-list/model';
import { DEFAULT_TOOL, selectedLast, type Placed, type Point } from './graphics/types';
import { cardNews, describeBoard, placesOf } from './boardText';
import {
  HISTORY_LIMIT,
  NO_HISTORY,
  type History,
  cardIds,
  cardsAndInk,
  toolSettings,
  toolsOnly,
} from './history';
import { FEATURED_POOLS, POOL_PREVIEW_CARDS, type Pool } from './pools';
import { useStableHandlers } from './canvas/stableHandlers';
import { parseImport } from './importText';
import { MAX_SHARED_CARDS, isShareHash, readShareHash, shareLink, sharedCards } from './share';
import { readStored, writeStored } from './storage';
import { DEFAULT_SEARCH, sortDirection as sortLabel, type SearchOptions } from './searchOptions';
import Button from './ui/Button';
import StepSlider from './ui/StepSlider';
import ClearButton, { type ClearChoice } from './ui/ClearButton';
import { holdPress } from './ui/pointer';
import SearchResults, { RESULT_SIZES, resultKey, type ResultSize } from './ui/SearchResults';
import { followOpen, toTopThen } from './ui/reveal';
import { useLinger } from './ui/useLinger';
import { useReveal } from './ui/useReveal';
import Toggle from './ui/Toggle';
import Done, { DONE_SHOWN } from './ui/Done';
import HeadingInfo from './ui/HeadingInfo';
import ColorField from './ui/ColorField';
import Dropdown, { Swatch } from './ui/Dropdown';
import RadioBar, { panelId, tabId } from './ui/RadioBar';
import SearchFilters from './ui/SearchFilters';
import Credits from './ui/Credits';
import SidebarHandle from './ui/SidebarHandle';
import styles from './Editor.module.css';
import { FOLD_CLEARANCE, readDuration } from './ui/motion';
import { keyed, useInputModality } from './ui/modality';
import { useTooltips } from './ui/tooltip';
import { launchFlights, onScreen, wholeOnScreen, type Flight } from './ui/flights';
import { titleCase, cardCount } from './text';
import { Logo, LogoMark, LOGO_HEIGHT, LOGO_MARK_WIDTH } from './ui/Logo';

const STORAGE_KEY = 'tierbinder-doc';
const SAVE_FAILED = "Couldn't Save Changes on This Device";
type WorkKind = 'export' | 'copy' | 'share' | 'link';
const DONE_WORDS: Record<WorkKind, string> = {
  export: 'Exported',
  copy: 'Image copied',
  share: 'Shared',
  link: 'Link copied',
};
const LINK_SHARED = 'Link shared';
// ms
const REVOKE_DELAY = 10_000;

const SPLIT_SWATCH = '#ffffff';

// ms, and how much longer for each line past the first, so there's time to read an import's
// list
const TOAST_DURATION = 5000;
const TOAST_LINE_DURATION = 1500;
const MAX_TOAST_PROBLEMS = 4;

// sessionStorage: a card has been in a tray
const TRAY_HINT_KEY = 'tierbinder-tray-hint-seen';

// In design pixels, but the ring and edge are never thinner on screen than `minRing` and
// `minEdge` (on-screen pixels), so a phone's small board still shows both. A light ring
// with a dark edge, so one of them shows on any board or card color (see Exceptions in
// design/hutton-design-system.md).
const OUTLINE = {
  gap: 1.5,
  ring: 2,
  edge: 1,
  radius: 5,
  minRing: 1.5,
  minEdge: 1,
  ringColor: PETREL_50,
  edgeColor: PETREL_950,
};

// Each stroke is drawn on a path centered in its own band
function outlineRings(box: { x: number; y: number; width: number; height: number }, scale: number) {
  const ringWidth = Math.max(OUTLINE.ring, OUTLINE.minRing / scale);
  const edgeWidth = Math.max(OUTLINE.edge, OUTLINE.minEdge / scale);
  const ring = (offset: number) => ({
    x: box.x - offset,
    y: box.y - offset,
    width: box.width + 2 * offset,
    height: box.height + 2 * offset,
    cornerRadius: OUTLINE.radius + offset,
  });
  return [
    {
      ...ring(OUTLINE.gap + ringWidth + edgeWidth / 2),
      stroke: OUTLINE.edgeColor,
      strokeWidth: edgeWidth,
    },
    {
      ...ring(OUTLINE.gap + ringWidth / 2),
      stroke: OUTLINE.ringColor,
      strokeWidth: ringWidth,
    },
  ];
}

// Null removes the card
function mapEveryCard(g: Graphic, change: (item: CardItem) => CardItem | null): Graphic {
  return { ...typeOf(g.kind).mapCards(g, change), tray: mapTray(g.tray, change) } as Graphic;
}

// A card added to the tray turns it on
function withTray(g: Graphic, tray: Tray | { error: string }): Placed<Graphic> {
  return 'error' in tray ? tray : ({ ...g, tray: { ...tray, enabled: true } } as Graphic);
}

const POOL_ACTIONS = {
  filter: { label: 'Filter', aria: 'filter search to this set' },
  add: { label: 'Add to Card Tray', aria: 'add to card tray' },
  remove: { label: 'Remove From Card Tray', aria: 'remove from card tray' },
} as const;

const removedMessage = (n: number) => `Removed ${cardCount(n)} From the Card Tray`;

// The row opening a flyout of the places a card can go (shown as moveLabel)
const MOVE_TO = 'Move to';
// The row for a card with only one place to go, then its index in `targets`
const MOVE_ONE = 'Move to one:';
// The card menu's id while it's the card tray's own menu, not a card's
const TRAY_MENU = 'tray';
// The card menu's id while it's the board's own menu
const BOARD_MENU = 'board';

const MENU_WIDTH = 160;

// 2^-20 of the largest scale, well under a pixel at any window size
const FIT_STEPS = 20;

// In design pixels; `room` is the workspace's width in screen pixels
function wideTrayWidth(width: number, scale: number, room: number) {
  return Math.max(width, Math.min(TRAY_WIDTH, scale > 0 ? room / scale : TRAY_WIDTH));
}

// Under b8 the board and tray take at most this share of the page's height, so a tall shape
// (9:16) or a landscape phone still has room for the sidebar
const BOARD_SHARE = 0.6;
// The share while a search is under way on a phone. Chosen by eye: about three rows of
// results, with the board still big enough to see cards land.
const SEARCH_BOARD_SHARE = 0.4;

// Hidden for now to keep the search row clear on phones
const SORT_BUTTON = false;

// space-3, as ui/anchored.ts's --edge
const EDGE = 8;

// `right` is where the flyout's right edge is when it opens on the right
function placeFlyout(flyout: HTMLElement, right: number, minLeft: number, maxRight: number) {
  // The element can outlive an opening, keeping its last side and cap
  delete flyout.dataset.side;
  flyout.style.maxWidth = '';
  const anchorWidth = (flyout.offsetParent as HTMLElement | null)?.offsetWidth ?? 0;
  const gap = flyout.offsetLeft - anchorWidth;
  const anchorLeft = right - flyout.offsetWidth - flyout.offsetLeft;
  const rightRoom = maxRight - (anchorLeft + anchorWidth + gap);
  const leftRoom = anchorLeft - gap - minLeft;
  const width = flyout.offsetWidth;
  if (width <= rightRoom) return;
  const left = width <= leftRoom || leftRoom > rightRoom;
  if (left) flyout.dataset.side = 'left';
  const room = left ? leftRoom : rightRoom;
  if (width > room) flyout.style.maxWidth = `${Math.max(0, room)}px`;
}

type ResultMenu = {
  card: CardResult;
  x: number;
  y: number;
  tile: HTMLElement;
  // The results it was opened on
  of: CardResult[];
};

// Under b8, with the sidebar folded, the one-row tray's cards are this many times full size
const FOLDED_TRAY_SCALE = 1.3;
// ...and bigger still where the board can't use the height (a Wide board, limited by the
// page's width), but never so big that fewer than this many show across the tray
const FOLDED_TRAY_VISIBLE = 3;
// ...and never wider than this on screen (CSS pixels)
const FOLDED_TRAY_MAX = 100;
// space-3
const LOGO_CLEARANCE = 8;

const SIDEBAR_SHORTCUT = () =>
  /Mac|iPhone|iPad/.test(navigator.platform) ? '\u2318\\' : 'Ctrl+\\';

// Changes this close together (ms) are one step to undo: a color dragged in the picker, a
// name typed
const HISTORY_MERGE = 400;
// Alt+arrow moves of the same card join one step: longer than a held key's first repeat
// (about 500ms on a Mac)
const NUDGE_MERGE = 800;

const UNDO_KEY = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? 'Command+Z' : 'Ctrl+Z');

// By its letter, or by its place on a layout without Latin letters (a Russian layout's ⌘Z
// gives "я")
function shortcutKey(e: KeyboardEvent) {
  const key = e.key.toLowerCase();
  return /^[a-z]$/.test(key) ? key : e.code.replace(/^Key/, '').toLowerCase();
}

function b8Query() {
  const b8 = getComputedStyle(document.documentElement).getPropertyValue('--breakpoint-b8');
  return matchMedia(`(width >= ${b8.trim()})`);
}

// The `beside` variant in globals.css is the same query
function wideQuery() {
  const breakpoint = (name: string) =>
    getComputedStyle(document.documentElement).getPropertyValue(`--breakpoint-${name}`).trim();
  return matchMedia(
    `(width >= ${breakpoint('b8')}), (width >= ${breakpoint('b6')}) and (orientation: landscape)`
  );
}

// So a reload doesn't ask again
function clearShareHash() {
  if (isShareHash(window.location.hash))
    history.replaceState(null, '', window.location.pathname + window.location.search);
}

// `try`/`finally` outside the component: the React Compiler skips a component that has one
async function withCleanup<T>(task: () => Promise<T>, cleanUp: () => void) {
  try {
    return await task();
  } finally {
    cleanUp();
  }
}

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Search Failed');

function existing(blob: Blob | null) {
  if (!blob) throw new Error('No image');
  return blob;
}

// The clipboard gets the link as a promise inside the click, since Safari refuses a write
// made after an await
async function writeLink(link: Promise<string>) {
  if (typeof ClipboardItem === 'undefined') return navigator.clipboard.writeText(await link);
  return navigator.clipboard.write([
    new ClipboardItem({
      'text/plain': link.then((text) => new Blob([text], { type: 'text/plain' })),
    }),
  ]);
}

function canShareImages() {
  try {
    return (
      matchMedia('(pointer: coarse)').matches &&
      !!navigator.canShare?.({ files: [new File([], 'board.png', { type: 'image/png' })] })
    );
  } catch {
    return false;
  }
}

function loadSaved() {
  try {
    return parseSaved(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')) ?? newDoc();
  } catch {
    return newDoc();
  }
}

const TABS = [
  { value: 'add', label: 'Add Cards', icon: 'add-card', color: 'var(--color-tier-fraud)' },
  { value: 'customize', label: 'Customize', icon: 'sliders', color: 'var(--color-tier-mid)' },
  { value: 'save', label: 'Save & Share', icon: 'share', color: 'var(--color-tier-solid)' },
] as const;
type Tab = (typeof TABS)[number]['value'];
const SIDE_FIRST = ['side', 'board'] as const;
const BOARD_FIRST = ['board', 'side'] as const;
const TAB_PREFIX = 'sidebar-tab';

const SEARCH_DELAY = 300;

// The longest a pool's cards wait (ms) for the scroll to the card tray, where the browser
// doesn't say when it's over
const SCROLL_WAIT = 800;

const RESULT_SIZE_KEY = 'tierbinder-result-size';

export default function Editor() {
  useInputModality();
  useTooltips();
  const [doc, setDoc] = React.useState<TierBinderDoc>(loadSaved);
  // For work that finishes after an await (bulk import)
  const docRef = React.useRef(doc);
  React.useEffect(() => {
    docRef.current = doc;
  });
  const graphic = currentGraphic(doc);
  const type = typeOf(graphic.kind);
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const [scale, setScale] = React.useState(1);
  const [fontFamily, setFontFamily] = React.useState('sans-serif');
  const [interfaceFont, setInterfaceFont] = React.useState('sans-serif');
  // `id` changes with the message (replaying the entrance), `n` with every showing
  // (restarting the timer). `stay` keeps work under way ("Importing…") up until the next
  // message. `undo`: offers Undo until the board changes again, 'waiting' for the change it
  // reports to be recorded, then 'armed'.
  const [toast, setToast] = React.useState<{
    message: string;
    id: number;
    n: number;
    closing: boolean;
    stay: boolean;
    undo?: 'waiting' | 'armed';
  } | null>(null);
  // A toast that offers Undo resets it, so its change starts a new step
  const lastChange = React.useRef(0);
  // By id: it holds up only that toast, so one that goes away under the pointer can't hold
  // the next
  const [heldToast, setHeldToast] = React.useState<number | null>(null);
  const toastHeld =
    toast !== null && heldToast === toast.id && toast.undo === 'armed' && !toast.closing;
  // `undo` must come with a change to the board showing, in the same update: that change
  // arms its Undo
  const showToast = (message: string, { stay = false, undo = false } = {}) => {
    if (undo) lastChange.current = 0;
    setToast((t) => ({
      message,
      id: t && t.message === message && !t.closing ? t.id : (t?.id ?? 0) + 1,
      n: (t?.n ?? 0) + 1,
      closing: false,
      stay,
      undo: undo ? 'waiting' : undefined,
    }));
  };
  // A toast waits while the tab is hidden, so one offering Undo never runs out unseen
  const [pageHidden, setPageHidden] = React.useState(false);
  React.useEffect(() => {
    const update = () => setPageHidden(document.visibilityState === 'hidden');
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  const toastShowing = toast?.n;
  const toastTime =
    toast && !toast.closing && !toast.stay
      ? TOAST_DURATION + (toast.message.split('\n').length - 1) * TOAST_LINE_DURATION
      : null;
  React.useEffect(() => {
    if (toastTime === null || toastHeld || pageHidden) return;
    const timer = setTimeout(() => setToast((t) => (t ? { ...t, closing: true } : t)), toastTime);
    return () => clearTimeout(timer);
  }, [toastShowing, toastTime, toastHeld, pageHidden]);
  React.useEffect(() => {
    if (!toast?.closing) return;
    const timer = setTimeout(() => setToast(null), FOLD_CLEARANCE);
    return () => clearTimeout(timer);
  }, [toast?.closing]);
  // Only the preview is loaded in the sidebar, so a card past it is never known to have
  // failed: it goes in the tray, as a placeholder if it can't load
  const [failedPoolCards, setFailedPoolCards] = React.useState<Set<string>>(new Set());
  const poolPreview = (pool: Pool) =>
    pool.cards.filter((card) => !failedPoolCards.has(resultKey(card))).slice(0, POOL_PREVIEW_CARDS);
  const [busy, setBusy] = React.useState(false);
  const [importText, setImportText] = React.useState('');
  const [importing, setImporting] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [searched, setSearched] = React.useState('');
  const [searchOptions, setSearchOptions] = React.useState<SearchOptions>(DEFAULT_SEARCH);
  // So a slower earlier search can't replace a later one's results
  const searchCount = React.useRef(0);
  const searchAbort = React.useRef<AbortController | null>(null);
  const searchTimer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const [searchError, setSearchError] = React.useState<string | null>(null);
  const [results, setResults] = React.useState<CardResult[]>([]);
  // A source can list an image it doesn't have. Each set of results starts afresh.
  const [unshown, setUnshown] = React.useState<{ of: CardResult[]; keys: Set<string> }>({
    of: [],
    keys: new Set(),
  });
  const brokenKeys = unshown.of === results ? unshown.keys : null;
  const shownResults = brokenKeys
    ? results.filter((card) => !brokenKeys.has(resultKey(card)))
    : results;
  // Known from the first render (the editor only renders in the browser), so the board's
  // first fit already uses the wide layout
  const [wide, setWide] = React.useState(() => wideQuery().matches);
  // Room for the card tray's two rows across the workspace. Under it, even beside the board
  // (a phone turned sideways), the tray is one swipeable row.
  const [pastB8, setPastB8] = React.useState(() => b8Query().matches);
  const rowTray = !wide || !pastB8;
  React.useEffect(() => {
    const query = b8Query();
    const update = () => setPastB8(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  // Touch screens scroll the sidebar as one even beside the board, so a short window
  // doesn't lose its height to the top bar and nav. A device's pointer doesn't change
  // during a visit.
  const [touch] = React.useState(() => matchMedia('(pointer: coarse)').matches);
  const oneScroll = !wide || touch;
  // What the last search was for, for the message when nothing it found can be shown
  const [searchedFor, setSearchedFor] = React.useState<{ query: string; sets: string[] } | null>(
    null
  );
  const noResults = searchedFor && shownResults.length === 0 ? searchedFor : null;
  const [searching, setSearching] = React.useState(false);
  const showingSkeleton = searching && !importing;
  const showingResults = shownResults.length > 0 && !importing && !searching;
  // Results, placeholders or the no-results message, which hide the pools and Advanced
  const searchShown =
    !importing &&
    (shownResults.length > 0 || noResults !== null || searching || searchError !== null);
  const sortDirection = sortLabel(searchOptions);
  const [resultSize, setResultSize] = React.useState<ResultSize>(() => {
    const saved = readStored('localStorage', RESULT_SIZE_KEY);
    return RESULT_SIZES.find((s) => s.value === saved)?.value ?? 'medium';
  });
  React.useEffect(() => {
    writeStored('localStorage', RESULT_SIZE_KEY, resultSize);
  }, [resultSize]);
  // An index in `targets`
  const [target, setTarget] = React.useState(0);
  const [tool, setTool] = React.useState(DEFAULT_TOOL);
  const traySectionRef = React.useRef<HTMLDivElement>(null);
  const importRef = React.useRef<HTMLDivElement>(null);
  // They don't offer to take their cards back out yet, so a double click doesn't send them
  // straight back
  const [flyingPools, setFlyingPools] = React.useState<ReadonlySet<string>>(new Set());
  // The ids each pool added last, so clicking it again takes back exactly those
  const [poolAdds, setPoolAdds] = React.useState<Record<string, string[]>>({});
  // Each board has its own tray
  const poolAddsKey = (pool: Pool) => `${graphic.kind} ${pool.name}`;
  const [tab, setTab] = React.useState<Tab>('add');
  // In the board's on-screen pixels. `dropped` is a search result dropped on the card, and
  // where; `flyout`, while Clear Card Tray's is open, is how many cards it clears.
  const [cardMenu, setCardMenu] = React.useState<{
    id: string;
    x: number;
    y: number;
    dropped?: { card: CardResult; point: Point };
    flyout?: number;
    flyoutRow?: string;
    // The board menu's target (a tier) under the pointer, if any
    target?: number;
  } | null>(null);
  const cardMenuRef = React.useRef<HTMLDivElement>(null);
  // A new element each time (`n`), so the same card again is read again
  const [boardNews, setBoardNews] = React.useState<{ n: number; text: string } | null>(null);
  const announce = (text: string) => setBoardNews((old) => ({ n: (old?.n ?? 0) + 1, text }));
  // In the window's pixels. `tile` is the result, for View's start and for focus to go back
  // to.
  const [resultMenu, setResultMenu] = React.useState<ResultMenu | null>(null);
  // A new set of results replaces the one the menu was opened on
  if (resultMenu && resultMenu.of !== results) setResultMenu(null);
  const { shown: shownResultMenu, closing: resultMenuClosing } = useLinger(resultMenu);
  const resultMenuRef = React.useRef<HTMLDivElement>(null);
  const resultAddToRef = React.useRef<HTMLButtonElement>(null);
  const [resultFlyout, setResultFlyout] = React.useState(false);
  const { shown: shownFlyout, closing: flyoutClosing } = useLinger(resultFlyout || null);
  // Measured from layout sizes (offsetWidth and the like), since the menu and flyout open
  // stretching from a scale
  React.useLayoutEffect(() => {
    const menu = resultMenuRef.current;
    if (!menu || !shownResultMenu) return;
    const left = Math.min(shownResultMenu.x, window.innerWidth - EDGE - menu.offsetWidth);
    const top =
      shownResultMenu.y + menu.offsetHeight > window.innerHeight - EDGE
        ? shownResultMenu.y - menu.offsetHeight
        : shownResultMenu.y;
    menu.style.left = `${Math.max(EDGE, left)}px`;
    menu.style.top = `${Math.max(EDGE, top)}px`;
  }, [shownResultMenu]);
  React.useLayoutEffect(() => {
    const menu = resultMenuRef.current;
    const flyout = menu?.querySelector<HTMLElement>('[data-flyout]');
    const row = flyout?.parentElement;
    if (!menu || !flyout || !row || !resultFlyout) return;
    flyout.style.translate = '';
    const menuLeft = parseFloat(menu.style.left) || 0;
    const menuTop = parseFloat(menu.style.top) || 0;
    const right =
      menuLeft + menu.clientLeft + row.offsetLeft + flyout.offsetLeft + flyout.offsetWidth;
    placeFlyout(flyout, right, EDGE, window.innerWidth - EDGE);
    const bottom =
      menuTop + menu.clientTop + row.offsetTop + flyout.offsetTop + flyout.offsetHeight;
    const over = bottom - (window.innerHeight - EDGE);
    if (over > 0) flyout.style.translate = `0 ${-over}px`;
  }, [resultFlyout]);
  React.useEffect(() => {
    if (!resultMenu) return;
    resultMenuRef.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus();
    const close = () => setResultMenu(null);
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && resultMenuRef.current?.contains(e.target))) close();
    };
    const onKey = (e: KeyboardEvent) => {
      // The page's Delete and Backspace (removing the selected card) don't reach the board
      // from here
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.stopImmediatePropagation();
        return;
      }
      if (e.key !== 'Escape' && e.key !== 'Tab') return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape' && document.activeElement?.closest('[data-flyout]')) {
        setResultFlyout(false);
        resultAddToRef.current?.focus();
        return;
      }
      // A menu isn't a stop in the page's tab order, so Tab closes it too
      e.preventDefault();
      close();
      resultMenu.tile.focus();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', close, true);
    };
  }, [resultMenu]);
  const { shown: shownMenu, closing: menuClosing, drop: dropMenu } = useLinger(cardMenu);
  // Only in the menu it opened in: a new menu starts without it
  const menuKey = (m: { id: string; x: number; y: number }) => `${m.id} ${m.x} ${m.y}`;
  const trayFlyout = cardMenu?.flyout ?? null;
  const [shownTrayFlyoutState, setShownTrayFlyout] = React.useState<{
    menu: string;
    n: number;
    row?: string;
  } | null>(null);
  if (
    cardMenu &&
    trayFlyout !== null &&
    (trayFlyout !== shownTrayFlyoutState?.n ||
      shownTrayFlyoutState.menu !== menuKey(cardMenu) ||
      shownTrayFlyoutState.row !== cardMenu.flyoutRow)
  ) {
    setShownTrayFlyout({ menu: menuKey(cardMenu), n: trayFlyout, row: cardMenu.flyoutRow });
  }
  const shownTrayFlyout =
    shownTrayFlyoutState && shownMenu && shownTrayFlyoutState.menu === menuKey(shownMenu)
      ? shownTrayFlyoutState.n
      : null;
  const shownFlyoutRow = shownTrayFlyout !== null ? shownTrayFlyoutState?.row : undefined;
  const trayFlyoutClosing = shownTrayFlyout !== null && trayFlyout === null;
  React.useEffect(() => {
    if (!trayFlyoutClosing) return;
    const timer = setTimeout(() => setShownTrayFlyout(null), FOLD_CLEARANCE);
    return () => clearTimeout(timer);
  }, [trayFlyoutClosing]);
  const trayFlyoutRowRef = React.useRef<HTMLButtonElement>(null);
  // Set further down, where the board's size is
  const [shiftedMenu, setShiftedMenu] = React.useState<{ key: string; left: number } | null>(null);
  // Measured from layout sizes, from the board's box, since the menu opens stretching from
  // a scale. The flyout's own offset includes its gap.
  React.useLayoutEffect(() => {
    const menu = cardMenuRef.current;
    const row = trayFlyoutRowRef.current;
    const anchor = row?.parentElement;
    const flyout = anchor?.querySelector<HTMLElement>('[data-flyout]');
    const box = boardBoxRef.current;
    if (!menu || !anchor || !flyout || !box || trayFlyout === null) return;
    flyout.style.translate = '';
    const right =
      box.getBoundingClientRect().left +
      menu.offsetLeft +
      menu.clientLeft +
      anchor.offsetLeft +
      flyout.offsetLeft +
      flyout.offsetWidth;
    // Beside the sidebar the workspace scrolls, cutting off what passes its edges; under b8
    // it doesn't, and only the window counts
    const room = wide ? workspaceRef.current?.getBoundingClientRect() : undefined;
    const maxRight = Math.min(window.innerWidth, room?.right ?? Infinity) - EDGE;
    const maxBottom = Math.min(window.innerHeight, room?.bottom ?? Infinity) - EDGE;
    placeFlyout(flyout, right, (room?.left ?? 0) + EDGE, maxRight);
    // Move to's flyout can be long, from a row that isn't the menu's last: it moves up to
    // end above the foot, but not past the window's top
    const bottom =
      box.getBoundingClientRect().top +
      menu.offsetTop +
      menu.clientTop +
      anchor.offsetTop +
      flyout.offsetTop +
      flyout.offsetHeight;
    const over = Math.min(bottom - maxBottom, bottom - flyout.offsetHeight - EDGE);
    if (over > 0) flyout.style.translate = `0 ${-over}px`;
    // Placed again when the menu moves while it's open (its rows changing width)
  }, [trayFlyout, wide, shiftedMenu?.left]);
  // Under b8 the board's foot can be near the middle of the window, and a menu reaching
  // past the page would scroll it. Measured from layout sizes, since it opens stretching
  // from a scale.
  const [raisedMenu, setRaisedMenu] = React.useState<{ key: string; top: number } | null>(null);
  React.useLayoutEffect(() => {
    const menu = cardMenuRef.current;
    const box = boardBoxRef.current;
    if (!menu || !box || !shownMenu || menu.style.bottom) return;
    const boxTop = box.getBoundingClientRect().top;
    const over = boxTop + shownMenu.y + menu.offsetHeight - (window.innerHeight - EDGE);
    if (over <= 0) return;
    const top = Math.max(EDGE - boxTop, shownMenu.y - over);
    setRaisedMenu({ key: menuKey(shownMenu), top });
  }, [shownMenu]);
  // Closing with focus in the menu would lose it: the board takes it
  const openMenuKey = cardMenu && menuKey(cardMenu);
  React.useEffect(() => {
    if (!openMenuKey) return;
    const menu = cardMenuRef.current;
    const board = boardBoxRef.current;
    menu?.querySelector<HTMLElement>('[role=menuitem]')?.focus({ preventScroll: true });
    return () => {
      if (menu?.contains(document.activeElement)) board?.focus({ preventScroll: true });
    };
  }, [openMenuKey]);
  // The next result clicked replaces this face, or becomes the bottom half, making it a
  // split card
  const [picking, setPicking] = React.useState<{ id: string; part: 'top' | 'bottom' } | null>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [settingsFocus, setSettingsFocus] = React.useState<{ key: string; n: number } | null>(null);

  const stageRef = React.useRef<Konva.Stage | null>(null);
  const workspaceRef = React.useRef<HTMLDivElement>(null);
  // Under b8, the board's height is a share of the page's (BOARD_SHARE)
  const pageRef = React.useRef<HTMLDivElement>(null);
  // The default width fits the main nav with every label showing, measured so it follows
  // the labels and the font; a width the user dragged still wins
  const sideColumnRef = React.useRef<HTMLDivElement>(null);
  const fitSidebarToNav = React.useCallback((navWidth: number) => {
    // And the hide button beside it, after the header's gap
    sideColumnRef.current?.style.setProperty(
      '--tb-sidebar-default',
      `calc(${navWidth}px + var(--spacing-2) + var(--tb-control-height) + 2 * var(--spacing-3) + var(--tb-line-width))`
    );
  }, []);
  const boardRef = React.useRef<HTMLDivElement>(null);
  const boardBoxRef = React.useRef<HTMLDivElement>(null);
  // Konva moves a dragged card itself, without React, so the outline is moved the same way
  // to stay on it (cards carry their item's id)
  const outlineRef = React.useRef<Konva.Group>(null);
  const moveOutline = (e: Konva.KonvaEventObject<DragEvent>) => {
    const card = e.target;
    if (card.name() !== 'card' || card.id() !== selectedId) return;
    // On the stage, not in its parent: the card tray's cards are in a group under the
    // board. The size changes as it's dragged between the tray and the board.
    const stage = card.getStage();
    if (!stage) return;
    const box = card.getClientRect({ relativeTo: stage, skipStroke: true });
    const rings = outlineRings(box, scale);
    outlineRef.current?.getChildren().forEach((node, i) => node.setAttrs(rings[i]));
  };
  // Crossing b8 moves the sidebar column or the workspace in the page, and a moved element
  // loses its open popups (closed here, as a press outside them does), focus (put back) and
  // scroll positions (read again)
  const lastFocus = React.useRef<Element | null>(null);
  React.useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      lastFocus.current = e.target instanceof Element ? e.target : null;
    };
    window.addEventListener('focusin', onFocus);
    return () => window.removeEventListener('focusin', onFocus);
  }, []);
  const laidOutWide = React.useRef(wide);
  React.useLayoutEffect(() => {
    if (laidOutWide.current === wide) return;
    laidOutWide.current = wide;
    boardBoxRef.current?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const focused = lastFocus.current;
    if (document.activeElement === document.body && focused instanceof HTMLElement) {
      if (focused.isConnected) focused.focus({ preventScroll: true });
    }
    pageRef.current
      ?.querySelectorAll('[role=tabpanel], [data-results]')
      .forEach((el) => el.dispatchEvent(new Event('scroll')));
  }, [wide]);
  // From b8 up only. Not saved: a reload, or a narrower window, shows it.
  const [sidebarHidden, setSidebarHidden] = React.useState(false);
  // Under b8 only. Not saved.
  const [sidebarFolded, setSidebarFolded] = React.useState(false);
  const sideRef = React.useRef<HTMLElement>(null);
  const sideHeadRef = React.useRef<HTMLDivElement>(null);
  // 0 open to 1 folded. Only once it's all the way down does the bar swap the nav for the
  // logo (`folded`); opening swaps them back first.
  const foldReveal = useReveal(sidebarFolded && !wide, wide);
  const fold = wide ? 0 : foldReveal.value;
  const folded = fold === 1;
  // Presentation mode: the sidebar folded on a phone, the board taking the page. The card
  // menu keeps only what doesn't need the sidebar.
  const presenting = sidebarFolded && !wide;
  // Entering or leaving it changes a card's menu, so an open menu closes
  const [wasPresenting, setWasPresenting] = React.useState(presenting);
  if (wasPresenting !== presenting) {
    setWasPresenting(presenting);
    if (cardMenu) setCardMenu(null);
  }
  // Search mode on a phone gives the board less of the page. It starts with typing or once
  // a search shows, not on focusing the field (double clicking a tier does that), and lasts
  // while presses and focus stay in the search's section, so clearing one search and typing
  // the next doesn't bounce the board. Presses count as well as focus, since Safari doesn't
  // focus a button that's pressed.
  const [searchEngaged, setSearchEngaged] = React.useState(false);
  const searchSectionRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (wide) return;
    const engage = (e: Event) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target || target.closest(`.${styles.foldButton}`)) return;
      if (!searchSectionRef.current?.contains(target)) setSearchEngaged(false);
    };
    document.addEventListener('pointerdown', engage, true);
    document.addEventListener('focusin', engage, true);
    return () => {
      document.removeEventListener('pointerdown', engage, true);
      document.removeEventListener('focusin', engage, true);
    };
  }, [wide]);
  if (searchShown && !searchEngaged && !wide) setSearchEngaged(true);
  const searchOn = !wide && tab === 'add' && (searchShown || searchEngaged);
  // Held while the sidebar folds, is folded or opens, so opening again comes back to the
  // same layout rather than jumping once the slide ends
  const [searchHeld, setSearchHeld] = React.useState(searchOn);
  if (!sidebarFolded && fold === 0 && searchHeld !== searchOn) setSearchHeld(searchOn);
  const searchRoom = useReveal(searchHeld, wide);
  const searchMode = wide ? 0 : searchRoom.value;
  const topRise = Math.max(fold, searchMode);
  const [foldHeights, setFoldHeights] = React.useState({ open: 0, bar: 0, shift: 0 });
  const foldSidebar = () => {
    const side = sideRef.current;
    const head = sideHeadRef.current;
    // Only from fully open: a reverse mid-slide keeps the last measure, not the height it's
    // passing through
    if (!sidebarFolded && fold === 0 && side && head) {
      // Under b8 it scrolls as one: the nav must be in sight
      side.scrollTo({ top: 0 });
      const style = getComputedStyle(head);
      // The bar's own row, not the nav it replaces, which is taller, so the slide ends at
      // the bar's height instead of popping down to it
      const button = head.querySelector<HTMLElement>(`.${styles.foldButton}`);
      const row = Math.max(LOGO_HEIGHT, button?.offsetHeight ?? 0);
      // The button rises by half the difference as it folds, so it's already where the
      // bar's row centers it at the end
      const navRow =
        head.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      setFoldHeights({
        shift: Math.max(0, (navRow - row) / 2),
        open: side.offsetHeight,
        // scroll-margin-bottom holds the bar's padding below, which resolves the safe
        // area's inset to pixels
        bar:
          parseFloat(style.paddingTop) +
          row +
          parseFloat(style.scrollMarginBottom) +
          (side.offsetHeight - side.clientHeight),
      });
    }
    setSidebarFolded((f) => !f);
  };
  const foldingSideHeight =
    fold > 0 && !folded ? foldHeights.open + (foldHeights.bar - foldHeights.open) * fold : null;
  // Each tab keeps its own scroll, so its own flag. Only where the panels scroll on their
  // own: elsewhere the whole sidebar does (onSideScroll).
  const [scrolledTabs, setScrolledTabs] = React.useState<Partial<Record<Tab, boolean>>>({});
  const panelScrolled = !oneScroll && !!scrolledTabs[tab];
  const onPanelScroll = (panelTab: Tab) => (e: React.UIEvent<HTMLElement>) => {
    const scrolled = e.currentTarget.scrollTop > 0;
    setScrolledTabs((t) => (t[panelTab] === scrolled ? t : { ...t, [panelTab]: scrolled }));
  };
  // Whether the row under the pinned search (Sets, Add to) has gone wholly under it, where
  // the sidebar scrolls as one
  const [searchStuck, setSearchStuck] = React.useState(false);
  const onSideScroll = (e: React.UIEvent<HTMLElement>) => {
    if (!oneScroll) return;
    const side = e.currentTarget;
    const stuck = tab === 'add' && searchShown && side.scrollTop >= stuckAt(side);
    setSearchStuck((was) => (was === stuck ? was : stuck));
  };
  // How far the sidebar scrolls before that happens: the row's foot, in the sidebar's
  // content, less the pinned search's
  const stuckAt = (side: HTMLElement) => {
    const form = searchInputRef.current?.form;
    const row = form?.nextElementSibling;
    if (!form || !row) return Infinity;
    // From inside the sidebar's border, where the pinned search's `top` is measured
    const rowFoot =
      row.getBoundingClientRect().bottom - side.getBoundingClientRect().top - side.clientTop;
    const pinnedFoot = form.offsetHeight + parseFloat(getComputedStyle(form).top);
    return side.scrollTop + rowFoot - pinnedFoot;
  };
  const pinnedTarget = oneScroll && tab === 'add' && searchShown && searchStuck;
  // The results can change without a scroll (a new search, results arriving, the tab coming
  // back)
  React.useEffect(() => {
    if (oneScroll) sideRef.current?.dispatchEvent(new Event('scroll'));
  }, [oneScroll, wide, tab, searchShown, results]);
  const [foldedTab, setFoldedTab] = React.useState(tab);
  if (foldedTab !== tab) {
    setFoldedTab(tab);
    setSidebarFolded(false);
  }
  // The tabs share one scroll there, so a tab picked starts at its top
  React.useLayoutEffect(() => {
    if (oneScroll) sideRef.current?.scrollTo({ top: 0 });
  }, [tab, wide, oneScroll]);
  const showSidebarRef = React.useRef<HTMLButtonElement>(null);
  const sidebarCollapsed = wide && sidebarHidden;
  // The binder that shows while the sidebar is hidden: `data-settled` once the slide is
  // over, `data-size` only when it clears the board
  const floatingLogoRef = React.useRef<HTMLButtonElement>(null);
  const [logoMounted, setLogoMounted] = React.useState(false);
  if (sidebarCollapsed && !logoMounted) setLogoMounted(true);
  const logoLeaving = logoMounted && !sidebarCollapsed;
  React.useEffect(() => {
    if (!logoLeaving) return;
    const timer = setTimeout(() => setLogoMounted(false), readDuration('--duration-fade'));
    return () => clearTimeout(timer);
  }, [logoLeaving]);
  React.useEffect(() => {
    const logo = floatingLogoRef.current;
    if (!sidebarCollapsed || !logo) return;
    // None under reduced motion, or from the keyboard, where the sidebar goes at once
    const slide =
      matchMedia('(prefers-reduced-motion: reduce)').matches || keyed()
        ? 0
        : readDuration('--duration-move');
    const timer = setTimeout(() => logo.toggleAttribute('data-settled', true), slide);
    return () => {
      clearTimeout(timer);
      logo.toggleAttribute('data-settled', false);
    };
  }, [sidebarCollapsed]);
  // html and body don't scroll, but iOS Safari scrolls the window anyway to show a field
  // under its keyboard, and can leave it scrolled once the keyboard closes: the page
  // shifted up, with an empty strip under it
  React.useEffect(() => {
    const viewport = window.visualViewport;
    let frame = 0;
    const settle = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement?.matches(
          'input:not([type=checkbox], [type=radio]), textarea, [contenteditable]:not([contenteditable=false])'
        );
        // The visual viewport is the window's height again once the keyboard has closed,
        // give or take the pixel its fractional height rounds off. Never while zoomed in,
        // where panning moves the window too.
        const keyboard = viewport && window.innerHeight - viewport.height > 1;
        const zoomed = viewport && viewport.scale > 1;
        if (field || keyboard || zoomed || !(window.scrollX || window.scrollY)) return;
        window.scrollTo(0, 0);
      });
    };
    window.addEventListener('focusout', settle);
    viewport?.addEventListener('resize', settle);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('focusout', settle);
      viewport?.removeEventListener('resize', settle);
    };
  }, []);
  React.useEffect(() => {
    const query = wideQuery();
    const update = () => {
      setWide(query.matches);
      if (!query.matches) setSidebarHidden(false);
      else setSidebarFolded(false);
    };
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const hideSidebarRef = React.useRef<HTMLButtonElement>(null);
  // Hiding the foot with focus inside (a tab switched from the keyboard) would drop focus
  // to the page, so it goes to the main nav's tab
  const footRef = React.useRef<HTMLElement>(null);
  const footHidden = tab !== 'save';
  React.useLayoutEffect(() => {
    const foot = footRef.current;
    if (!footHidden || !foot?.contains(document.activeElement)) return;
    foot.closest('aside')?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus();
  }, [footHidden]);
  const toggleSidebar = React.useCallback(() => {
    if (sidebarHidden) {
      // The show button goes as the sidebar comes back, so focus on it moves to the hide
      // button
      const fromShowButton = document.activeElement === showSidebarRef.current;
      flushSync(() => setSidebarHidden(false));
      if (fromShowButton) hideSidebarRef.current?.focus({ preventScroll: true });
    } else {
      // Focus in the sidebar would be lost with it: the board takes it
      if (sideColumnRef.current?.contains(document.activeElement)) {
        boardBoxRef.current?.focus({ preventScroll: true });
      }
      // Closes open dropdowns and popups, as a press outside them does. On the board, so
      // the selected card stays selected.
      boardBoxRef.current?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      setSidebarHidden(true);
    }
  }, [sidebarHidden]);
  React.useEffect(() => {
    if (!wide) return;
    const onKey = (e: KeyboardEvent) => {
      // By the key's place, so it works on keyboards where \ takes another key
      if (e.code !== 'Backslash' || !(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      e.preventDefault();
      if (!e.repeat) toggleSidebar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wide, toggleSidebar]);
  // Its top edge sits TRAY_GAP on-screen pixels below the board, whatever the scale
  const trayShown = graphic.tray.enabled;
  // Design pixels
  const width = boardWidth(graphic.shape);
  // The board is centered over a wider card tray, and the stage is shifted by that, so the
  // board's own left edge stays x = 0 for everything laid out on it. A tray still sliding
  // away is drawn, but takes no presses and isn't in `placements`.
  const trayReveal = useReveal(trayShown, graphic.kind);
  const trayOpen = trayReveal.value;
  const trayDrawn = trayShown || trayOpen > 0;
  // The first or last part of the slide
  const [fadeShare] = React.useState(
    () => readDuration('--duration-fade') / (readDuration('--duration-move') || 1)
  );
  const trayOpacity = Math.min(1, trayOpen / (fadeShare || 1));
  // As wide as the workspace at the board's scale, so a narrow board isn't drawn smaller to
  // fit a wider tray under it. The image's tray is always the board's width.
  const [trayRoom, setTrayRoom] = React.useState(0);
  const shownTrayWidth = rowTray
    ? Math.max(width, scale > 0 ? trayRoom / scale : 0)
    : wideTrayWidth(width, scale, trayRoom);
  const stageWidth = width + (Math.max(shownTrayWidth, width) - width) * trayOpen;
  const boardLeft = (stageWidth - width) / 2;
  // Centered on the stage also while the stage widens to it, so it opens from the middle,
  // not wiped in from the left
  const trayLeft = -boardLeft - (Math.max(shownTrayWidth, width) - stageWidth) / 2;
  // A menu wider than MENU_WIDTH moves left to end inside the board's right edge
  const boardRoom = stageWidth * scale;
  React.useLayoutEffect(() => {
    const menu = cardMenuRef.current;
    if (!menu || !shownMenu) return;
    const key = menuKey(shownMenu);
    const measure = () => {
      const left = Math.max(0, Math.min(shownMenu.x, boardRoom - menu.offsetWidth));
      setShiftedMenu((m) => (m?.key === key && m.left === left ? m : { key, left }));
    };
    measure();
    // Its rows don't wrap, so a change of width is a change of rows
    const menuResize = new ResizeObserver(measure);
    menuResize.observe(menu);
    return () => menuResize.disconnect();
  }, [shownMenu, boardRoom]);
  const trayTop = BOARD_HEIGHT + TRAY_GAP / (scale || 1);
  const [includeTray, setIncludeTray] = React.useState(false);
  // Desktops may have a share sheet too, but a file is what's expected there. Neither
  // changes during a visit.
  const [shareSheet] = React.useState(canShareImages);
  // For the tab's session, so a reload keeps it hidden
  const [trayHintSeen, setTrayHintSeen] = React.useState(
    () => readStored('sessionStorage', TRAY_HINT_KEY) === '1'
  );
  if (!trayHintSeen && graphic.tray.items.length > 0) setTrayHintSeen(true);
  React.useEffect(() => {
    if (trayHintSeen) writeStored('sessionStorage', TRAY_HINT_KEY, '1');
  }, [trayHintSeen]);
  const exportTray = trayShown && includeTray;
  // Under b8 the tray on screen is one row, scrolled sideways: trayPan in design pixels,
  // within what the row overhangs. trayFill is the card width that fills the height the
  // board leaves while the sidebar is folded, from the fit.
  const [trayFill, setTrayFill] = React.useState(0);
  const foldedTrayCard = Math.max(
    CARD_WIDTH,
    Math.min(Math.max(CARD_WIDTH * FOLDED_TRAY_SCALE, trayFill), FOLDED_TRAY_MAX / (scale || 1))
  );
  const oneRowTray = rowTray ? CARD_WIDTH + (foldedTrayCard - CARD_WIDTH) * fold : false;
  const trayCount = graphic.tray.items.length;
  const maxTrayPan = oneRowTray
    ? Math.max(0, trayRowWidth(trayCount, oneRowTray) - shownTrayWidth)
    : 0;
  const [trayPanAsked, setTrayPan] = React.useState(0);
  const trayPan = Math.min(trayPanAsked, maxTrayPan);
  // So a card added at the end lands where it can be seen
  const lastTrayId = graphic.tray.items.at(-1)?.id;
  // On the same board: switching boards starts at the row's start
  const [trayEnd, setTrayEnd] = React.useState({
    kind: graphic.kind,
    count: trayCount,
    last: lastTrayId,
  });
  if (trayEnd.kind !== graphic.kind || trayEnd.count !== trayCount || trayEnd.last !== lastTrayId) {
    setTrayEnd({ kind: graphic.kind, count: trayCount, last: lastTrayId });
    if (trayEnd.kind !== graphic.kind) setTrayPan(0);
    else if (trayCount > trayEnd.count && lastTrayId !== trayEnd.last) setTrayPan(maxTrayPan);
  }
  // So a pan asked past the row's end (or a row that shrank) doesn't snap a later insert to
  // the end
  if (trayPanAsked > maxTrayPan) setTrayPan(maxTrayPan);
  const shownTrayHeight = trayDrawn
    ? trayHeight(trayCount, shownTrayWidth, oneRowTray) * trayOpen
    : 0;
  // At the size a new card there would be
  const boardCardWidth = type.cardWidth?.(graphic) ?? CARD_WIDTH;
  // A full tray won't take it, so it keeps the board's size
  const cardDragWidth = (center: Point) =>
    trayShown && center.y > BOARD_HEIGHT && graphic.tray.items.length < MAX_TRAY_CARDS
      ? trayCardWidth(graphic.tray.items.length + 1, shownTrayWidth, oneRowTray)
      : boardCardWidth;

  const boardPlacements = type.layout(graphic);
  const trayPlacements = trayShown
    ? layoutTray(graphic.tray, shownTrayWidth, oneRowTray).map((p) => ({
        ...p,
        x: p.x + trayLeft - trayPan,
        y: p.y + trayTop,
      }))
    : [];

  const placements = [...boardPlacements, ...trayPlacements];

  // Where each lands is read every frame, from the latest render, so it follows the board
  // as it rescales or the page scrolls
  const [arriving, setArriving] = React.useState<ReadonlySet<string>>(new Set());
  const landingRef = React.useRef({ placements, scale, boardLeft });
  // The board's scale and the tray's spots aren't yet where they settle
  const trayRevealingRef = React.useRef(false);
  // Before the browser's next frame, so the flights' first frame sees the cards just added
  React.useLayoutEffect(() => {
    landingRef.current = { placements, scale, boardLeft };
    trayRevealingRef.current = trayShown && trayOpen < 1;
  });
  const stopFlights = React.useRef(new Set<() => void>());
  React.useEffect(() => {
    const stops = stopFlights.current;
    return () => stops.forEach((stop) => stop());
  }, []);
  const landing = () => {
    const board = stageRef.current?.container().getBoundingClientRect();
    const { placements: places, scale: s, boardLeft: left } = landingRef.current;
    return (id: string) => {
      const place = places.find((p) => p.item.id === id);
      if (!board || !place) return null;
      return {
        left: board.left + (left + place.x) * s,
        top: board.top + place.y * s,
        width: place.width * s,
        height: place.height * s,
        radius: ((CARD_CORNER_RADIUS * place.width) / CARD_WIDTH) * s,
      };
    };
  };

  // A board card's `id`, or for a search result where it grows from (`from`: its
  // thumbnail's center and height on screen) and where focus goes back to
  const [viewing, setViewing] = React.useState<{
    id?: string;
    faces: CardFace[];
    from?: { x: number; y: number; height: number };
    returnTo?: HTMLElement | null;
  } | null>(null);
  const { shown: shownView, closing: viewClosing } = useLinger(viewing);
  // Moving focus to the view has it announced; closing puts it back on the board, since the
  // menu it was opened from has closed
  const viewerRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!viewing) return;
    const back = viewing.returnTo ?? boardBoxRef.current;
    viewerRef.current?.focus({ preventScroll: true });
    return () => back?.focus({ preventScroll: true });
  }, [viewing]);
  React.useEffect(() => {
    if (!viewing) return;
    const close = () => setViewing(null);
    // It's modal: keys stop here, so the page's shortcuts (Delete removing the viewed card)
    // don't reach the board behind it, and Tab stays on it
    const onKey = (e: KeyboardEvent) => {
      e.stopImmediatePropagation();
      if (e.key === 'Tab') e.preventDefault();
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [viewing]);
  // The transform (--from) that puts the cards where they grow from, measured without that
  // transform
  const viewRef = React.useRef<HTMLDivElement>(null);
  const grownView = React.useRef<typeof shownView>(null);
  const viewedPlace = placements.find((p) => p.item.id === shownView?.id);
  const viewedFrom = shownView?.from;
  // By value: placements can be new objects with the same place
  const viewedX = viewedPlace?.x;
  const viewedY = viewedPlace?.y;
  const viewedWidth = viewedPlace?.width;
  const viewedHeight = viewedPlace?.height;
  React.useLayoutEffect(() => {
    const cards = viewRef.current;
    const stage = stageRef.current;
    if (!cards || !stage) return;
    let origin = viewedFrom;
    if (
      viewedX !== undefined &&
      viewedY !== undefined &&
      viewedWidth !== undefined &&
      viewedHeight !== undefined
    ) {
      const board = stage.container().getBoundingClientRect();
      origin = {
        x: board.left + (boardLeft + viewedX + viewedWidth / 2) * scale,
        y: board.top + (viewedY + viewedHeight / 2) * scale,
        height: viewedHeight * scale,
      };
    }
    if (!origin) return;
    const dx = origin.x - (cards.offsetLeft + cards.offsetWidth / 2);
    const dy = origin.y - (cards.offsetTop + cards.offsetHeight / 2);
    const shrink = origin.height / cards.offsetHeight;
    cards.style.setProperty('--from', `translate(${dx}px, ${dy}px) scale(${shrink})`);
    // Put at --from with no transition, then let go, for the transition (Editor.module.css)
    // to grow it. Once per view, not as the board moves.
    if (!viewClosing && grownView.current !== shownView) {
      grownView.current = shownView;
      cards.style.transition = 'none';
      cards.style.transform = 'var(--from)';
      void cards.offsetWidth;
      cards.style.transition = '';
      cards.style.transform = '';
    }
  }, [
    viewedX,
    viewedY,
    viewedWidth,
    viewedHeight,
    viewedFrom,
    viewClosing,
    shownView,
    boardLeft,
    scale,
  ]);
  const boardTargets = type.targets(graphic);
  // Always a choice, even while it's off: adding a card turns it on
  const targets = [
    ...boardTargets,
    { name: 'Card Tray', color: graphic.tray.color, outlined: true },
  ];
  // A new tier list's colors on a board without them
  const targetColors = boardTargets.flatMap((t) => (t.color ? [t.color] : []));
  const tickColors = targetColors.length ? targetColors : DEFAULT_TIERS.map(([, color]) => color);
  const targetIndex = Math.min(target, targets.length - 1);
  // The Add to choice follows its target's id to its new place as the others come and go,
  // takes the one now in its place if it's gone, and the card tray stays the card tray
  const targetIds = boardTargets.map((t) => t.id ?? '');
  const targetIdsKey = targetIds.join(' ');
  const lastTargetIds = React.useRef(targetIds);
  const followTarget = React.useEffectEvent(() => {
    const before = lastTargetIds.current;
    lastTargetIds.current = targetIds;
    if (target >= before.length) {
      setTarget(targetIds.length);
      return;
    }
    const at = before[target] ? targetIds.indexOf(before[target]) : -1;
    setTarget(at >= 0 ? at : Math.min(target, targetIds.length - 1));
  });
  React.useEffect(() => followTarget(), [targetIdsKey]);

  const setGraphic = React.useCallback(
    (change: (graphic: Graphic) => Graphic) =>
      setDoc((d) => ({ ...d, graphics: { ...d.graphics, [d.kind]: change(currentGraphic(d)) } })),
    []
  );

  // Taken from every change to the board, so nothing has to remember to record. Each board
  // type keeps its own; switching types isn't a step. Kept for the visit only.
  const historyRef = React.useRef<Partial<Record<GraphicKind, History>>>({});
  // The card the change being recorded moved from the keyboard (set just before it), and
  // the last one, with when
  const nudgeRef = React.useRef<string | null>(null);
  const lastNudge = React.useRef<{ id: string; at: number } | null>(null);
  const lastDoc = React.useRef(doc);
  // The change undo or redo itself makes, which isn't recorded
  const restoring = React.useRef<Graphic | null>(null);
  React.useEffect(() => {
    const before = lastDoc.current.graphics[doc.kind];
    const now = doc.graphics[doc.kind];
    const sameKind = lastDoc.current.kind === doc.kind;
    lastDoc.current = doc;
    if (!sameKind) {
      // A change on the board switched to is a step of its own, and a toast's Undo was for
      // the other board
      lastChange.current = 0;
      setToast((t) => (t?.undo ? { ...t, undo: undefined } : t));
      return;
    }
    if (!before || !now || before === now || toolsOnly(before, now)) return;
    // A card can go without the editor taking it: a removed tier's that didn't fit in the
    // card tray
    const ids = cardIds(now);
    setSelectedId((id) => (id && ids.has(id) ? id : null));
    setPicking((p) => (p && ids.has(p.id) ? p : null));
    // A toast's Undo is for the change it reports: any later one takes the button away
    setToast((t) =>
      t?.undo === 'waiting' && restoring.current !== now
        ? { ...t, undo: 'armed' }
        : t?.undo
          ? { ...t, undo: undefined }
          : t
    );
    if (restoring.current === now) {
      restoring.current = null;
      // A move after an undo or redo is a step of its own
      lastNudge.current = null;
      return;
    }
    const at = performance.now();
    const h0 = historyRef.current[doc.kind] ?? NO_HISTORY;
    // The same step, so holding a key doesn't fill the history
    const nudged = nudgeRef.current;
    nudgeRef.current = null;
    const lastNudged = lastNudge.current;
    lastNudge.current = nudged ? { id: nudged, at } : null;
    if (
      nudged &&
      lastNudged?.id === nudged &&
      at - lastNudged.at < NUDGE_MERGE &&
      h0.past.length &&
      !h0.future.length
    ) {
      lastChange.current = 0;
      return;
    }
    // Only settings changes merge, and only into a step of settings changes
    const settingsOnly = cardsAndInk(before) === cardsAndInk(now);
    const merge = settingsOnly && at - lastChange.current < HISTORY_MERGE;
    lastChange.current = settingsOnly ? at : 0;
    const h = historyRef.current[doc.kind] ?? NO_HISTORY;
    // Undo and redo always start a new step, so there's nothing to redo here
    if (merge && h.past.length) return;
    const past = [...h.past, before].slice(-HISTORY_LIMIT);
    historyRef.current = { ...historyRef.current, [doc.kind]: { past, future: [] } };
  }, [doc]);

  const stepHistory = React.useCallback((back: boolean) => {
    const d = lastDoc.current;
    const h = historyRef.current[d.kind] ?? NO_HISTORY;
    const now = currentGraphic(d);
    const step = back ? h.past.at(-1) : h.future[0];
    if (!step) return;
    const next = { ...step, ...toolSettings(now) } as Graphic;
    historyRef.current = {
      ...historyRef.current,
      [d.kind]: back
        ? { past: h.past.slice(0, -1), future: [now, ...h.future] }
        : { past: [...h.past, now], future: h.future.slice(1) },
    };
    // The next change is a step of its own
    lastChange.current = 0;
    restoring.current = next;
    setDoc((doc) => ({ ...doc, graphics: { ...doc.graphics, [doc.kind]: next } }));
    const ids = cardIds(next);
    setSelectedId((id) => (id && ids.has(id) ? id : null));
    setCardMenu(null);
    setPicking((p) => (p && ids.has(p.id) ? p : null));
  }, []);

  // A text field keeps its own undo
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      const key = shortcutKey(e);
      // Y only with Ctrl: ⌘Y is the browser's History on a Mac
      if (key !== 'z' && !(key === 'y' && e.ctrlKey)) return;
      e.preventDefault();
      stepHistory(key === 'z' && !e.shiftKey);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stepHistory]);

  function showBoard(kind: GraphicKind) {
    setDoc((d) =>
      d.graphics[kind]
        ? { ...d, kind }
        : { ...d, kind, graphics: { ...d.graphics, [kind]: typeOf(kind).create() } }
    );
    setSelectedId(null);
    setCardMenu(null);
    setPicking(null);
    setTarget(0);
    setTool(DEFAULT_TOOL);
  }

  // Switching types isn't a step, so it switches first, on its own, and then replaces the
  // board: a step undo can take back
  function openShared(shared: Graphic) {
    if (docRef.current.kind !== shared.kind)
      flushSync(() =>
        setDoc((d) => ({
          ...d,
          kind: shared.kind,
          graphics: {
            ...d.graphics,
            [shared.kind]: d.graphics[shared.kind] ?? typeOf(shared.kind).create(),
          },
        }))
      );
    setDoc((d) => ({ ...d, graphics: { ...d.graphics, [shared.kind]: shared } }));
    setSelectedId(null);
    setCardMenu(null);
    setPicking(null);
    setTarget(0);
    setTool(DEFAULT_TOOL);
    showToast('Shared Board Opened', { undo: true });
  }

  const [sharedBoard, setSharedBoard] = React.useState<Graphic | null>(null);
  const sharedDialogRef = React.useRef<HTMLDialogElement>(null);
  // On load, or when a link is pasted into this tab (only its hash changes)
  const receiveShared = React.useEffectEvent((shared: Graphic | null) => {
    if (!shared) {
      clearShareHash();
      showToast("Couldn't Open This Link");
      return;
    }
    const mine = docRef.current.graphics[shared.kind];
    if (!mine || (!typeOf(mine.kind).hasContents(mine) && !mine.tray.items.length)) {
      clearShareHash();
      openShared(shared);
    } else {
      // The dialog's modal, and View would keep its keys
      setViewing(null);
      setSharedBoard(shared);
    }
  });
  React.useEffect(() => {
    let current = true;
    // A slower earlier read (two links pasted quickly) is dropped
    let reads = 0;
    const check = async () => {
      if (!isShareHash(window.location.hash)) return;
      reads += 1;
      const read = reads;
      const shared = await readShareHash(window.location.hash);
      if (current && read === reads) receiveShared(shared);
    };
    check();
    window.addEventListener('hashchange', check);
    return () => {
      current = false;
      window.removeEventListener('hashchange', check);
    };
  }, []);
  React.useEffect(() => {
    const dialog = sharedDialogRef.current;
    if (!sharedBoard || !dialog) return;
    if (!dialog.open) dialog.showModal();
    // It's modal, but the page's shortcuts are on the window, so keys stop here even when
    // focus has fallen to the page's body. Escape still reaches the dialog itself (its own
    // cancel).
    const onKey = (e: KeyboardEvent) => {
      if (!(e.target instanceof Node && dialog.contains(e.target))) e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [sharedBoard]);
  const answerShared = (open: boolean) => {
    sharedDialogRef.current?.close();
    clearShareHash();
    if (open && sharedBoard) openShared(sharedBoard);
    setSharedBoard(null);
    boardBoxRef.current?.focus({ preventScroll: true });
  };

  // A link too big to open isn't made
  function copyLink() {
    if (sharedCards(graphic) > MAX_SHARED_CARDS) {
      showToast(`Too Many Cards to Share (${MAX_SHARED_CARDS} at Most)`);
      return;
    }
    whileWorking('link', async () => {
      try {
        await writeLink(shareLink(graphic));
        return true;
      } catch {
        showToast("Couldn't Copy the Link");
        return false;
      }
    });
  }

  // iOS only opens the share sheet straight after a tap, so what's made is kept, and when
  // making it took too long a toast asks for a second tap, which shares the kept one at
  // once
  const readyShare = React.useRef<{
    kind: 'share' | 'link';
    graphic: Graphic;
    tray: boolean;
    data: ShareData;
  } | null>(null);
  function shareThrough(kind: 'share' | 'link', make: () => Promise<ShareData | null>) {
    const kept = readyShare.current;
    const ready =
      kept &&
      kept.kind === kind &&
      kept.graphic === graphic &&
      // The link holds the card tray either way; only the image follows Include Card Tray
      // in Export
      (kind === 'link' || kept.tray === exportTray)
        ? kept.data
        : null;
    whileWorking(kind, async () => {
      // Nothing is awaited before sharing a ready one, so it's in the tap itself
      const data = ready ?? (await make());
      if (!data) return false;
      readyShare.current = { kind, graphic, tray: exportTray, data };
      // Not awaited: WebKit's share promise sometimes never settles, which would leave
      // every button waiting on it
      navigator
        .share(data)
        .then(() => showDone(kind))
        .catch((error) => {
          const name = error instanceof DOMException ? error.name : '';
          if (name === 'AbortError') return;
          if (name === 'NotAllowedError' && !ready) showToast("Sharing Didn't Open; Try Again");
          else
            showToast(
              kind === 'link' ? "Couldn't Share the Link" : "Couldn't Share; Use Copy Image"
            );
        });
      return false;
    });
  }
  // What was made is for the board as it was, and an image drawn before the canvas's font
  // arrives would keep the stand-in font
  React.useEffect(() => {
    readyShare.current = null;
  }, [graphic, fontFamily]);

  const shareImage = () =>
    shareThrough('share', async () => {
      const blob = await renderBlob();
      return (
        blob && {
          files: [new File([blob], `tierbinder-${graphic.kind}.png`, { type: 'image/png' })],
        }
      );
    });

  function shareBoardLink() {
    if (sharedCards(graphic) > MAX_SHARED_CARDS) {
      showToast(`Too Many Cards to Share (${MAX_SHARED_CARDS} at Most)`);
      return;
    }
    shareThrough('link', async () => {
      return { url: await shareLink(graphic) };
    });
  }

  // One at a time. The task starts at once, so a clipboard write in it is still inside the
  // click, and says whether it worked.
  const [working, setWorking] = React.useState<WorkKind | null>(null);
  const workingRef = React.useRef(false);
  async function whileWorking(kind: WorkKind, task: () => Promise<boolean>) {
    if (workingRef.current) return;
    workingRef.current = true;
    setWorking(kind);
    await withCleanup(
      async () => {
        if (await task()) showDone(kind);
      },
      () => {
        workingRef.current = false;
        setWorking(null);
      }
    );
  }
  const [done, setDone] = React.useState<{ kind: WorkKind; n: number } | null>(null);
  const doneTimer = React.useRef(0);
  function showDone(kind: WorkKind) {
    clearTimeout(doneTimer.current);
    setDone((last) => ({ kind, n: (last?.n ?? 0) + 1 }));
    doneTimer.current = window.setTimeout(() => setDone(null), DONE_SHOWN);
  }
  React.useEffect(() => () => clearTimeout(doneTimer.current), []);

  const applyPlaced = (placed: Placed<Graphic>) => {
    if ('error' in placed) {
      showToast(placed.error);
      return;
    }
    setGraphic(() => placed);
  };

  // A failed save is told once, and again only after a save has worked since. The change
  // that failed may have just shown its own toast (a clear, with Undo), so the failure
  // joins it as a line rather than replacing it.
  const saveFailed = React.useRef(false);
  React.useEffect(() => {
    const failedBefore = saveFailed.current;
    saveFailed.current = !writeStored('localStorage', STORAGE_KEY, JSON.stringify(doc));
    if (saveFailed.current && !failedBefore)
      setToast((t) =>
        t && !t.closing
          ? { ...t, message: `${t.message}\n${SAVE_FAILED}`, n: t.n + 1 }
          : {
              message: SAVE_FAILED,
              id: (t?.id ?? 0) + 1,
              n: (t?.n ?? 0) + 1,
              closing: false,
              stay: false,
            }
      );
  }, [doc]);

  // Only the one-row tray's: beside the sidebar the tray's height follows the scale, and
  // the fit works it out for itself
  const rowTrayHeight = rowTray ? shownTrayHeight : 0;
  // Under b8 it's measured from the page, never the workspace, whose height follows the
  // board's. A layout effect, so a frame of the tray's slide never paints at the last
  // frame's scale.
  React.useLayoutEffect(() => {
    const workspace = workspaceRef.current;
    const board = boardRef.current;
    const box = boardBoxRef.current;
    const page = pageRef.current;
    if (!workspace || !board || !box || !page) return;
    const fit = () => {
      const style = getComputedStyle(workspace);
      const room =
        workspace.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const above = workspace.getBoundingClientRect().top - page.getBoundingClientRect().top;
      const outer = wide
        ? workspace.clientHeight
        : fold > 0
          ? page.clientHeight - (sideRef.current?.offsetHeight ?? 0) - above
          : page.clientHeight * (BOARD_SHARE + (SEARCH_BOARD_SHARE - BOARD_SHARE) * searchMode) -
            above;
      const height = outer - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      const around = board.offsetHeight - box.offsetHeight;
      const tray = TRAY_GAP * trayOpen;
      // Only the board's width counts here: the tray takes what the board leaves. Beside
      // the sidebar, a larger scale leaves the tray less width, so more rows, so the fit
      // mostly only gets tighter and halving finds it. The tray's shrink-to-fit steps are
      // discrete, so it can settle a little under the largest scale that fits, never over
      // it. Whole pixels, as trayRoom is, so the scale kept is one tested with the width
      // drawn.
      const roomPx = Math.floor(room);
      const fits = (s: number) => {
        const trayWidth = wideTrayWidth(width, s, roomPx);
        const trayTall = trayDrawn ? trayHeight(trayCount, trayWidth) * trayOpen : 0;
        return s * (BOARD_HEIGHT + trayTall) <= height - around - tray;
      };
      let next = 0;
      if (rowTray) {
        next = Math.min(room / width, (height - around - tray) / (BOARD_HEIGHT + rowTrayHeight));
      } else {
        let high = roomPx / width;
        for (let i = 0; i < FIT_STEPS; i++) {
          const mid = (next + high) / 2;
          if (fits(mid)) next = mid;
          else high = mid;
        }
      }
      setTrayRoom(roomPx);
      // A board limited by the width leaves height under it, which the tray's cards fill;
      // rounded, so the fit settles
      const widthScale = room / (width || 1);
      const fillHeight = (height - around - TRAY_GAP) / widthScale - BOARD_HEIGHT;
      setTrayFill(
        wide ? 0 : Math.floor(rowCardWidthFor(fillHeight, room / widthScale, FOLDED_TRAY_VISIBLE))
      );
      // Rounded down, so a fractional pixel never overflows the workspace into a scrollbar
      setScale(Math.max(0, Math.floor(next * 1000) / 1000));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(workspace);
    observer.observe(board);
    observer.observe(page);
    return () => {
      observer.disconnect();
    };
  }, [wide, rowTray, trayOpen, trayDrawn, trayCount, rowTrayHeight, width, fold, searchMode]);

  // Measured whenever the workspace or the board changes size: as the sidebar slides, the
  // board moves to stay centered even once its scale settles
  React.useEffect(() => {
    const logo = floatingLogoRef.current;
    const board = boardRef.current;
    const workspace = workspaceRef.current;
    if (!sidebarCollapsed || !logo || !board || !workspace) return;
    const measure = () => {
      const box = logo.getBoundingClientRect();
      const b = board.getBoundingClientRect();
      const left = box.left + parseFloat(getComputedStyle(logo).paddingLeft);
      const top =
        box.top +
        parseFloat(getComputedStyle(logo).paddingTop) +
        (box.height - parseFloat(getComputedStyle(logo).paddingTop) - LOGO_HEIGHT) / 2;
      const clears = (width: number) =>
        left + width + LOGO_CLEARANCE <= b.left ||
        top + LOGO_HEIGHT + LOGO_CLEARANCE <= b.top ||
        b.right + LOGO_CLEARANCE <= left ||
        b.bottom + LOGO_CLEARANCE <= top;
      const size = clears(LOGO_MARK_WIDTH) ? 'mark' : null;
      if (size) logo.dataset.size = size;
      else delete logo.dataset.size;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(workspace);
    observer.observe(board);
    return () => observer.disconnect();
  }, [sidebarCollapsed]);

  // Canvas text needs the font loaded first; next/font gives it a generated family name
  React.useEffect(() => {
    const box = boardBoxRef.current;
    const family = box && getComputedStyle(box).getPropertyValue('--font-inter').trim();
    if (!family) return;
    document.fonts.load(`900 30px ${family}`).then(() => setFontFamily(family));
    const figtree = box && getComputedStyle(box).getPropertyValue('--font-figtree').trim();
    if (figtree) document.fonts.load(`400 14px ${figtree}`).then(() => setInterfaceFont(figtree));
  }, []);

  const removeCard = React.useCallback(
    (id: string) => {
      setGraphic((g) => mapEveryCard(g, (i) => (i.id === id ? null : i)));
      setSelectedId((selected) => (selected === id ? null : selected));
    },
    [setGraphic]
  );

  // Not one in a card tray that's turned off
  const selectedShown = placements.some((p) => p.item.id === selectedId);
  const removeSelected = React.useCallback(() => {
    if (!selectedId || !selectedShown) return;
    removeCard(selectedId);
  }, [selectedId, selectedShown, removeCard]);

  // Its cards stay saved. Turned off while it's the Add to choice: back to the first tier,
  // so the next card doesn't quietly turn it on again.
  function showTray(enabled: boolean) {
    setGraphic((g) => ({ ...g, tray: { ...g.tray, enabled } }));
    if (!enabled && targetIndex === boardTargets.length) setTarget(0);
  }

  // Keeps the names and colors
  function clearBoard() {
    setGraphic((g) => typeOf(g.kind).clear(g));
    setSelectedId(null);
    setCardMenu(null);
    setPicking(null);
    showToast('Board Cleared', { undo: true });
  }

  function clearTray() {
    const count = graphic.tray.items.length;
    const ids = new Set(graphic.tray.items.map((i) => i.id));
    setGraphic((g) => ({ ...g, tray: { ...g.tray, items: [] } }));
    setSelectedId((selected) => (selected && ids.has(selected) ? null : selected));
    setPicking((p) => (p && ids.has(p.id) ? null : p));
    if (count) showToast(removedMessage(count), { undo: true });
  }

  function restyleBoard() {
    setGraphic((g) => typeOf(g.kind).restyle(g));
    showToast('Board Styles Reset', { undo: true });
  }

  // Keeps the tools' settings. A hidden card tray keeps its cards, as it promises.
  function clearAll() {
    setGraphic((g) => {
      const type = typeOf(g.kind);
      const next = type.restyle(type.clear(g));
      return trayShown ? { ...next, tray: { ...next.tray, items: [] } } : next;
    });
    setSelectedId(null);
    setCardMenu(null);
    setPicking(null);
    setQuery('');
    clearSearch();
    showToast('All Cleared', { undo: true });
  }

  // In Customize, and again in Save & Share, so it can be changed where it's exported
  const shapeSetting = (
    <div className="min-w-0">
      <Dropdown
        label="Shape"
        prop
        hint={`Best for ${shapeOf(graphic.shape).bestFor}`}
        value={graphic.shape}
        options={SHAPES.map((s) => ({ value: s.id, label: s.label, ratio: s.id }))}
        onChange={(shape) => {
          if (shape !== graphic.shape) setGraphic((g) => typeOf(g.kind).reshape(g, shape));
        }}
      />
    </div>
  );

  // Only those that would change something, and none that would do the same as another.
  // Clear All stands in for clearing the board and the tray together, keeping the menu
  // short.
  const hasContents = type.hasContents(graphic);
  const trayCards = trayShown ? graphic.tray.items.length : 0;
  const styled = JSON.stringify(type.restyle(graphic)) !== JSON.stringify(graphic);
  const boardClears: ClearChoice[] = [
    ...(hasContents ? [{ label: 'Clear Board', onSelect: clearBoard }] : []),
    ...(trayCards ? [{ label: 'Clear Card Tray', onSelect: clearTray }] : []),
    ...(styled ? [{ label: 'Reset Board Styles', onSelect: restyleBoard }] : []),
    ...([hasContents, trayCards, styled].filter(Boolean).length > 1
      ? [{ label: 'Clear All', onSelect: clearAll }]
      : []),
  ];

  // Empty when none would change anything, and then the menu doesn't open. Labels only, so
  // listing them runs nothing.
  const boardMenuItems = (target?: number) => [
    ...(target !== undefined && type.clearTarget && placesOf(graphic)[target]?.items.length
      ? ['Clear tier']
      : []),
    ...(hasContents ? ['Clear Board'] : []),
    ...(trayCards ? ['Clear card tray'] : []),
    ...(styled ? ['Reset Board Styles'] : []),
    ...([hasContents, trayCards, styled].filter(Boolean).length > 1 ? ['Clear All'] : []),
  ];
  const runBoardClear = (label: string) => boardClears.find((c) => c.label === label)?.onSelect();

  function clearTargetFromMenu(target: number) {
    const cleared = type.clearTarget?.(graphic, target);
    if (!cleared) return;
    const ids = new Set(placesOf(graphic)[target]?.items.map((i) => i.id));
    setGraphic(() => cleared.graphic);
    // A card that didn't fit in the tray is gone
    const kept = new Set(cleared.graphic.tray.items.map((i) => i.id));
    const gone = (id: string) => ids.has(id) && !kept.has(id);
    setSelectedId((id) => (id && gone(id) ? null : id));
    setPicking((p) => (p && gone(p.id) ? null : p));
    const noun = titleCase(type.targetNoun);
    showToast(
      [
        cleared.moved
          ? `${noun} Cleared; Moved ${cardCount(cleared.moved)} to the Card Tray`
          : `${noun} Cleared`,
        ...(cleared.left
          ? [`${cardCount(cleared.left)} Didn't Fit in the Card Tray and Were Removed`]
          : []),
      ].join('\n'),
      { undo: true }
    );
  }

  // In on-screen pixels from the stage's corner. The stage also holds the space beside a
  // narrow board and the gap above the tray.
  const onBoardAt = (x: number, y: number) => {
    const dx = x / (scale || 1) - boardLeft;
    const dy = y / (scale || 1);
    return dx >= 0 && dx < width && dy >= 0 && dy < BOARD_HEIGHT;
  };

  // In on-screen pixels from the stage's corner. No target from the keyboard, whose menu
  // opens at the board's corner. Returns whether it opened: not when it would be empty.
  function openBoardMenu(x: number, y: number, { keyboard = false } = {}) {
    const design = { x: x / (scale || 1) - boardLeft, y: y / (scale || 1) };
    const target = keyboard ? undefined : type.targetAt?.(graphic, design);
    const at = target !== undefined && target >= 0 ? target : undefined;
    if (!boardMenuItems(at).length) return false;
    setCardMenu({ id: BOARD_MENU, x, y, target: at });
    return true;
  }
  // For a long press's timer, which fires a render or more after its press
  const openBoardMenuRef = React.useRef(openBoardMenu);
  React.useLayoutEffect(() => {
    openBoardMenuRef.current = openBoardMenu;
  });

  // Not while picking a replacement (the outline shows which card it replaces) or viewing
  // (the press that closes the view keeps the card, as Escape does)
  const keepSelection = picking !== null || shownView !== null;
  React.useEffect(() => {
    if (!selectedId || keepSelection) return;
    const onDown = (e: PointerEvent) => {
      if (e.target instanceof Node && boardBoxRef.current?.contains(e.target)) return;
      setSelectedId(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [selectedId, keepSelection]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof Element && e.target.closest('input, textarea, select');
      if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) removeSelected();
      if (e.key === 'Escape') {
        setCardMenu(null);
        setPicking(null);
      }
      if (!typing && e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removeSelected]);

  // A right-click or long press on a card reopens it
  React.useEffect(() => {
    if (!cardMenu) return;
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && cardMenuRef.current?.contains(e.target))) setCardMenu(null);
    };
    window.addEventListener('pointerdown', onDown);
    return () => window.removeEventListener('pointerdown', onDown);
  }, [cardMenu]);

  async function runImport() {
    const { tray, groups } = parseImport(importText);
    const lines = [...tray, ...groups.flatMap((g) => g.cards)];
    // `#` lines alone still rename tiers
    if (!lines.length && !groups.some((g) => g.name)) {
      showToast('No Cards to Import');
      return;
    }
    setBusy(true);
    showToast('Importing…', { stay: true });
    let resolved: Awaited<ReturnType<typeof resolveCard>>[];
    try {
      resolved = await withCleanup(
        () => mapLimit(lines, 4, resolveCard),
        () => setBusy(false)
      );
    } catch {
      // Offline, or a lookup failed outright: nothing was added
      showToast("Couldn't Import; Try Again");
      return;
    }
    const found = new Map(lines.map((line, i) => [line, resolved[i]]));
    const errors: string[] = [];
    for (const line of lines) {
      if (!found.get(line)) {
        const name = line.split ? `${line.name} / ${line.split.name}` : line.name;
        errors.push(`Line ${line.line}: Couldn't Find “${name}”`);
      }
    }
    const ungrouped = tray.flatMap((line) => found.get(line) ?? []);
    // The board may have changed while cards were looking up
    const current = currentGraphic(docRef.current);
    const currentType = typeOf(current.kind);
    const toBoard = currentType.ungroupedImport === 'board';
    const trayItems = toBoard ? [] : ungrouped;
    const resolvedGroups = [
      ...(toBoard && ungrouped.length ? [{ items: ungrouped }] : []),
      ...groups.map((g) => ({
        name: g.name,
        items: g.cards.flatMap((line) => found.get(line) ?? []),
      })),
    ];
    let next = current;
    const added: string[] = [];
    if (trayItems.length) {
      const placed = importTrayCards(next.tray, trayItems);
      const n = placed.tray.items.length - next.tray.items.length;
      if (n) added.push(`Added ${cardCount(n)} to the Card Tray`);
      next = { ...next, tray: placed.tray };
      errors.push(...placed.errors);
    }
    if (resolvedGroups.length) {
      const placed = currentType.importCards(next, resolvedGroups);
      const n = currentType.layout(placed.graphic).length - currentType.layout(next).length;
      if (n) added.push(`Added ${cardCount(n)} to the Board`);
      next = placed.graphic;
      errors.push(...placed.errors);
    }
    setGraphic(() => next);
    const more = errors.length - MAX_TOAST_PROBLEMS;
    showToast(
      [
        ...added,
        ...errors.slice(0, MAX_TOAST_PROBLEMS),
        ...(more > 0 ? [`And ${more} More ${more === 1 ? 'Problem' : 'Problems'}`] : []),
      ].join('\n') || 'No Cards Found',
      // The groups alone can change the board (tiers named or added)
      { undo: JSON.stringify(next) !== JSON.stringify(current) }
    );
  }

  function cancelSearch() {
    searchCount.current++;
    searchAbort.current?.abort();
    clearTimeout(searchTimer.current);
  }

  function clearSearch() {
    cancelSearch();
    setSearched('');
    setResults([]);
    setSearchedFor(null);
    setSearchError(null);
    setSearching(false);
  }

  // A blank search lists the filter's sets whole, or clears the results if there are none
  async function search(text: string, options = searchOptions) {
    if (!text.trim() && !options.sets.length) {
      clearSearch();
      return;
    }
    cancelSearch();
    const count = searchCount.current;
    const abort = new AbortController();
    searchAbort.current = abort;
    setSearched(text.trim());
    setSearching(true);
    setImporting(false);
    if (oneScroll) sideRef.current?.scrollTo({ top: 0 });
    try {
      const found = await searchCards(text.trim(), options, abort.signal);
      if (count !== searchCount.current) return;
      setResults(found);
      setSearchedFor({ query: text.trim(), sets: options.sets });
      setSearchError(null);
    } catch (e) {
      if (count !== searchCount.current) return;
      setResults([]);
      setSearchedFor(null);
      setSearchError(errorMessage(e));
    }
    setSearching(false);
  }

  // Once they've stopped changing for a moment, so ticking several sets in a row runs one
  // search
  function changeSearchOptions(options: SearchOptions) {
    setSearchOptions(options);
    cancelSearch();
    searchTimer.current = setTimeout(() => search(searched, options), SEARCH_DELAY);
  }

  const findCard = (id: string | undefined) => placements.find((p) => p.item.id === id)?.item;

  const updateCard = (id: string, change: (item: CardItem) => CardItem) =>
    setGraphic((g) => mapEveryCard(g, (i) => (i.id === id ? change(i) : i)));

  // Replacing searches that face's name (its other prints); a new split card starts with an
  // empty search
  function startPicking(id: string, part: 'top' | 'bottom') {
    const item = findCard(id);
    if (!item) return;
    const name = part === 'top' ? item.name : (item.split?.name ?? '');
    // Shown now, so the search box can be focused
    flushSync(() => {
      setTab('add');
      setImporting(false);
      setSidebarHidden(false);
    });
    setPicking({ id, part });
    setQuery(name);
    searchInputRef.current?.scrollIntoView({ block: 'center' });
    searchInputRef.current?.focus();
    search(name);
  }

  const pickingCard = findCard(picking?.id);
  // Making a split card shows in the Add to picker, when there is one, instead of a message
  // and Cancel
  const splitPicker =
    picking?.part === 'bottom' &&
    pickingCard !== undefined &&
    !pickingCard.split &&
    targets.length > 1;

  type CardMenu = NonNullable<typeof cardMenu>;
  const addToTarget = ({ dropped }: CardMenu) =>
    dropped && dropped.point.y > BOARD_HEIGHT ? 'Add to card tray' : `Add to ${type.targetNoun}`;

  // `point` in design pixels from the board's corner. The one-row tray's scroll is counted
  // in, for its cards' own terms.
  const inTray = (point: Point) => ({ x: point.x - trayLeft + trayPan, y: point.y - trayTop });
  const dropIndex = (tray: Tray, id: string, point: Point) =>
    trayDropIndex(tray, id, point, shownTrayWidth, oneRowTray);

  const dropAt = (item: CardItem, point: Point): Placed<Graphic> =>
    trayShown && point.y > BOARD_HEIGHT
      ? withTray(
          graphic,
          insertTrayCard(graphic.tray, item, dropIndex(graphic.tray, '', inTray(point)))
        )
      : type.dropCard(graphic, item, point);

  // Before the press deselected it
  const pressSelection = React.useRef<string | null>(null);
  // Its event's timeStamp: Konva times a double click from one release to the next
  const releaseAt = React.useRef(0);
  // The card the last click on a tier or the tray moved or deselected, and when that click
  // was let go. Within Konva's double click window of it, the double click it began does
  // nothing more: it doesn't open Add Cards, and its second press, which can land on the
  // card where it went, doesn't select it again.
  const lastPick = React.useRef<{ id: string; at: number } | null>(null);
  // Set as a press begins
  const reselectBlocked = React.useRef<string | null>(null);
  const selectCard = (id: string | null) => {
    if (id && reselectBlocked.current === id) return;
    setSelectedId(id);
  };

  // Android's own contextmenu for the press is ignored once this has opened the menu
  const boardPress = React.useRef<(() => void) | null>(null);
  const boardLongPressed = React.useRef(false);
  const cancelBoardPress = () => {
    boardPress.current?.();
    boardPress.current = null;
  };
  const onBoardPart = (e: Konva.KonvaEventObject<Event>) =>
    !e.target.findAncestor('.card', true) && !e.target.findAncestor('.tray', true);
  function startBoardPress(e: Konva.KonvaEventObject<PointerEvent>) {
    cancelBoardPress();
    boardLongPressed.current = false;
    if (e.evt.pointerType === 'mouse' || tool !== DEFAULT_TOOL || !onBoardPart(e)) return;
    const at = e.target.getStage()?.getPointerPosition();
    if (!at || !onBoardAt(at.x, at.y)) return;
    boardPress.current = holdPress(e.evt, () => {
      // Only when it opened: a press held on an empty board is still a tap
      boardLongPressed.current = openBoardMenuRef.current(at.x, at.y);
    });
  }
  React.useEffect(() => () => cancelBoardPress(), []);

  function pickTargetOnBoard(index: number, emptySpace: boolean) {
    // Not the tap a long press ends with
    if (boardLongPressed.current) {
      boardLongPressed.current = false;
      return;
    }
    const id = pressSelection.current;
    pressSelection.current = null;
    setTarget(index);
    const place = id ? placements.find((p) => p.item.id === id) : undefined;
    if (!id || !place) return;
    const inTrayNow = trayPlacements.some((p) => p.item.id === id);
    const toTray = index === boardTargets.length;
    const ownPlace = toTray
      ? inTrayNow
      : !inTrayNow && 'tierIndex' in place && place.tierIndex === index;
    // A press on its own tier deselects it, as pressing the board's empty space does, so
    // tapping a card and then beside it doesn't reorder it
    if (ownPlace) {
      setSelectedId(null);
      lastPick.current = { id, at: releaseAt.current };
      return;
    }
    // A label only picks the target; its space moves the card. Deselected once there,
    // unlike a move from the card menu, which keeps the keyboard's place.
    if (emptySpace && moveCardToTarget(id, index)) {
      setSelectedId(null);
      lastPick.current = { id, at: releaseAt.current };
    }
  }

  // Whether it moved
  function moveCardToTarget(id: string, index: number) {
    const place = placements.find((p) => p.item.id === id);
    if (!place) return false;
    const inTrayNow = trayPlacements.some((p) => p.item.id === id);
    const toTray = index === boardTargets.length;
    let placed: Placed<Graphic> | null = null;
    if (toTray && inTrayNow) {
      if (graphic.tray.items.at(-1)?.id === id) return false;
      placed = { ...graphic, tray: moveTrayCard(graphic.tray, id, graphic.tray.items.length - 1) };
      setTrayPan(Infinity);
    } else if (toTray) {
      placed = withTray(
        type.mapCards(graphic, (i) => (i.id === id ? null : i)),
        insertTrayCard(graphic.tray, place.item)
      );
    } else if (inTrayNow) {
      const without = { ...graphic, tray: mapTray(graphic.tray, (i) => (i.id === id ? null : i)) };
      placed = type.addCard(without, place.item, index);
    } else if (type.moveCardTo) {
      placed = type.moveCardTo(graphic, id, index);
    }
    // moveCardTo gives the graphic back as it was when the card's already last there
    if (!placed || placed === graphic) return false;
    setCardMenu(null);
    applyPlaced(placed);
    if ('error' in placed) return false;
    setSelectedId(id);
    return true;
  }

  const boardCardDrop = (id: string, x: number, y: number) => {
    const place = boardPlacements.find((p) => p.item.id === id);
    if (!trayShown || !place || y + place.height / 2 <= BOARD_HEIGHT) return false;
    const point = inTray({ x: x + place.width / 2, y: y + place.height / 2 });
    const placed = withTray(
      typeOf(graphic.kind).mapCards(graphic, (i) => (i.id === id ? null : i)),
      insertTrayCard(graphic.tray, place.item, dropIndex(graphic.tray, '', point))
    );
    applyPlaced(placed);
    return true;
  };

  const trayCardDrop = (id: string, x: number, y: number) => {
    const place = trayPlacements.find((p) => p.item.id === id);
    if (!place) return;
    const center = { x: x + place.width / 2, y: y + place.height / 2 };
    if (center.y > BOARD_HEIGHT) {
      const point = inTray(center);
      setGraphic((g) => ({
        ...g,
        tray: moveTrayCard(g.tray, id, dropIndex(g.tray, id, point)),
      }));
      return;
    }
    const without = { ...graphic, tray: mapTray(graphic.tray, (i) => (i.id === id ? null : i)) };
    applyPlaced(type.dropCard(without, place.item, center));
  };

  // Indexes in `targets`. Not where the card already is, nor the board's own for a board
  // card on a graphic whose cards have no place in a target (the blank canvas).
  const moveChoices = (id: string) => {
    const inTrayNow = trayPlacements.some((p) => p.item.id === id);
    const place = placements.find((p) => p.item.id === id);
    const ownTier = !inTrayNow && place && 'tierIndex' in place ? place.tierIndex : -1;
    return targets
      .map((_, i) => i)
      .filter((i) =>
        i === boardTargets.length
          ? !inTrayNow
          : i !== ownTier && (inTrayNow || type.moveCardTo !== undefined)
      );
  };

  // A card already on the board moves; one in the tray is added, as a search result is
  const moveLabel = (id: string) =>
    `${trayPlacements.some((p) => p.item.id === id) ? 'Add' : 'Move'} to ${type.targetNoun}`;

  const cardMenuItems = (menu: CardMenu) => {
    const { id, dropped } = menu;
    if (id === BOARD_MENU) return boardMenuItems(menu.target);
    if (id === TRAY_MENU) {
      return graphic.tray.items.length ? ['Hide card tray', 'Clear card tray'] : ['Hide card tray'];
    }
    const split = findCard(id)?.split;
    if (dropped) {
      return split
        ? ['Replace top half', 'Replace bottom half', addToTarget(menu)]
        : ['Add as split card', addToTarget(menu)];
    }
    // This also moves a card from the keyboard. Presentation mode keeps only what doesn't
    // need the sidebar.
    const choices = moveChoices(id);
    const move =
      choices.length === 1 ? [`${MOVE_ONE}${choices[0]}`] : choices.length ? [MOVE_TO] : [];
    if (presenting) return ['View', ...move, 'Remove card'];
    const items = split
      ? [
          'View',
          ...move,
          'Remove card',
          'Replace top half',
          'Replace bottom half',
          'Swap halves',
          'Unsplit',
        ]
      : // Replace Card is out for now; a split card's halves can still be replaced
        ['View', ...move, 'Remove card', 'Make split card'];
    // Not the tray's only card, where Remove Card does the same
    const inTray = trayPlacements.some((p) => p.item.id === id);
    return inTray && graphic.tray.items.length > 1 ? [...items, 'Clear card tray'] : items;
  };

  // Kept up to date if cards come or go meanwhile (a pool's still flying in), and closed if
  // its row goes
  if (cardMenu?.flyout) {
    const n = graphic.tray.items.length;
    const items = cardMenuItems(cardMenu);
    if (!items.includes(cardMenu.flyoutRow ?? '')) {
      setCardMenu({ ...cardMenu, flyout: undefined, flyoutRow: undefined });
    } else if (cardMenu.flyoutRow === MOVE_TO) {
      // Move to's `flyout` is just whether it's open
    } else if (cardMenu.flyout !== n) {
      setCardMenu({ ...cardMenu, flyout: n });
    }
  }

  const onCardMenuKey = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const flyout = target.closest<HTMLElement>('[data-flyout]');
    const scope = flyout ?? cardMenuRef.current;
    if (!scope || !cardMenu) return;
    // Kept from the page's own: Delete would remove the card, and Escape deselect it
    if (e.key === 'Delete' || e.key === 'Backspace') e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      setCardMenu(null);
      // Escape still cancels picking a replacement, as the page's does
      if (e.key === 'Escape') setPicking(null);
      boardBoxRef.current?.focus({ preventScroll: true });
      return;
    }
    const items = [...scope.querySelectorAll<HTMLElement>('[role=menuitem]')].filter(
      (el) => flyout || !el.closest('[data-flyout]')
    );
    const at = items.indexOf(target);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    }
    if (
      e.key === 'ArrowRight' &&
      target.hasAttribute('aria-haspopup') &&
      !(cardMenu.flyout && cardMenu.flyoutRow === target.dataset.row)
    ) {
      e.preventDefault();
      toggleTrayFlyout(cardMenu, target.dataset.row === MOVE_TO);
    }
    if (e.key === 'ArrowLeft' && flyout) {
      e.preventDefault();
      setCardMenu((m) => m && { ...m, flyout: undefined, flyoutRow: undefined });
      trayFlyoutRowRef.current?.focus();
    }
  };

  // A second step, so a click (or Enter twice) never clears the tray by itself
  function toggleTrayFlyout(menu: CardMenu, move = false) {
    if (menu.flyout && menu.flyoutRow === (move ? MOVE_TO : 'Clear card tray')) {
      setCardMenu({ ...menu, flyout: undefined, flyoutRow: undefined });
      return;
    }
    flushSync(() =>
      setCardMenu({
        ...menu,
        flyout: move ? 1 : graphic.tray.items.length,
        flyoutRow: move ? MOVE_TO : 'Clear card tray',
      })
    );
    cardMenuRef.current?.querySelector<HTMLElement>('[data-flyout] [role=menuitem]')?.focus();
  }

  function moveFromMenu(id: string, index: number) {
    // Gone at once: the card the menu was on is moving away
    dropMenu();
    setCardMenu(null);
    moveCardToTarget(id, index);
    boardBoxRef.current?.focus({ preventScroll: true });
  }

  // The board is one Tab stop: the arrows pick a card, Alt and the arrows move it (Shift
  // for a finer step), and Enter, Space, the menu key or Shift+F10 open its menu. Delete
  // and Escape are the page's.
  function onBoardKey(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget || tool !== DEFAULT_TOOL) return;
    const shown = placements.filter((p) => !arriving.has(p.item.id));
    const selected = shown.find((p) => p.item.id === selectedId);
    const direction: Direction | undefined = ARROWS[e.key];
    // Not Space: Firefox can click the menu's first item on its keyup
    const openMenu =
      e.key === 'Enter' || e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey);
    const remove = e.key === 'Delete' || e.key === 'Backspace';
    if (!direction && !openMenu && !remove && e.key !== 'Home' && e.key !== 'End') return;
    // Alt+Left would go back a page on Windows
    e.preventDefault();
    if (remove && selected) {
      // Not the page's Delete, which would leave nothing picked: the next card in its place
      // (or the one before) takes the selection, so the arrows go on from there
      e.stopPropagation();
      const items = placesOf(graphic).find((p) =>
        p.items.some((i) => i.id === selected.item.id)
      )?.items;
      const at = items?.findIndex((i) => i.id === selected.item.id) ?? -1;
      const neighbor = items?.[at + 1] ?? items?.[at - 1];
      removeCard(selected.item.id);
      setCardMenu(null);
      if (neighbor) setSelectedId(neighbor.id);
      announce(
        `Removed ${cardLabel(selected.item)}${neighbor ? `; picked ${cardLabel(neighbor)}` : ''}`
      );
      return;
    }
    if (remove) return;
    // No card picked: the board's own menu, at its corner
    if (!selected && openMenu && e.key !== 'Enter') {
      if (!openBoardMenu(boardLeft * scale + EDGE, EDGE, { keyboard: true })) {
        announce('Nothing to clear');
      }
      return;
    }
    if (!selected) {
      if (!shown.length) announce('No cards on the board');
      else if (direction || e.key === 'Home' || e.key === 'End') pickByKey(shown[0].item.id);
      return;
    }
    const id = selected.item.id;
    if (openMenu) {
      setCardMenu({
        id,
        x: (boardLeft + selected.x + selected.width / 2) * scale,
        y: (selected.y + selected.height / 2) * scale,
      });
      return;
    }
    if (e.key === 'Home' || e.key === 'End') {
      const place = placesOf(graphic).find((p) => p.items.some((i) => i.id === id));
      const items = place?.items.filter((i) => !arriving.has(i.id)) ?? [];
      const to = e.key === 'Home' ? items[0] : items.at(-1);
      if (to) pickByKey(to.id);
      return;
    }
    if (!direction) return;
    if (e.altKey) {
      nudgeSelected(selected, direction, e.shiftKey);
      return;
    }
    const places = placesOf(graphic);
    const placeOf = (cardId: string) =>
      places.findIndex((p) => p.items.some((i) => i.id === cardId));
    const next = nextCard(shown, placeOf, id, direction);
    if (next) pickByKey(next);
    // At the end of a row it stays, saying so again
    else announce(cardNews(graphic, id));
  }

  function pickByKey(id: string) {
    setSelectedId(id);
    setCardMenu(null);
    revealTrayCard(id);
    announce(cardNews(graphic, id));
  }

  // A card's width clear of the tray's edges, where the shades and their arrows are
  function revealTrayCard(id: string, pan = trayPan) {
    if (!oneRowTray) return;
    const p = trayPlacements.find((t) => t.item.id === id);
    if (!p) return;
    const left = p.x + pan - trayLeft;
    if (left < pan + p.width) setTrayPan(Math.max(0, left - p.width));
    else if (left + 2 * p.width > pan + shownTrayWidth) {
      setTrayPan(left + 2 * p.width - shownTrayWidth);
    }
  }

  // Past the board's foot is the card tray, and up from the tray is the board's foot
  function nudgeSelected(place: (typeof placements)[number], direction: Direction, small: boolean) {
    const id = place.item.id;
    const center = place.x + place.width / 2;
    let placed: Placed<Graphic> | null = null;
    if (trayPlacements.some((p) => p.item.id === id)) {
      const index = graphic.tray.items.findIndex((i) => i.id === id);
      if (direction === 'left' || direction === 'right') {
        const to = index + (direction === 'right' ? 1 : -1);
        if (to >= 0 && to < graphic.tray.items.length) {
          placed = { ...graphic, tray: moveTrayCard(graphic.tray, id, to) };
        }
      } else if (direction === 'up') {
        const without = {
          ...graphic,
          tray: mapTray(graphic.tray, (i) => (i.id === id ? null : i)),
        };
        placed = type.dropCard(without, place.item, { x: center, y: BOARD_HEIGHT - 1 });
      }
    } else {
      const next = type.nudgeCard(graphic, id, direction, small);
      if (next !== null) placed = next;
      else if (trayShown) {
        placed = withTray(
          type.mapCards(graphic, (i) => (i.id === id ? null : i)),
          insertTrayCard(
            graphic.tray,
            place.item,
            dropIndex(graphic.tray, '', inTray({ x: center, y: trayTop }))
          )
        );
      }
    }
    if (!placed || placed === graphic) {
      announce(cardNews(graphic, id));
      return;
    }
    if ('error' in placed) {
      applyPlaced(placed);
      return;
    }
    nudgeRef.current = id;
    setGraphic(() => placed);
    setCardMenu(null);
    setSelectedId(id);
    // The one-row tray follows it, measured once it's laid out
    pendingReveal.current = id;
    announce(cardNews(placed, id));
  }
  const pendingReveal = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    const id = pendingReveal.current;
    pendingReveal.current = null;
    if (id) revealTrayCard(id);
  });

  // Hiding or clearing the tray moves what the menu was anchored to, so it goes at once
  // rather than folding closed in the wrong place
  function runCardMenuItem(menu: CardMenu, label: string) {
    const { id, dropped } = menu;
    if (id === BOARD_MENU) {
      dropMenu();
      boardBoxRef.current?.focus({ preventScroll: true });
      if (label === 'Clear tier' && menu.target !== undefined) clearTargetFromMenu(menu.target);
      else runBoardClear(label);
      return;
    }
    if (label.startsWith(MOVE_ONE)) {
      moveFromMenu(id, Number(label.slice(MOVE_ONE.length)));
      return;
    }
    if (label === 'Hide card tray') {
      showTray(false);
      dropMenu();
      // Its menu is gone, and focus with it
      boardBoxRef.current?.focus({ preventScroll: true });
      showToast('Card Tray Hidden; Show It Again in Customize', { undo: true });
      return;
    }
    if (dropped) {
      const face = toFace(dropped.card);
      if (label === 'Replace top half') updateCard(id, (i) => ({ ...i, ...face }));
      if (label === 'Replace bottom half' || label === 'Add as split card') {
        updateCard(id, (i) => ({ ...i, split: face }));
      }
      if (label === addToTarget(menu)) applyPlaced(dropAt(toItem(dropped.card), dropped.point));
      return;
    }
    if (label === 'View') {
      const item = findCard(id);
      if (item) setViewing({ id, faces: item.split ? [faceOf(item), item.split] : [faceOf(item)] });
    }
    if (label === 'Remove card') removeCard(id);
    if (label === 'Replace top half') startPicking(id, 'top');
    if (label === 'Make split card' || label === 'Replace bottom half') startPicking(id, 'bottom');
    if (label === 'Swap halves') {
      updateCard(id, (i) => (i.split ? { ...i, ...i.split, split: faceOf(i) } : i));
    }
    if (label === 'Unsplit') updateCard(id, (i) => ({ ...i, split: undefined }));
  }

  // A copy of each card leaves `thumb` for its spot, where the card is hidden until it
  // lands (`arriving`). `own`: the thumbnail is the card's own; a pool's cards past its
  // preview leave from the preview's thumbnails again in turn, showing `src`. A card whose
  // spot is off screen appears there at once; a pool's cards instead scroll the tray into
  // view first.
  function flyIn(
    cards: { id: string; thumb: HTMLImageElement | undefined; own: boolean; src: string }[],
    { pool = false, onDone = () => {} } = {}
  ) {
    if (!cards.length) {
      onDone();
      return;
    }
    const ids = cards.map((c) => c.id);
    // Once React has drawn the cards: by the next task, not the next frame, which never
    // comes in a hidden tab
    const trayHidden = () => {
      const spot = landing()(ids[ids.length - 1]);
      return spot !== null && !wholeOnScreen(spot);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // No flight, but a pool still shows where its cards went
      if (pool) {
        setTimeout(() => {
          if (trayHidden()) boardBoxRef.current?.scrollIntoView({ block: 'end' });
        });
      }
      onDone();
      return;
    }
    setArriving((a) => new Set([...a, ...ids]));
    const flying = new Set(ids);
    const land = (landed: string[]) => {
      setArriving((a) => new Set([...a].filter((id) => !landed.includes(id))));
      landed.forEach((id) => flying.delete(id));
      if (!flying.size) onDone();
    };
    // Landing them before they leave (an export, or leaving the page) stops the wait
    let cleanUp = () => {};
    const waiting = () => {
      stopFlights.current.delete(waiting);
      cleanUp();
      land(ids);
    };
    stopFlights.current.add(waiting);
    // Once React has drawn the new cards (the next task) and any tray they turned on has
    // slid in, so where they land is measured where it settles
    const afterTrayReveal = (then: () => void) => {
      const check = window.setTimeout(() => {
        if (!trayRevealingRef.current) {
          then();
          return;
        }
        const wait = window.setTimeout(then, readDuration('--duration-move'));
        cleanUp = () => clearTimeout(wait);
      });
      cleanUp = () => clearTimeout(check);
    };
    const launch = () => {
      if (!stopFlights.current.delete(waiting)) return;
      cleanUp();
      // What its thumbnail loaded may be the proxy's copy, if the CDN failed it
      const flights: Flight[] = cards.flatMap(({ id, thumb, own, src }) => {
        if (!thumb?.isConnected) return [];
        const box = thumb.getBoundingClientRect();
        // In a hidden panel (another tab was opened meanwhile): nowhere to fly from
        if (!box.width) return [];
        const from = {
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          radius: parseFloat(getComputedStyle(thumb).borderTopLeftRadius) || 0,
        };
        return [{ id, src: (own && thumb.complete && thumb.currentSrc) || src, from }];
      });
      // Cards whose thumbnail has gone (a search replaced the pools) just appear
      const stay = ids.filter((id) => !flights.some((f) => f.id === id));
      if (stay.length) land(stay);
      if (!flights.length) return;
      let flying = flights.length;
      const stop = launchFlights(
        flights,
        landing,
        (landed) => {
          land(landed);
          flying -= landed.length;
          if (flying === 0) stopFlights.current.delete(stop);
        },
        { onScreenOnly: !pool }
      );
      stopFlights.current.add(stop);
    };
    if (!pool) {
      afterTrayReveal(launch);
      return;
    }
    // Beside the sidebar the workspace scrolls, so the tray can be off screen
    afterTrayReveal(() => {
      if (!trayHidden()) {
        launch();
        return;
      }
      const workspace = workspaceRef.current;
      workspace?.addEventListener('scrollend', launch);
      // On phones only iOS's keyboard scrolls the window, the one way the tray is off
      // screen
      window.addEventListener('scrollend', launch);
      // Where scrollend isn't fired, or the scroll is cut short
      const timer = window.setTimeout(launch, SCROLL_WAIT);
      cleanUp = () => {
        clearTimeout(timer);
        workspace?.removeEventListener('scrollend', launch);
        window.removeEventListener('scrollend', launch);
      };
      boardBoxRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
    });
  }

  function addResultTo(card: CardResult, index: number, tile?: HTMLElement) {
    const item = toItem(card);
    const placed =
      index === boardTargets.length
        ? withTray(graphic, insertTrayCard(graphic.tray, item))
        : type.addCard(graphic, item, index);
    applyPlaced(placed);
    if ('error' in placed || !tile) return;
    const thumb = tile.querySelector('img') ?? undefined;
    flyIn([{ id: item.id, thumb, own: true, src: card.thumb }]);
  }

  // Leaves out any already on the board or in the tray. `button` is the pool, whose
  // thumbnails they fly from.
  function addPool(pool: Pool, button: HTMLElement) {
    // Adding ends a split being made, as the result menu's choices do
    if (splitPicker) setPicking(null);
    const cards = loadablePoolCards(pool);
    if (!cards.length) {
      showToast("Couldn't Load This Pool");
      return;
    }
    const key = (face: CardFace) => `${face.set} ${face.number}`;
    const have = new Set(
      [...boardPlacements.map((p) => p.item), ...graphic.tray.items].flatMap((item) =>
        [item, ...(item.split ? [item.split] : [])].map(key)
      )
    );
    const fresh = cards.flatMap((card, i) => (have.has(key(card)) ? [] : [{ card, i }]));
    const items = fresh.map(({ card }) => toItem(card));
    const placed = importTrayCards(graphic.tray, items);
    const added = items.slice(0, placed.tray.items.length - graphic.tray.items.length);
    // From this render's board, as applyPlaced is
    if (added.length) setGraphic(() => ({ ...graphic, tray: placed.tray }));
    // Nothing new, but some of its cards are in a hidden tray: show it, so the click shows
    // where they are
    else if (
      !graphic.tray.enabled &&
      graphic.tray.items.some((item) => cards.some((c) => key(c) === key(item)))
    ) {
      showTray(true);
    }
    const already = cards.length - fresh.length;
    const failed = pool.cards.length - cards.length;
    showToast(
      [
        ...(added.length ? [`Added ${cardCount(added.length)} to the Card Tray`] : []),
        ...(already ? [`${cardCount(already)} Already on the Board or in the Card Tray`] : []),
        ...(failed ? [`${cardCount(failed)} Couldn't Load`] : []),
        ...placed.errors,
      ].join('\n'),
      { undo: added.length > 0 }
    );
    if (!added.length) return;
    // Not inline: the React Compiler skips a component with a call as an object key
    const addsKey = poolAddsKey(pool);
    setPoolAdds((adds) => ({ ...adds, [addsKey]: added.map((item) => item.id) }));
    const thumbs = [...button.querySelectorAll('img')];
    setFlyingPools((f) => new Set(f).add(pool.name));
    flyIn(
      added.map((item, n) => ({
        id: item.id,
        thumb: thumbs[fresh[n].i % thumbs.length],
        own: fresh[n].i < thumbs.length,
        src: fresh[n].card.thumb,
      })),
      {
        pool: true,
        onDone: () => setFlyingPools((f) => new Set([...f].filter((name) => name !== pool.name))),
      }
    );
  }

  // Once each; the browser caches them
  const preloaded = React.useRef(new Set<string>());
  function preloadPool(pool: Pool) {
    if (pool.filter || preloaded.current.has(pool.name)) return;
    preloaded.current.add(pool.name);
    for (const card of pool.cards.slice(POOL_PREVIEW_CARDS)) {
      const img = new window.Image();
      img.crossOrigin = CARD_IMAGE_CORS;
      img.src = card.thumb;
    }
  }

  const loadablePoolCards = (pool: Pool) =>
    pool.cards.filter((card) => !failedPoolCards.has(resultKey(card)));
  // The cards a pool added last, while every one of them is still in the showing tray and
  // none is flying in: clicking the pool again then takes them back out
  function poolInTray(pool: Pool) {
    const ids = poolAdds[poolAddsKey(pool)];
    if (pool.filter || !ids?.length || !trayShown || flyingPools.has(pool.name)) return null;
    const inTray = new Set(graphic.tray.items.map((i) => i.id));
    return ids.every((id) => inTray.has(id)) ? ids : null;
  }

  function removePool(pool: Pool, ids: string[], button: HTMLElement) {
    const spot = landing();
    const from = ids.map((id) => {
      const box = spot(id);
      return box && onScreen(box) ? box : null;
    });
    const gone = new Set(ids);
    // Its entry in poolAdds stays: undoing the removal brings the cards back with the same
    // ids, so it reads Remove again
    setPicking((p) => (p && gone.has(p.id) ? null : p));
    setGraphic(() => ({
      ...graphic,
      tray: mapTray(graphic.tray, (i) => (gone.has(i.id) ? null : i)),
    }));
    setSelectedId((selected) => (selected && gone.has(selected) ? null : selected));
    showToast(removedMessage(ids.length), { undo: true });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // By its place in the pool's preview, since the pool may have added only some of its
    // cards; past it, the preview's again in turn, as they flew in
    const thumbs = [...button.querySelectorAll('img')];
    const cards = loadablePoolCards(pool);
    const placeOf = (id: string) => {
      const item = graphic.tray.items.find((i) => i.id === id);
      return cards.findIndex((c) => c.set === item?.set && c.number === item?.number);
    };
    const thumbOf = (id: string) => {
      const at = placeOf(id);
      return at < 0 ? thumbs.at(-1) : thumbs[at % thumbs.length];
    };
    const flights: Flight[] = ids.flatMap((id, i) => {
      const thumb = thumbOf(id);
      const box = from[i];
      if (!thumb || !box) return [];
      const at = placeOf(id);
      const own = thumbs[at] && thumb.complete && thumb.currentSrc;
      return [{ id, src: own || cards[at]?.thumb || thumb.src, from: box }];
    });
    if (!flights.length) return;
    // Gone, if the pools closed meanwhile
    const back = () => (id: string) => {
      const thumb = thumbOf(id);
      if (!thumb?.isConnected) return null;
      const box = thumb.getBoundingClientRect();
      if (!box.width) return null;
      return {
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
        radius: parseFloat(getComputedStyle(thumb).borderTopLeftRadius) || 0,
      };
    };
    let flying = flights.length;
    const stop = launchFlights(
      flights,
      back,
      (landed) => {
        flying -= landed.length;
        if (flying === 0) stopFlights.current.delete(stop);
      },
      // They wait where they were in the tray, since the cards themselves are gone
      { showWaiting: true }
    );
    stopFlights.current.add(stop);
  }

  // Flushed, so the field can take focus. Not on touch screens: a double tap there would
  // unfold a folded sidebar and bring up the keyboard over the board.
  function findCards() {
    if (matchMedia('(pointer: coarse)').matches) return;
    const pick = lastPick.current;
    if (pick && releaseAt.current - pick.at <= Konva.dblClickWindow) return;
    flushSync(() => {
      setTab('add');
      setSidebarHidden(false);
      setSidebarFolded(false);
    });
    searchInputRef.current?.focus();
  }

  // The pools close with it, so focus goes to the search field rather than being lost (not
  // on touch screens, where it would bring up the keyboard). A split being made keeps
  // going: listing a set is a way to find its bottom card.
  function filterToSet(set: string) {
    const options = { ...searchOptions, sets: [set] };
    setQuery('');
    setSearchOptions(options);
    search('', options);
    if (!matchMedia('(pointer: coarse)').matches) {
      searchInputRef.current?.focus({ preventScroll: true });
    }
  }

  function pickResult(card: CardResult, tile?: HTMLElement) {
    if (picking && pickingCard) {
      const face = toFace(card);
      updateCard(picking.id, (i) =>
        picking.part === 'top' ? { ...i, ...face } : { ...i, split: face }
      );
      setPicking(null);
      return;
    }
    addResultTo(card, targetIndex, tile);
  }

  function viewResult({ card, tile }: ResultMenu) {
    const thumb = (tile.querySelector('img') ?? tile).getBoundingClientRect();
    setViewing({
      faces: [toFace(card)],
      from: {
        x: thumb.left + thumb.width / 2,
        y: thumb.top + thumb.height / 2,
        height: thumb.height,
      },
      returnTo: tile,
    });
  }

  function openResultFlyout(focus: boolean) {
    flushSync(() => setResultFlyout(true));
    if (focus) resultMenuRef.current?.querySelector<HTMLElement>('[data-flyout] button')?.focus();
  }

  // Escape is handled with the outside press
  const onResultMenuKey = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const flyout = target.closest<HTMLElement>('[data-flyout]');
    const scope = flyout ?? resultMenuRef.current;
    if (!scope) return;
    const items = [...scope.querySelectorAll<HTMLElement>('[role=menuitem]')].filter(
      (el) => flyout || !el.closest('[data-flyout]')
    );
    const at = items.indexOf(target);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      items[(at + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    }
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      items[e.key === 'Home' ? 0 : items.length - 1]?.focus();
    }
    if (e.key === 'ArrowRight' && target.hasAttribute('aria-haspopup')) {
      e.preventDefault();
      openResultFlyout(true);
    }
    if (e.key === 'ArrowLeft' && flyout) {
      e.preventDefault();
      setResultFlyout(false);
      resultAddToRef.current?.focus();
    }
  };

  function openResultMenu(card: CardResult, tile: HTMLElement, x: number, y: number) {
    setResultFlyout(false);
    setResultMenu({ card, tile, of: results, x, y });
  }

  function dropResult(card: CardResult, clientX: number, clientY: number) {
    const stage = stageRef.current;
    if (!stage) return;
    const box = stage.container().getBoundingClientRect();
    if (clientX < box.left || clientX > box.right || clientY < box.top || clientY > box.bottom) {
      return;
    }
    const point = {
      x: (clientX - box.left) / scale - boardLeft,
      y: (clientY - box.top) / scale,
    };
    // Beside a narrower board, over nothing (the stage is as wide as the card tray)
    if (point.y <= BOARD_HEIGHT && (point.x < 0 || point.x > width)) return;
    // The selected card is drawn over them all, so the last card under the pointer in that
    // order is the top one
    const under = selectedLast(placements, selectedId).findLast(
      (p) =>
        point.x >= p.x && point.x <= p.x + p.width && point.y >= p.y && point.y <= p.y + p.height
    );
    if (under) {
      setSelectedId(under.item.id);
      setCardMenu({
        id: under.item.id,
        x: clientX - box.left,
        y: clientY - box.top,
        dropped: { card, point },
      });
      return;
    }
    applyPlaced(dropAt(toItem(card), point));
  }

  async function renderBlob() {
    const stage = stageRef.current;
    if (!stage) return null;
    setSelectedId(null);
    // A card tray sliding in or out finishes first, so none of it is half drawn
    flushSync(trayReveal.finish);
    // Cards still flying in from the sidebar land now, so they're in the image
    stopFlights.current.forEach((stop) => stop());
    await Promise.allSettled(
      [...boardPlacements, ...(exportTray ? trayPlacements : [])]
        .flatMap(({ item }) => [item.image, ...(item.split ? [item.split.image] : [])])
        .map(loadImage)
    );
    await document.fonts.ready;
    // Let React draw the cards whose images just finished loading
    await new Promise((resolve) => setTimeout(resolve, 100));
    return drawExport(stage, graphic, exportTray);
  }

  const exportPng = () =>
    whileWorking('export', async () => {
      const blob = await renderBlob();
      if (!blob) return false;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tierbinder-${graphic.kind}.png`;
      a.click();
      // Later, since iOS Safari reads the file after the click returns
      setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY);
      return true;
    });

  // The clipboard gets the image as a promise inside the click, since Safari refuses a
  // write made after an await
  const copyPng = () =>
    whileWorking('copy', async () => {
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': renderBlob().then(existing),
          }),
        ]);
        return true;
      } catch {
        showToast(
          shareSheet ? "Couldn't Copy; Use Share Image" : "Couldn't Copy; Use Export Image"
        );
        return false;
      }
    });

  // The same functions every render, so what they're given to only redraws when what it
  // shows changes
  const resultHandlers = useStableHandlers({
    onPick: pickResult,
    onMenu: openResultMenu,
    onDrop: dropResult,
    onBroken: (card: CardResult) =>
      setUnshown((u) => ({
        of: results,
        keys: new Set([...(u.of === results ? u.keys : []), resultKey(card)]),
      })),
  });
  const cardHandlers = useStableHandlers({
    onSelect: selectCard,
    onCardMenu: (id: string, x: number, y: number) => setCardMenu({ id, x, y }),
    onFindCards: findCards,
  });
  const boardHandlers = useStableHandlers({
    onChange: (next: Graphic) => setGraphic(() => next),
    onCardDrop: boardCardDrop,
    cardDragWidth,
    onPickTarget: pickTargetOnBoard,
    onEditSetting: (key: string) => {
      setTab('customize');
      setSidebarHidden(false);
      setSettingsFocus((f) => ({ key, n: (f?.n ?? 0) + 1 }));
    },
  });
  const trayHandlers = useStableHandlers({
    onCardDrop: trayCardDrop,
    onPick: () => pickTargetOnBoard(boardTargets.length, true),
    // An open card menu would no longer point at its card
    onPan: (next: number) => {
      setTrayPan(next);
      setCardMenu(null);
    },
    onTrayMenu: (x: number, y: number) => setCardMenu({ id: TRAY_MENU, x, y }),
  });
  const settingsHandlers = useStableHandlers({ onNotify: showToast });

  // In the row under the search, and on phones also in the pinned search once that row has
  // gone under it, so where a tapped result goes stays in sight
  const showAddTo = (!picking || splitPicker) && targets.length > 1;
  const addToPicker = (swatchOnly: boolean) => (
    <Dropdown
      swatchOnly={swatchOnly}
      label="Add to"
      hideLabel
      chevron={false}
      value={targetIndex}
      options={targets.map((t, i) => ({
        value: i,
        label: t.name.replaceAll('\n', ' '),
        color: t.color,
        // The tray's color is a shade of the board, so it gets a stroke
        outlined: 'outlined' in t && t.outlined,
      }))}
      current={
        splitPicker && pickingCard
          ? {
              label: `Splitting ${pickingCard.name}`,
              color: SPLIT_SWATCH,
              shape: 'card',
            }
          : undefined
      }
      onChange={(i) => {
        setTarget(i);
        if (splitPicker) setPicking(null);
      }}
    />
  );

  const topBar = (
    <header
      inert={viewing !== null}
      className={`${styles.top} ${topRise === 1 ? styles.topFolded : ''}`}
      style={
        topRise > 0 && topRise < 1
          ? {
              marginTop: `calc((var(--tb-top-height) + env(safe-area-inset-top)) * ${-topRise})`,
            }
          : undefined
      }
    >
      <Link href="/" className={styles.brand}>
        <Logo />
      </Link>
    </header>
  );

  return (
    // On narrow screens the column dissolves (Editor.module.css): the header stays at the
    // top, then the board, then the sidebar
    <>
      <div
        ref={pageRef}
        className="tierbinder-page w-full h-full flex flex-col beside:flex-row text-body"
      >
        {/* For screen readers' heading list: the logo is an image, and hides with the
        sidebar */}
        <h1 className="sr-only">TierBinder</h1>
        {logoMounted && (
          <button
            ref={floatingLogoRef}
            type="button"
            className={`${styles.floatingBrand} ${logoLeaving ? styles.floatingBrandLeaving : ''}`}
            // A pointer shortcut only: the show button at the bottom left is the one
            // keyboards and screen readers get, so the same control isn't met twice
            tabIndex={-1}
            aria-hidden
            title={`Show sidebar (${SIDEBAR_SHORTCUT()})`}
            inert={viewing !== null || logoLeaving}
            onClick={toggleSidebar}
          >
            <LogoMark />
          </button>
        )}
        <div role="status" className="sr-only">
          {boardNews && <p key={boardNews.n}>{boardNews.text}</p>}
        </div>
        {/* A live region that's always there: one that appears with its text in it is often
        not read out */}
        <div role="status" className="sr-only">
          {/* A new element for each showing, so the same message again is read again */}
          {toast && !toast.closing && (
            <p key={toast.n}>
              {toast.message}
              {toast.undo && ` (${UNDO_KEY()} to undo)`}
            </p>
          )}
        </div>
        {toast && (
          <div
            // A new element for each new message, so it plays its entrance
            key={toast.id}
            className={`${styles.toast} tierbinder-popup ${toast.closing ? styles.toastClosing : ''}`}
            data-undo={(toast.undo === 'armed' && !toast.closing) || undefined}
            onPointerEnter={() => setHeldToast(toast.id)}
            onPointerLeave={() => setHeldToast(null)}
            onFocus={() => setHeldToast(toast.id)}
            onBlur={() => setHeldToast(null)}
          >
            {/* Read from the live region above */}
            <span aria-hidden>{toast.message}</span>
            {toast.undo === 'armed' && !toast.closing && (
              <Button
                variant="text"
                className={styles.toastUndo}
                aria-label={`Undo: ${toast.message.split('\n')[0]}`}
                onClick={() => {
                  // Focus goes to the board, not lost with the button
                  boardBoxRef.current?.focus({ preventScroll: true });
                  stepHistory(true);
                  setHeldToast(null);
                  setToast((t) => (t ? { ...t, closing: true, undo: undefined } : t));
                }}
              >
                Undo
              </Button>
            )}
          </div>
        )}
        {sidebarCollapsed && (
          <button
            ref={showSidebarRef}
            type="button"
            className={`${styles.sidebarToggle} ${styles.showSidebar}`}
            inert={viewing !== null}
            aria-label="Show sidebar"
            title={`Show sidebar (${SIDEBAR_SHORTCUT()})`}
            aria-keyshortcuts="Control+\ Meta+\"
            aria-controls="sidebar-column"
            onClick={toggleSidebar}
          >
            <span aria-hidden className={styles.sidebarIcon} />
          </button>
        )}
        {/* Under b8 it's first in the page, so the order the page is in is the order Tab and
        screen readers go through it */}
        {!wide && topBar}
        {/* Keyed, so switching moves the halves without remounting the board */}
        {(wide ? SIDE_FIRST : BOARD_FIRST).map((part) =>
          part === 'side' ? (
            <div
              key="side"
              id="sidebar-column"
              ref={sideColumnRef}
              className={`${styles.sideColumn} ${sidebarCollapsed ? styles.sideColumnHidden : ''}`}
              inert={viewing !== null}
            >
              {/* On touch screens it's in the sidebar instead, scrolling away with it */}
              {wide && !touch && topBar}
              <SidebarHandle />
              <aside
                id="sidebar"
                ref={sideRef}
                className={`${styles.side} ${folded ? styles.sideFolded : ''} flex flex-col flex-1 min-w-0 min-h-0`}
                data-one-scroll={(wide && touch) || undefined}
                onScroll={onSideScroll}
                style={
                  foldingSideHeight !== null
                    ? { flex: 'none', height: foldingSideHeight }
                    : undefined
                }
              >
                {wide && touch && topBar}
                <div
                  ref={sideHeadRef}
                  className={`${styles.sideHead} flex gap-2 items-center`}
                  data-scrolled={panelScrolled || undefined}
                  // A pointer shortcut: the bar's button is the one keyboards and screen
                  // readers get
                  onClick={(e) => {
                    if (folded && !(e.target as Element).closest('button')) foldSidebar();
                  }}
                >
                  {/* The nav stays mounted, hidden */}
                  {folded && (
                    <div className={`${styles.foldedBrand} flex flex-1 min-w-0`}>
                      <Logo />
                    </div>
                  )}
                  <div
                    className="flex-1 min-w-0"
                    hidden={folded}
                    style={
                      fold > 0 ? { opacity: Math.min(1, (1 - fold) / (fadeShare || 1)) } : undefined
                    }
                  >
                    <RadioBar
                      id={TAB_PREFIX}
                      label="Editor sections"
                      options={TABS}
                      value={tab}
                      onChange={(next, clicked) => {
                        // Even the tab showing opens a folded sidebar
                        setSidebarFolded(false);
                        // In this click, so a phone brings up its keyboard. Switching to
                        // the tab doesn't focus the search, nor do the arrow keys.
                        if (next === 'add' && clicked && tab === 'add') {
                          searchInputRef.current?.focus();
                          return;
                        }
                        setTab(next);
                      }}
                      onFullWidth={fitSidebarToNav}
                    />
                  </div>
                  {/* For touch screens without a keyboard, as Ctrl+\ is for the rest */}
                  {wide && (
                    <Button
                      ref={hideSidebarRef}
                      type="button"
                      variant="quiet"
                      className={styles.foldButton}
                      aria-label="Hide sidebar"
                      title={`Hide sidebar (${SIDEBAR_SHORTCUT()})`}
                      aria-keyshortcuts="Control+\ Meta+\"
                      aria-controls="sidebar-column"
                      onClick={toggleSidebar}
                    >
                      <span aria-hidden className={styles.sidebarIcon} />
                    </Button>
                  )}
                  {!wide && (
                    <Button
                      type="button"
                      variant="quiet"
                      className={styles.foldButton}
                      // One name; aria-expanded says which way it is
                      aria-label="Sidebar"
                      aria-controls="sidebar"
                      title={sidebarFolded ? 'Expand sidebar' : 'Collapse sidebar'}
                      aria-expanded={!sidebarFolded}
                      onClick={foldSidebar}
                      // `translate`, which the button doesn't transition, unlike its
                      // pressed `transform`
                      style={
                        fold > 0 && !folded
                          ? { translate: `0 ${-foldHeights.shift * fold}px` }
                          : undefined
                      }
                    >
                      <span
                        aria-hidden
                        className={`${styles.foldIcon} ${sidebarFolded ? styles.foldIconUp : ''}`}
                      />
                    </Button>
                  )}
                </div>

                {/* The panels stay mounted, so tabbing away keeps a search or import text.
                min-w-0 so the results scroll instead of widening the sidebar. */}
                <section
                  role="tabpanel"
                  id={panelId(TAB_PREFIX, 'add')}
                  aria-labelledby={tabId(TAB_PREFIX, 'add')}
                  hidden={tab !== 'add'}
                  onScroll={onPanelScroll('add')}
                  className="tierbinder-panel flex flex-col gap-(--tb-section-gap) min-w-0 beside:flex-1 beside:min-h-0 beside:overflow-y-auto"
                >
                  <h2 className="sr-only">Add Cards</h2>
                  <div
                    ref={searchSectionRef}
                    className={`flex flex-col gap-3 min-w-0 ${showingResults ? 'beside:flex-1 beside:min-h-0' : ''}`}
                  >
                    <h3 id="card-search-heading" className="tierbinder-heading">
                      Add a Card
                    </h3>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        search(query);
                        // The keyboard would stay up over the results; beside the board it
                        // doesn't cover them
                        if (touch && !wide) searchInputRef.current?.blur();
                      }}
                      className={`${styles.searchRow} flex gap-3`}
                      data-pinned={(oneScroll && searchShown) || undefined}
                      data-stuck={pinnedTarget || undefined}
                    >
                      <label className={styles.search}>
                        <span className={styles.searchIcon} aria-hidden />
                        <input
                          ref={searchInputRef}
                          className="tierbinder-field"
                          aria-labelledby="card-search-heading"
                          // Card names aren't real words: don't let phones "fix" them. Nor
                          // offer to fill them in: Safari reads "Card name" as a contact's
                          // name and ignores autoComplete="off", but not a field named
                          // search.
                          autoCorrect="off"
                          autoCapitalize="off"
                          autoComplete="off"
                          name="search"
                          spellCheck={false}
                          enterKeyHint="search"
                          placeholder="Card name"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            // Typing after a clear starts search mode again
                            if (e.target.value) setSearchEngaged(true);
                            if (!e.target.value.trim()) search('');
                          }}
                        />
                        {query && (
                          <button
                            type="button"
                            className="tierbinder-clear"
                            aria-label="Clear search"
                            title="Clear search"
                            onClick={() => {
                              // In the click, so a phone brings up its keyboard
                              searchInputRef.current?.focus({ preventScroll: true });
                              setSearchEngaged(false);
                              const clear = () => {
                                setQuery('');
                                search('');
                              };
                              // The results go once it's back at its top, or the scroll
                              // would be cut short
                              const side = sideRef.current;
                              if (oneScroll && side) toTopThen(side, clear);
                              else clear();
                            }}
                          >
                            <span aria-hidden />
                          </button>
                        )}
                      </label>
                      {oneScroll && showAddTo && (
                        <div
                          className={styles.pinnedTarget}
                          data-shown={pinnedTarget || undefined}
                          inert={!pinnedTarget}
                        >
                          {addToPicker(true)}
                        </div>
                      )}
                      <Button variant="primary">Search</Button>
                    </form>
                    <div className="flex flex-wrap gap-3 items-center">
                      <div className="flex flex-1 min-w-0 gap-3 items-center">
                        <SearchFilters
                          options={searchOptions}
                          colors={tickColors}
                          onChange={changeSearchOptions}
                        />
                        {showAddTo && addToPicker(false)}
                      </div>
                      {searchShown && shownResults.length > 0 && (
                        <div className="ml-auto">
                          <StepSlider
                            label="Thumbnail size"
                            value={resultSize}
                            options={RESULT_SIZES}
                            onChange={setResultSize}
                            startIcon="/card-small.svg"
                            endIcon="/card-large.svg"
                          />
                        </div>
                      )}
                      {SORT_BUTTON && searchShown && (
                        <Button
                          type="button"
                          variant="icon"
                          className={shownResults.length > 0 ? undefined : 'ml-auto'}
                          aria-label={`Sort: ${sortDirection}`}
                          title={`Sort: ${sortDirection}`}
                          onClick={() =>
                            changeSearchOptions({
                              ...searchOptions,
                              reverse: !searchOptions.reverse,
                            })
                          }
                        >
                          <span
                            aria-hidden
                            className={`${styles.sortIcon} ${searchOptions.reverse ? styles.reversed : ''}`}
                          />
                        </Button>
                      )}
                    </div>
                    {searchError && !importing && !searching && (
                      <p role="alert" className="text-(--tb-muted)">
                        {searchError}
                      </p>
                    )}
                    {noResults && !importing && !searching && (
                      <div role="status" className="flex flex-col gap-3">
                        <div className="flex flex-col gap-1">
                          <p className="font-semibold">No Cards Found</p>
                          {(noResults.query || noResults.sets.length > 0) && (
                            <p className="text-(--tb-muted)">
                              {noResults.query && `For “${noResults.query}”`}
                              {noResults.query && noResults.sets.length > 0 && ' '}
                              {noResults.sets.length > 0 &&
                                `${noResults.query ? 'in' : 'In'} ${new Intl.ListFormat('en').format(noResults.sets)}`}
                            </p>
                          )}
                        </div>
                        {noResults.sets.length > 0 && (
                          <Button
                            type="button"
                            className="self-start"
                            onClick={() => changeSearchOptions({ ...searchOptions, sets: [] })}
                          >
                            {noResults.query ? 'Search All Sets' : 'Clear Sets'}
                          </Button>
                        )}
                      </div>
                    )}
                    {picking && pickingCard && !splitPicker && (
                      <p className="flex gap-3 items-center">
                        {picking.part === 'top'
                          ? pickingCard.split
                            ? `Replacing the Top Half (${pickingCard.name})`
                            : `Replacing ${pickingCard.name}`
                          : pickingCard.split
                            ? `Replacing the Bottom Half (${pickingCard.split.name})`
                            : `Splitting ${pickingCard.name}: Pick the Bottom Card`}
                        <Button onClick={() => setPicking(null)}>Cancel</Button>
                      </p>
                    )}
                    {/* Making a split card shows only on the Add to picker; this says it */}
                    <p role="status" className="sr-only">
                      {splitPicker && pickingCard
                        ? `Splitting ${pickingCard.name}: pick the bottom card from the results, or a tier to cancel.`
                        : ''}
                    </p>
                    {/* The skeleton and results are visual; this says what they show */}
                    <p role="status" className="sr-only">
                      {showingSkeleton
                        ? 'Searching…'
                        : showingResults
                          ? `${shownResults.length} cards`
                          : ''}
                    </p>
                    {(showingResults || showingSkeleton) && (
                      <SearchResults
                        results={results}
                        shown={shownResults}
                        searching={showingSkeleton}
                        size={resultSize}
                        scroller={oneScroll ? sideRef : null}
                        {...resultHandlers}
                      />
                    )}
                  </div>

                  {!searchShown && (
                    <div className="flex flex-col gap-3">
                      <h3 className="tierbinder-heading">Featured Card Pools</h3>
                      {FEATURED_POOLS.map((pool) => {
                        const inTray = poolInTray(pool);
                        const action = pool.filter ? 'filter' : inTray ? 'remove' : 'add';
                        return (
                          <button
                            key={pool.name}
                            type="button"
                            className={styles.pool}
                            aria-label={`${pool.name}: ${POOL_ACTIONS[action].aria}`}
                            // So they fly showing their own picture rather than an empty
                            // one
                            onPointerEnter={() => preloadPool(pool)}
                            onFocus={() => preloadPool(pool)}
                            onClick={(e) => {
                              // A double click's second click would take straight back what
                              // its first added (under reduced motion nothing flies to wait
                              // for)
                              if (e.detail > 1 && !pool.filter) return;
                              if (pool.filter) filterToSet(pool.filter);
                              else if (inTray) removePool(pool, inTray, e.currentTarget);
                              else addPool(pool, e.currentTarget);
                            }}
                          >
                            <span className={`${styles.poolName} text-caption`}>
                              <span className="font-semibold">{pool.name}</span>
                              <span className={styles.poolAction} aria-hidden>
                                <span className={styles.poolIcon} data-action={action} />
                                {POOL_ACTIONS[action].label}
                              </span>
                            </span>
                            {/* A fixed number of columns, so every pool's cards are the same
                            size */}
                            <span
                              className={styles.poolCards}
                              style={
                                {
                                  '--pool-columns': POOL_PREVIEW_CARDS,
                                  '--card-ratio': `${CARD_WIDTH} / ${CARD_HEIGHT}`,
                                } as React.CSSProperties
                              }
                            >
                              {poolPreview(pool).map((card) => (
                                // eslint-disable-next-line @next/next/no-img-element -- remote thumbnails, as in the results
                                <img
                                  key={`${card.set}-${card.number}`}
                                  src={card.thumb}
                                  crossOrigin={CARD_IMAGE_CORS}
                                  alt={`${card.name} (${card.set} ${card.number})`}
                                  title={`${card.name} (${card.set} ${card.number})`}
                                  className={styles.poolCard}
                                  onLoad={(e) => {
                                    e.currentTarget.dataset.loaded = '';
                                  }}
                                  loading="lazy"
                                  draggable={false}
                                  // A long press shows no image menu (Android's "Download
                                  // image"): the pool is a button. A mouse's right-click
                                  // keeps the browser's.
                                  onContextMenu={(e) => {
                                    const { pointerType } = e.nativeEvent as PointerEvent;
                                    if (pointerType && pointerType !== 'mouse') e.preventDefault();
                                  }}
                                  // The CDN occasionally fails a load; retry once through
                                  // the proxy, and if that fails too, a placeholder takes
                                  // its place
                                  onError={(e) => {
                                    const proxy = proxied(card.thumb);
                                    if (!e.currentTarget.src.endsWith(proxy))
                                      e.currentTarget.src = proxy;
                                    else
                                      setFailedPoolCards((failed) =>
                                        new Set(failed).add(resultKey(card))
                                      );
                                  }}
                                />
                              ))}
                              {Array.from(
                                { length: POOL_PREVIEW_CARDS - poolPreview(pool).length },
                                (_, i) => (
                                  <span
                                    key={`empty-${i}`}
                                    className={styles.poolCard}
                                    aria-hidden
                                  />
                                )
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!searchShown && (
                    <div className="flex flex-col gap-3">
                      <h3 className="tierbinder-heading">Advanced</h3>
                      <div className="flex flex-col">
                        <Button
                          id="bulk-import-label"
                          variant="tertiary"
                          className="self-start"
                          aria-expanded={importing}
                          aria-controls="bulk-import"
                          onClick={() => {
                            setImporting(!importing);
                            // So it isn't left opening off screen under a phone's board
                            if (!importing && importRef.current) followOpen(importRef.current);
                          }}
                        >
                          Bulk Import
                          <span aria-hidden className={styles.disclosureChevron} />
                        </Button>
                        <div
                          ref={importRef}
                          id="bulk-import"
                          className={`${styles.reveal} ${importing ? styles.revealed : ''}`}
                          inert={!importing}
                        >
                          <div>
                            <div className="flex flex-col gap-3 pt-3">
                              <textarea
                                rows={10}
                                aria-labelledby="bulk-import-label"
                                autoCorrect="off"
                                autoCapitalize="off"
                                spellCheck={false}
                                className="tierbinder-field font-mono"
                                placeholder={
                                  'Pikachu ex SSP 57\n# Goated\nMew ex MEW 151\nAlakazam\n# Solid\nDragapult ex TWM 130'
                                }
                                value={importText}
                                onChange={(e) => setImportText(e.target.value)}
                              />
                              <Button
                                variant="primary"
                                size="large"
                                className="b7:self-start"
                                onClick={runImport}
                                disabled={busy || !importText.trim()}
                              >
                                Import
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </section>

                <section
                  role="tabpanel"
                  id={panelId(TAB_PREFIX, 'customize')}
                  aria-labelledby={tabId(TAB_PREFIX, 'customize')}
                  hidden={tab !== 'customize'}
                  onScroll={onPanelScroll('customize')}
                  className="tierbinder-panel flex flex-col gap-(--tb-section-gap) min-w-0 beside:flex-1 beside:min-h-0 beside:overflow-y-auto"
                >
                  <h2 className="sr-only">Customize</h2>
                  <div className="flex flex-col gap-3">
                    <h3 className="tierbinder-heading">Board</h3>
                    <div className="tierbinder-pair">
                      <Dropdown
                        label="Type"
                        prop
                        value={doc.kind}
                        options={GRAPHIC_TYPES.map((t) => ({
                          value: t.kind,
                          label: t.label,
                          icon: t.icon,
                        }))}
                        onChange={(kind) => {
                          if (kind !== doc.kind) showBoard(kind);
                        }}
                      />
                      {shapeSetting}
                    </div>
                    {/* In a row of its own, so it's only as wide as its words */}
                    <div className="flex">
                      <ClearButton
                        secondary
                        choices={boardClears}
                        // Nothing left to clear: the button's disabled, so focus goes to
                        // the board
                        onEmptied={() => boardBoxRef.current?.focus({ preventScroll: true })}
                      >
                        Clear Board
                      </ClearButton>
                    </div>
                  </div>
                  <type.Settings
                    graphic={graphic}
                    onChange={setGraphic}
                    focus={settingsFocus}
                    {...settingsHandlers}
                  />
                  <div className="flex flex-col gap-3">
                    <h3 className="tierbinder-heading">Style</h3>
                    <type.BoardSettings
                      graphic={graphic}
                      onChange={setGraphic}
                      focus={settingsFocus}
                      {...settingsHandlers}
                    />
                  </div>
                  <div ref={traySectionRef} className="flex flex-col">
                    <h3 className="tierbinder-heading flex flex-col">
                      <Toggle
                        checked={graphic.tray.enabled}
                        onChange={(on) => {
                          showTray(on);
                          // On phones the tray growing under the board moves the sidebar
                          // down too, and the panel follows that as well
                          if (on && traySectionRef.current) followOpen(traySectionRef.current);
                        }}
                        heading
                      >
                        Card Tray
                      </Toggle>
                    </h3>
                    <div
                      className={`${styles.reveal} ${graphic.tray.enabled ? styles.revealed : ''}`}
                      inert={!graphic.tray.enabled}
                    >
                      <div>
                        <div className="flex flex-col gap-3 pt-3">
                          <div className="tierbinder-pair">
                            <ColorField
                              name="Tray Color"
                              label="Card tray color"
                              value={graphic.tray.color}
                              onChange={(color) =>
                                setGraphic((g) => ({ ...g, tray: { ...g.tray, color } }))
                              }
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section
                  role="tabpanel"
                  id={panelId(TAB_PREFIX, 'save')}
                  aria-labelledby={tabId(TAB_PREFIX, 'save')}
                  hidden={tab !== 'save'}
                  onScroll={onPanelScroll('save')}
                  // grow: it fills the sidebar, so the credits under it sit at the foot
                  className="tierbinder-panel flex flex-col gap-(--tb-section-gap) min-w-0 grow beside:flex-1 beside:min-h-0 beside:overflow-y-auto"
                >
                  <h2 className="sr-only">Save &amp; Share</h2>
                  <div className="flex flex-col gap-3">
                    <h3 className="tierbinder-heading">Image</h3>
                    <div className="flex flex-wrap gap-3">
                      {shareSheet ? (
                        <Button
                          variant="primary"
                          size="large"
                          onClick={shareImage}
                          disabled={busy}
                          aria-busy={working === 'share'}
                        >
                          <Done done={done?.kind === 'share'} label="Shared">
                            <span aria-hidden className={styles.buttonIcon} data-icon="share" />
                            Share Image
                          </Done>
                        </Button>
                      ) : (
                        <Button
                          variant="primary"
                          size="large"
                          onClick={exportPng}
                          disabled={busy}
                          aria-busy={working === 'export'}
                        >
                          <Done done={done?.kind === 'export'} label="Exported">
                            <span aria-hidden className={styles.buttonIcon} data-icon="download" />
                            Export Image
                          </Done>
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="large"
                        onClick={copyPng}
                        disabled={busy}
                        aria-busy={working === 'copy'}
                      >
                        <Done done={done?.kind === 'copy'} label="Copied">
                          Copy Image
                        </Done>
                      </Button>
                    </div>
                    <div className="tierbinder-pair">{shapeSetting}</div>
                    {trayShown && (
                      <Toggle checked={includeTray} onChange={setIncludeTray}>
                        Include Card Tray in Export
                      </Toggle>
                    )}
                  </div>
                  <div className="flex flex-col gap-3">
                    <HeadingInfo heading="Share Board" label="About sharing the board">
                      Share a link so someone else can edit their own copy of this board.
                    </HeadingInfo>
                    <Button
                      variant="secondary"
                      size="large"
                      className="self-start"
                      onClick={shareSheet ? shareBoardLink : copyLink}
                      aria-busy={working === 'link'}
                    >
                      <Done done={done?.kind === 'link'} label={shareSheet ? 'Shared' : 'Copied'}>
                        {shareSheet ? 'Share Board Link' : 'Copy Board Link'}
                      </Done>
                    </Button>
                  </div>
                  {/* The check and its word are in the button, which isn't read out when its
                  contents change */}
                  <p role="status" className="sr-only">
                    {done && (
                      <span key={done.n}>
                        {done.kind === 'link' && shareSheet ? LINK_SHARED : DONE_WORDS[done.kind]}
                      </span>
                    )}
                  </p>
                </section>

                {/* Under Save & Share only, so the other tabs keep the height */}
                <footer ref={footRef} className={styles.foot} hidden={footHidden}>
                  <Credits />
                </footer>
              </aside>
            </div>
          ) : (
            <div
              key="board"
              ref={workspaceRef}
              className={`${styles.canvas} ${sidebarCollapsed ? styles.canvasCollapsed : ''} ${fold > 0 ? styles.canvasFolded : ''} flex-none beside:flex-1 min-w-0 beside:overflow-y-auto p-4 flex flex-col`}
              // As the top bar rises away, this takes over the status bar's inset
              style={
                topRise > 0
                  ? {
                      paddingTop: `calc(var(--spacing-4) + env(safe-area-inset-top) * ${topRise})`,
                    }
                  : undefined
              }
              inert={viewing !== null}
            >
              {/* Under b8 the toolbar takes the page's width, so a board narrowed to fit its
              height share doesn't wrap the toolbar, which would narrow the board further */}
              <div
                ref={boardRef}
                className="flex flex-col gap-4 self-stretch beside:self-auto"
                style={wide ? { width: stageWidth * scale } : undefined}
              >
                {/* For screen readers, to whom the canvas is one image */}
                <div className="sr-only">
                  <h2>{type.label}</h2>
                  <p id="board-keys">
                    Arrow keys pick a card, Alt and the arrow keys move it, Enter opens its menu,
                    Delete removes it; with no card picked, the menu key or Shift+F10 opens the
                    board&apos;s menu
                  </p>
                  <ul>
                    {describeBoard(graphic).map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
                <div
                  ref={boardBoxRef}
                  // An application, so screen readers pass the arrows on; what's on it is
                  // in the list before it
                  tabIndex={0}
                  role="application"
                  aria-roledescription="board"
                  aria-label={type.label}
                  aria-describedby="board-keys"
                  data-selected={selectedShown ? '' : undefined}
                  onKeyDown={onBoardKey}
                  className={`${styles.boardBox} self-center relative`}
                  style={{ width: stageWidth * scale }}
                >
                  <Stage
                    ref={(stage) => {
                      stageRef.current = stage;
                    }}
                    width={stageWidth * scale}
                    // So the board, centered over a wider card tray, starts at x = 0
                    x={boardLeft * scale}
                    height={BOARD_HEIGHT * scale + TRAY_GAP * trayOpen + shownTrayHeight * scale}
                    scaleX={scale}
                    scaleY={scale}
                    // Before the press below can deselect it. Not while a replacement is
                    // being picked, which keeps its card selected.
                    onPointerDown={(e) => {
                      pressSelection.current = selectedShown && !picking ? selectedId : null;
                      // Before the card's own press selects it. Only a mouse's main button,
                      // so a right-click, a long press or a tap still selects.
                      const pick = lastPick.current;
                      reselectBlocked.current =
                        pick &&
                        e.evt.pointerType === 'mouse' &&
                        e.evt.button === 0 &&
                        e.evt.timeStamp - pick.at <= Konva.dblClickWindow
                          ? pick.id
                          : null;
                      startBoardPress(e);
                    }}
                    onPointerUp={(e) => {
                      releaseAt.current = e.evt.timeStamp;
                    }}
                    // A card's and the tray's own menus prevent this one. With the pen or
                    // eraser, and off the board itself, the browser's shows.
                    onContextMenu={(e) => {
                      const pointer = e.target.getStage()?.getPointerPosition();
                      if (
                        e.evt.defaultPrevented ||
                        !onBoardPart(e) ||
                        tool !== DEFAULT_TOOL ||
                        !pointer ||
                        !onBoardAt(pointer.x, pointer.y)
                      )
                        return;
                      e.evt.preventDefault();
                      cancelBoardPress();
                      if (boardLongPressed.current) return;
                      const opened = openBoardMenu(pointer.x, pointer.y);
                      // Android's own long press can come before the timer: the tap its
                      // finger ends with doesn't also pick the tier
                      const { pointerType } = e.evt as unknown as PointerEvent;
                      if (pointerType && pointerType !== 'mouse') boardLongPressed.current = opened;
                    }}
                    onMouseDown={(e) => {
                      // A double click's second press moves nothing
                      if (e.evt.detail > 1) pressSelection.current = null;
                      if (e.target === e.target.getStage() || e.target.hasName('background')) {
                        setSelectedId(null);
                      }
                    }}
                    // A card menu a long press opened closes once the finger drags the card
                    // on
                    onDragStart={() => setCardMenu(null)}
                    onDragMove={moveOutline}
                    // After the card's own dragend has put it back at its laid-out spot;
                    // React only moves the outline when that spot changes
                    onDragEnd={moveOutline}
                  >
                    <type.Canvas
                      graphic={graphic}
                      fontFamily={fontFamily}
                      interfaceFont={interfaceFont}
                      scale={scale}
                      arriving={arriving}
                      selectedId={selectedId}
                      tool={tool}
                      {...cardHandlers}
                      {...boardHandlers}
                    />
                    {trayDrawn && (
                      <CardTray
                        tray={graphic.tray}
                        width={shownTrayWidth}
                        left={trayLeft}
                        top={trayTop}
                        scale={scale}
                        border={graphic.border}
                        fontFamily={fontFamily}
                        selectedId={selectedId}
                        oneRow={oneRowTray}
                        pan={trayPan}
                        boardCardWidth={boardCardWidth}
                        hintFont={interfaceFont}
                        showHint={!trayHintSeen}
                        arriving={arriving}
                        listening={trayShown && tool === DEFAULT_TOOL}
                        opacity={trayOpacity}
                        {...cardHandlers}
                        {...trayHandlers}
                      />
                    )}
                    {/* Hidden while exporting */}
                    {/* Listening, so the dragged card's events (moved here) still reach the
                    stage and move the outline with it */}
                    <Layer name="editor">
                      {/* CardNode moves the card being dragged here */}
                      <Group name="drag" />
                      {placements
                        .filter((p) => p.item.id === selectedId)
                        .map((p) => (
                          <Group key={p.item.id} ref={outlineRef} listening={false}>
                            {outlineRings(p, scale).map((ring, i) => (
                              <Rect key={i} {...ring} />
                            ))}
                          </Group>
                        ))}
                    </Layer>
                  </Stage>
                  {shownMenu &&
                    (menuClosing ||
                      findCard(shownMenu.id) ||
                      (shownMenu.id === TRAY_MENU && trayShown) ||
                      (shownMenu.id === BOARD_MENU &&
                        boardMenuItems(shownMenu.target).length > 0)) && (
                      <div
                        // A new element for each menu, so each one plays the opening
                        // animation
                        key={`${shownMenu.id} ${shownMenu.x} ${shownMenu.y}`}
                        ref={cardMenuRef}
                        role="menu"
                        onContextMenu={(e) => e.preventDefault()}
                        onKeyDown={onCardMenuKey}
                        className={`tierbinder-menu absolute z-10 tierbinder-popup tierbinder-list ${styles.cardMenu} flex flex-col ${menuClosing ? 'closing pointer-events-none' : ''}`}
                        style={{
                          minWidth: Math.min(MENU_WIDTH, boardRoom),
                          maxWidth: boardRoom,
                          left:
                            shiftedMenu?.key === menuKey(shownMenu)
                              ? shiftedMenu.left
                              : Math.max(0, Math.min(shownMenu.x, boardRoom - MENU_WIDTH)),
                          // In the card tray, at the board's foot, it opens upward from the
                          // pointer
                          ...(trayShown && shownMenu.y > BOARD_HEIGHT * scale
                            ? { bottom: `calc(100% - ${shownMenu.y}px)` }
                            : {
                                top:
                                  raisedMenu?.key === menuKey(shownMenu)
                                    ? raisedMenu.top
                                    : shownMenu.y,
                              }),
                        }}
                      >
                        {cardMenuItems(shownMenu).map((label) =>
                          label === 'Clear card tray' || label === MOVE_TO ? (
                            <div key={label} className={styles.flyoutAnchor}>
                              <button
                                ref={shownFlyoutRow === label ? trayFlyoutRowRef : undefined}
                                role="menuitem"
                                tabIndex={-1}
                                aria-haspopup="menu"
                                aria-expanded={!!shownMenu.flyout && shownMenu.flyoutRow === label}
                                data-row={label}
                                className={`tierbinder-option ${styles.flyoutItem}`}
                                onClick={() => toggleTrayFlyout(shownMenu, label === MOVE_TO)}
                              >
                                <span className="min-w-0 truncate">
                                  {titleCase(label === MOVE_TO ? moveLabel(shownMenu.id) : label)}
                                </span>
                                <span aria-hidden className={styles.menuChevron} />
                              </button>
                              {shownTrayFlyout !== null && shownFlyoutRow === label && (
                                <div
                                  data-flyout
                                  role="menu"
                                  aria-label={
                                    label === MOVE_TO ? moveLabel(shownMenu.id) : 'Clear card tray'
                                  }
                                  // One handler here rather than one per choice
                                  onClick={(e) => {
                                    const choice = (e.target as HTMLElement).closest<HTMLElement>(
                                      '[data-target]'
                                    );
                                    if (choice)
                                      moveFromMenu(shownMenu.id, Number(choice.dataset.target));
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key !== 'Escape') return;
                                    // Not the page's Escape, which would close the whole
                                    // menu
                                    e.stopPropagation();
                                    // Not a menu already closing (it stays closed)
                                    setCardMenu(
                                      (m) => m && { ...m, flyout: undefined, flyoutRow: undefined }
                                    );
                                    trayFlyoutRowRef.current?.focus();
                                  }}
                                  className={`tierbinder-menu tierbinder-popup tierbinder-list ${styles.flyout} flex flex-col ${trayFlyoutClosing ? 'closing pointer-events-none' : ''}`}
                                >
                                  {label === MOVE_TO ? (
                                    moveChoices(shownMenu.id).map((i) => (
                                      <button
                                        key={i}
                                        role="menuitem"
                                        tabIndex={-1}
                                        className="tierbinder-option flex gap-2 items-center whitespace-nowrap"
                                        data-target={i}
                                      >
                                        <Swatch
                                          color={targets[i].color}
                                          outlined={'outlined' in targets[i] && targets[i].outlined}
                                        />
                                        <span className="min-w-0 truncate">
                                          {targets[i].name.replaceAll('\n', ' ')}
                                        </span>
                                      </button>
                                    ))
                                  ) : (
                                    <button
                                      role="menuitem"
                                      tabIndex={-1}
                                      className="tierbinder-option whitespace-nowrap"
                                      onClick={() => {
                                        clearTray();
                                        dropMenu();
                                        setCardMenu(null);
                                        // The menu is gone: focus goes to the board, not
                                        // lost
                                        boardBoxRef.current?.focus({ preventScroll: true });
                                      }}
                                    >
                                      {`Clear ${cardCount(shownTrayFlyout)}`}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <button
                              key={label}
                              role="menuitem"
                              tabIndex={-1}
                              className="tierbinder-option"
                              onClick={() => {
                                runCardMenuItem(shownMenu, label);
                                setCardMenu(null);
                              }}
                            >
                              {label.startsWith(MOVE_ONE)
                                ? `${moveLabel(shownMenu.id).split(' ')[0]} to ${targets[
                                    Number(label.slice(MOVE_ONE.length))
                                  ]?.name.replaceAll('\n', ' ')}`
                                : titleCase(label)}
                            </button>
                          )
                        )}
                      </div>
                    )}
                </div>

                {type.Toolbar && (
                  <type.Toolbar
                    graphic={graphic}
                    onChange={setGraphic}
                    tool={tool}
                    onTool={setTool}
                  />
                )}
              </div>
            </div>
          )
        )}

        {shownResultMenu && (
          <div
            // A new element for each menu, so each one plays the opening animation
            key={`${shownResultMenu.x} ${shownResultMenu.y}`}
            ref={resultMenuRef}
            role="menu"
            aria-label={shownResultMenu.card.name}
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={onResultMenuKey}
            className={`tierbinder-menu tierbinder-popup tierbinder-list ${styles.resultMenu} flex flex-col ${resultMenuClosing ? 'closing pointer-events-none' : ''}`}
            // Moved inside the window once measured (above)
            style={{ left: shownResultMenu.x, top: shownResultMenu.y }}
          >
            <button
              role="menuitem"
              tabIndex={-1}
              className="tierbinder-option"
              onClick={() => {
                viewResult(shownResultMenu);
                setResultMenu(null);
              }}
            >
              View
            </button>
            <div className={styles.flyoutAnchor}>
              <button
                ref={resultAddToRef}
                role="menuitem"
                tabIndex={-1}
                aria-haspopup="menu"
                aria-expanded={resultFlyout}
                className={`tierbinder-option ${styles.flyoutItem}`}
                onClick={() => (resultFlyout ? setResultFlyout(false) : openResultFlyout(true))}
              >
                <span className="min-w-0 truncate">{titleCase(`Add to ${type.targetNoun}`)}</span>
                <span aria-hidden className={styles.menuChevron} />
              </button>
              {shownFlyout && (
                <div
                  data-flyout
                  role="menu"
                  aria-label={`Add to ${type.targetNoun}`}
                  className={`tierbinder-menu tierbinder-popup tierbinder-list ${styles.flyout} flex flex-col ${flyoutClosing ? 'closing pointer-events-none' : ''}`}
                >
                  {targets.map((t, i) => (
                    <button
                      key={i}
                      role="menuitem"
                      tabIndex={-1}
                      className="tierbinder-option flex gap-2 items-center whitespace-nowrap"
                      onClick={() => {
                        addResultTo(shownResultMenu.card, i, shownResultMenu.tile);
                        // Adding ends a split being made, as picking a target does
                        if (splitPicker) setPicking(null);
                        setResultMenu(null);
                        // Focus goes back to the result, not lost with the menu
                        shownResultMenu.tile.focus({ preventScroll: true });
                      }}
                    >
                      <Swatch color={t.color} outlined={'outlined' in t && t.outlined} />
                      <span className="min-w-0 truncate">{t.name.replaceAll('\n', ' ')}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Keys stop at it (above), so none reach the board */}
        <dialog
          ref={sharedDialogRef}
          aria-labelledby="shared-title"
          aria-describedby="shared-description"
          className={`${styles.sharedDialog} tierbinder-popup`}
          onCancel={(e) => {
            e.preventDefault();
            answerShared(false);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          // However it closes, nothing's left waiting on it
          onClose={() => setSharedBoard(null)}
        >
          {sharedBoard && (
            <div className="flex flex-col gap-4">
              <h2 id="shared-title" className="tierbinder-heading">
                Open Shared {typeOf(sharedBoard.kind).label}?
              </h2>
              <p id="shared-description" className="text-(--tb-muted)">
                It replaces the {typeOf(sharedBoard.kind).label.toLowerCase()} on this device, card
                tray and all.
              </p>
              <div className="grid grid-cols-2 gap-3 b7:flex b7:flex-wrap b7:justify-end">
                <Button size="large" onClick={() => answerShared(false)}>
                  Keep Mine
                </Button>
                <Button size="large" variant="primary" onClick={() => answerShared(true)}>
                  Open Shared Board
                </Button>
              </div>
            </div>
          )}
        </dialog>

        {shownView && (
          <div
            ref={viewerRef}
            role="dialog"
            aria-modal="true"
            tabIndex={-1}
            aria-label={shownView.faces.map((f) => f.name).join(' / ')}
            className={`${styles.viewer} ${viewClosing ? styles.viewerClosing : ''}`}
          >
            <div
              ref={viewRef}
              className={styles.viewCards}
              style={
                {
                  '--card-ratio': `${CARD_WIDTH} / ${CARD_HEIGHT}`,
                  '--count': shownView.faces.length,
                } as React.CSSProperties
              }
            >
              {shownView.faces.map((face, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- the board's own image, already loaded (loadImage)
                <img
                  key={i}
                  // The copy the board loaded (its host or the proxy); through the proxy if
                  // the host fails here
                  src={imageSrc(face.image)}
                  crossOrigin={CARD_IMAGE_CORS}
                  onError={(e) => {
                    const proxy = proxied(face.image);
                    if (isImageHost(face.image) && !e.currentTarget.src.endsWith(proxy))
                      e.currentTarget.src = proxy;
                  }}
                  alt={face.name}
                  draggable={false}
                  className={styles.viewCard}
                  style={{
                    borderRadius: `${(CARD_CORNER_RADIUS / CARD_WIDTH) * 100}% / ${(CARD_CORNER_RADIUS / CARD_HEIGHT) * 100}%`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
