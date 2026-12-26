import { expect, test } from 'vitest';
import { compare } from '../scripts/check-card-data.mjs';

const set = (code: string, extra = {}) => ({
  code,
  name: `Set ${code}`,
  date: '2026-01-01',
  ...extra,
});
const images = (n: number) => ({
  svp: Object.fromEntries(Array.from({ length: n }, (_, i) => [i, []])),
});
const before = {
  sets: { a: set('AAA'), b: set('BBB') },
  extra: images(100),
  previews: { M7: { name: 'Aura Seeker (JP)', date: '2026-11-27' } },
  previewCards: { M7: Array.from({ length: 100 }, () => []) },
};
const problems = (changes: object) => compare(before, { ...before, ...changes }).problems.length;

test('a refresh whose preview came out in English goes ahead', () => {
  const sets = { ...before.sets, c: set('CCC', { date: '2027-01-30' }) };
  expect(compare(before, { sets, extra: images(90), previews: {}, previewCards: {} })).toEqual({
    news: ['New set: Set CCC (CCC)', 'No longer previewed: Aura Seeker (JP) (M7)'],
    problems: [],
  });
});

test('a refresh that loses something waits for a person', () => {
  expect(problems({})).toBe(0);
  expect(problems({ sets: { a: set('AAA') } })).toBe(1);
  expect(problems({ sets: { ...before.sets, b: set('BBB', { empty: true }) } })).toBe(1);
  expect(problems({ sets: { ...before.sets, b: set('CCC') } })).toBe(1);
  expect(problems({ extra: images(50) })).toBe(1);
  expect(problems({ previews: {}, previewCards: {} })).toBe(1);
  expect(problems({ previewCards: { M7: [[]] } })).toBe(1);
});
