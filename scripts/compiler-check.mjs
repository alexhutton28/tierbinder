// Fails when the React Compiler skips a component or hook. The build only leaves it
// unmemoized, without a word, and eslint-plugin-react-hooks' own rules miss some of the
// causes (`this`, a suppressed rule, a conditional inside `try`).
//
//   npm run compiler:check

import { transformAsync } from '@babel/core';
import { glob, readFile } from 'node:fs/promises';

// By file, how many it may skip and why
const ALLOWED = {
  'src/app/canvas/stableHandlers.ts': {
    count: 1,
    why: 'useStableHandlers passes `this` on to its handlers',
  },
};

async function check(file) {
  const compiled = [];
  const skipped = [];
  const logEvent = (_, event) => {
    if (event.kind === 'CompileSuccess') compiled.push(event.fnName);
    else if (['CompileError', 'CompileSkip', 'PipelineError'].includes(event.kind)) {
      const { detail } = event;
      const at = detail?.primaryLocation?.() ?? detail?.loc ?? event.fnLoc;
      const line = at?.start?.line ?? event.fnLoc?.start.line;
      const reason = detail?.reason ?? event.reason ?? event.data ?? 'unknown reason';
      skipped.push({ fn: event.fnLoc?.start.line, line, reason });
    }
  };
  await transformAsync(await readFile(file, 'utf8'), {
    filename: file,
    babelrc: false,
    configFile: false,
    code: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: [['babel-plugin-react-compiler', { panicThreshold: 'none', logger: { logEvent } }]],
  });
  return { compiled, skipped };
}

let total = 0;
let failed = false;
for await (const file of glob('src/**/*.{ts,tsx}')) {
  const { compiled, skipped } = await check(file);
  total += compiled.length;
  // One skipped component can have several reasons
  const count = new Set(skipped.map((s) => s.fn)).size;
  const allowed = ALLOWED[file]?.count ?? 0;
  if (count > allowed) {
    failed = true;
    for (const { line, reason } of skipped) console.error(`${file}:${line} skipped: ${reason}`);
  } else if (count < allowed) {
    failed = true;
    console.error(`${file}: skips ${count}, so lower its count in ALLOWED (${allowed})`);
  }
}
// The compiler or its logger changed, and this no longer checks anything
if (!total) {
  failed = true;
  console.error('No component was compiled');
}
if (failed) {
  console.error('\nSee "The React Compiler skips a component silently" in CLAUDE.md.');
  process.exit(1);
}
console.log(
  `The React Compiler compiled ${total} components and hooks, skipping only those in ALLOWED.`
);
