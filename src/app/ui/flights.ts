// Plain DOM over the page, outside React, since it's redrawn every frame. The landing spot
// is asked for every frame too, so it follows the board as it rescales or the page scrolls.

// Reduced motion is the caller's to check (Editor.tsx's flyIn and removePool)

import { CARD_IMAGE_CORS } from '../cards';
import styles from './flights.module.css';
import { readDuration, readEasing } from './motion';

export type Box = { left: number; top: number; width: number; height: number; radius: number };

export type Flight = {
  id: string;
  src: string;
  from: Box;
};

// ms
export const FLIGHT_STAGGER = 40;
// How long past the last landing (ms) the cards are put down anyway, if frames have stopped
const LANDING_GRACE = 200;
// How far the path bows at its middle, as a share of the distance flown: toward where the
// card lands, so it drops in from the side the tray is on
const FLIGHT_ARC = 0.15;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export const wholeOnScreen = (box: Box) =>
  box.top >= 0 &&
  box.top + box.height <= innerHeight &&
  box.left >= 0 &&
  box.left + box.width <= innerWidth;

export const onScreen = (box: Box) =>
  box.top < innerHeight &&
  box.top + box.height > 0 &&
  box.left < innerWidth &&
  box.left + box.width > 0;

// `onLand` also gets cards whose landing spot went away (the board cleared mid-flight).
// `onScreenOnly`: a card whose landing spot is off screen when it would leave lands there
// at once. `showWaiting`: copies show before they leave, not only once they do. `measure`
// is called once a frame, so the page's layout is read once however many cards fly. Returns
// a function that lands them all at once.
export function launchFlights(
  flights: Flight[],
  measure: () => (id: string) => Box | null,
  onLand: (ids: string[]) => void,
  { onScreenOnly = false, showWaiting = false } = {}
) {
  const ease = readEasing('--ease-flight');
  const duration = ease ? readDuration('--duration-flight') : 0;
  const start = performance.now();
  const live = flights.map((flight, i) => {
    const img = document.createElement('img');
    // As every card image is (cards.ts), so this copy never caches one without CORS
    img.crossOrigin = CARD_IMAGE_CORS;
    img.src = flight.src;
    img.alt = '';
    img.className = styles.flight;
    img.setAttribute('aria-hidden', 'true');
    if (!showWaiting) img.style.visibility = 'hidden';
    document.body.append(img);
    return { ...flight, img, delay: i * FLIGHT_STAGGER, landed: false };
  });

  const place = (img: HTMLImageElement, box: Box) => {
    img.style.left = `${box.left}px`;
    img.style.top = `${box.top}px`;
    img.style.width = `${box.width}px`;
    img.style.height = `${box.height}px`;
    img.style.borderRadius = `${box.radius}px`;
  };
  // Kept a couple of frames after landing, so the card it hands over to has been drawn
  const remove = (img: HTMLImageElement) =>
    requestAnimationFrame(() => requestAnimationFrame(() => img.remove()));

  let frame = 0;
  let timer = 0;
  let first = true;
  const step = (now: number) => {
    const target = measure();
    const landed: string[] = [];
    for (const flight of live) {
      if (flight.landed) continue;
      const to = target(flight.id);
      const t = duration ? (now - start - flight.delay) / duration : 1;
      const offScreen = first && onScreenOnly && to !== null && !onScreen(to);
      if (!to || t >= 1 || offScreen) {
        flight.landed = true;
        if (to) place(flight.img, to);
        landed.push(flight.id);
        if (offScreen) flight.img.remove();
        else remove(flight.img);
        continue;
      }
      if (t <= 0) continue;
      flight.img.style.visibility = '';
      const p = ease ? ease(t) : 1;
      const { from } = flight;
      // (-dy, dx) is at right angles to the line between the boxes' centers, at the
      // distance's length, turned to the landing's side
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const toward = dx * (dy < 0 ? -1 : 1) < 0 ? -1 : 1;
      const bow = FLIGHT_ARC * 4 * p * (1 - p) * toward;
      place(flight.img, {
        left: mix(from.left, to.left, p) - dy * bow,
        top: mix(from.top, to.top, p) + dx * bow,
        width: mix(from.width, to.width, p),
        height: mix(from.height, to.height, p),
        radius: mix(from.radius, to.radius, p),
      });
    }
    first = false;
    if (landed.length) onLand(landed);
    if (live.some((f) => !f.landed)) frame = requestAnimationFrame(step);
    else clearTimeout(timer);
  };
  // `now`: at once (before an export), not handing over to the drawn card
  const land = (now: boolean) => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    const landed = live.filter((f) => !f.landed);
    for (const flight of live) {
      if (now) flight.img.remove();
      else if (!flight.landed) remove(flight.img);
      flight.landed = true;
    }
    if (landed.length) onLand(landed.map((f) => f.id));
  };
  for (const flight of live) place(flight.img, flight.from);
  frame = requestAnimationFrame(step);
  // Frames stop in a tab that isn't painting: the cards land anyway once their time is up,
  // rather than staying hidden
  timer = window.setTimeout(
    () => land(false),
    duration + live.length * FLIGHT_STAGGER + LANDING_GRACE
  );
  return () => land(true);
}
