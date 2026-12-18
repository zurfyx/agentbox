// `npm run docs:lint`: the prose rules for README.md and docs/ (.vale.ini, .vale/styles/Agentbox),
// the checkable part of .agents/skills/docs-voice. Vale is a Go binary, not an npm package:
// `npm run docs:setup` fetches the version pinned in scripts/vale.json, and CI runs the same.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { installed, pin } from './install-vale.mjs';

const root = resolve(import.meta.dirname, '..');
const { version } = pin(root);
const fetched = installed(root, version);

// The copy `npm run docs:setup` fetched, or else a Vale the machine already has.
let vale = fetched;
if (!existsSync(fetched)) {
  const found = spawnSync('vale', ['--version'], { encoding: 'utf8' });
  if (found.error || found.status !== 0) {
    console.error(
      'Vale is not installed, so the docs were not linted.\n' +
        `Run \`npm run docs:setup\`: it fetches Vale ${version} and checks it.`,
    );
    process.exit(1);
  }
  const has = /([\d.]+)/.exec(found.stdout)?.[1];
  if (has !== version) {
    console.warn(
      `Vale ${String(has)} is on your PATH; CI uses ${version}, and results may differ. ` +
        '`npm run docs:setup` fetches that one.',
    );
  }
  vale = 'vale';
}

// The published pages: the README and docs/. Skills quote bad examples on purpose.
const targets = ['README.md', 'docs'];
const lint = spawnSync(vale, [...process.argv.slice(2), ...targets], { stdio: 'inherit' });
// A binary that is there and cannot run (another machine's, or one cut short) says nothing itself.
if (lint.error || lint.status === null) {
  console.error(
    `Vale could not be run, so the docs were not linted: ${lint.error?.message ?? `stopped by ${String(lint.signal)}`}.\n` +
      (vale === fetched
        ? `Delete ${fetched} and run \`npm run docs:setup\` again.`
        : 'Run `npm run docs:setup`: it fetches a Vale that runs on this machine.'),
  );
  process.exit(1);
}
process.exit(lint.status);
