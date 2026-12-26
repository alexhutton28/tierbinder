// After `npm run tcgdex:sets`, compares the files it wrote with the committed ones: what's
// new, and whether anything looks wrong enough for a person to check before it goes live.
// Run by .github/workflows/card-data.yml, which reads `changed` and `hold`.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// TCGdex gaining a set's images takes them out of extra-images.json, but not this many at once
const EXTRA_KEPT = 0.75;
const PREVIEW_KEPT = 0.9;

const count = (bySet) =>
  Object.values(bySet).reduce((n, cards) => n + Object.keys(cards).length, 0);

export function compare(before, after) {
  const news = [];
  const problems = [];
  for (const [id, set] of Object.entries(after.sets)) {
    const was = before.sets[id];
    if (!was) news.push(`New set: ${set.name} (${set.code})`);
    else if (was.empty && !set.empty) news.push(`Now has images: ${set.name} (${set.code})`);
    // Boards are imported and searched by code
    if (was && was.code !== set.code) {
      problems.push(`${set.name} changed code: ${was.code} to ${set.code}`);
    }
    if (was && !was.empty && set.empty) problems.push(`${set.name} (${set.code}) lost its images`);
  }
  for (const [id, set] of Object.entries(before.sets)) {
    if (!(id in after.sets)) problems.push(`${set.name} (${set.code}) is gone`);
  }
  for (const [code, set] of Object.entries(after.previews)) {
    if (!(code in before.previews)) news.push(`New Japanese preview: ${set.name} (${code})`);
  }
  // A preview gives way to its English set, which comes out later
  const replaced = (preview) =>
    Object.values(after.sets).some((set) => !set.empty && set.date > preview.date);
  for (const [code, set] of Object.entries(before.previews)) {
    const [had, has] = [before, after].map((data) => data.previewCards[code]?.length ?? 0);
    if (!(code in after.previews)) {
      if (replaced(set)) news.push(`No longer previewed: ${set.name} (${code})`);
      else problems.push(`${set.name} (${code}) is gone, with no English set since`);
    } else if (has < had * PREVIEW_KEPT) {
      problems.push(`${set.name} (${code}) fell from ${had} cards to ${has}`);
    }
  }
  const [had, has] = [count(before.extra), count(after.extra)];
  if (has < had * EXTRA_KEPT) problems.push(`Filled-in images fell from ${had} to ${has}`);
  return { news, problems };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = {
    sets: 'src/app/api/tcgdex-sets.json',
    extra: 'src/app/api/extra-images.json',
    previews: 'src/app/api/preview-sets.json',
    previewCards: 'src/app/api/preview-cards.json',
  };
  const git = (...args) =>
    execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const read = (from) =>
    Object.fromEntries(Object.entries(files).map(([key, path]) => [key, JSON.parse(from(path))]));
  const { news, problems } = compare(
    read((path) => git('show', `HEAD:${path}`)),
    read((path) => readFileSync(path, 'utf8'))
  );
  const changed = git('status', '--porcelain', '--', 'src/app/api').trim() !== '';
  for (const problem of problems) console.log(`CHECK: ${problem}`);
  for (const line of news) console.log(line);
  if (!news.length && !problems.length) {
    console.log(changed ? 'Only small updates to existing sets' : 'Nothing new');
  }
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `changed=${changed}\nhold=${problems.length > 0}\n`);
  }
}
