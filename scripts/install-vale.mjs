// `npm run docs:setup`: fetches Vale, the program that runs the prose rules of `npm run docs:lint`.
// Vale is a Go binary, not an npm package, so `npm ci` cannot bring it. This downloads the
// release pinned in scripts/vale.json for this machine, checks its SHA-256 before anything is
// unpacked, and keeps the binary under node_modules/.cache, which git ignores. CI runs this same
// script, so a laptop and CI lint with the same Vale.
//
// To move to another version: change `version` in scripts/vale.json and each checksum beside it,
// from the release's own `vale_<version>_checksums.txt`.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { isMain } from './cli.mjs';

/** @typedef {{ version: string, sha256: Record<string, string> }} Pin */

/** The pinned version and the checksum of its release for each machine it is fetched for. */
export function pin(/** @type {string} */ root) {
  return /** @type {Pin} */ (JSON.parse(readFileSync(join(root, 'scripts/vale.json'), 'utf8')));
}

/** How Vale's releases name a system and a processor. */
const named = {
  darwin: 'macOS',
  linux: 'Linux',
  arm64: 'arm64',
  x64: '64-bit',
};

/**
 * The release to fetch for a machine: its file, where it is, and the checksum it must have. A
 * machine no release is pinned for gets `problem`, which says how to install Vale by hand.
 * @param {Pin} pinned @param {string} platform @param {string} arch
 * @returns {{ file: string, url: string, sha256: string } | { problem: string }}
 */
export function asset(pinned, platform, arch) {
  const sha256 = pinned.sha256[`${platform}-${arch}`];
  const system = named[/** @type {keyof typeof named} */ (platform)];
  const processor = named[/** @type {keyof typeof named} */ (arch)];
  if (sha256 === undefined || system === undefined || processor === undefined) {
    return {
      problem:
        `No Vale release is pinned for ${platform} on ${arch} ` +
        `(pinned: ${Object.keys(pinned.sha256).join(', ')}).\n` +
        `Install Vale ${pinned.version} yourself, so that \`vale\` is on your PATH: ` +
        'https://vale.sh/docs/install',
    };
  }
  const file = `vale_${pinned.version}_${system}_${processor}.tar.gz`;
  return {
    file,
    url: `https://github.com/vale-cli/vale/releases/download/v${pinned.version}/${file}`,
    sha256,
  };
}

/** Whether these bytes are the pinned release: their SHA-256 is the one written down. */
export function verified(/** @type {Uint8Array} */ bytes, /** @type {string} */ sha256) {
  return createHash('sha256').update(bytes).digest('hex') === sha256;
}

/** Where the fetched binary is kept: a folder per version, so a new pin is fetched again. */
export function installed(/** @type {string} */ root, /** @type {string} */ version) {
  return join(root, 'node_modules/.cache/vale', version, 'vale');
}

/** Where a release is unpacked and tried before its binary takes its place. */
export function unpacking(/** @type {string} */ root, /** @type {string} */ version) {
  return join(root, 'node_modules/.cache/vale', version, 'unpacking');
}

/**
 * Fetches, checks, unpacks. Returns the line to print, or throws with the line that says why not.
 * @param {string} root
 */
async function install(root) {
  const pinned = pin(root);
  const binary = installed(root, pinned.version);
  const trial = unpacking(root, pinned.version);
  // What a run that was stopped half way left behind. The binary itself is only ever put in its
  // place whole and after it ran, so one that is there can be trusted to be the pinned one.
  rmSync(trial, { recursive: true, force: true });
  if (existsSync(binary)) return `Vale ${pinned.version} is already here: ${binary}`;
  const wanted = asset(pinned, process.platform, process.arch);
  if ('problem' in wanted) throw new Error(wanted.problem);

  let response;
  try {
    response = await fetch(wanted.url, { signal: AbortSignal.timeout(120_000) });
  } catch (error) {
    throw new Error(
      `Vale was not fetched: ${wanted.url} could not be reached. Is there a network?`,
      { cause: error },
    );
  }
  if (!response.ok) {
    throw new Error(
      `Vale was not fetched: ${wanted.url} answered ${String(response.status)}. ` +
        'Is the version in scripts/vale.json a release of Vale?',
    );
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  // Checked before anything is written or unpacked: what was downloaded is not trusted until then.
  if (!verified(bytes, wanted.sha256)) {
    throw new Error(
      `Vale was not installed: ${wanted.file} does not have the SHA-256 pinned in scripts/vale.json ` +
        `(${wanted.sha256}). Nothing was unpacked.`,
    );
  }
  const archive = join(trial, wanted.file);
  const unpacked = join(trial, 'vale');
  mkdirSync(trial, { recursive: true });
  try {
    writeFileSync(archive, bytes);
    // Only the binary is taken out of the archive.
    execFileSync('tar', ['-xzf', archive, '-C', trial, 'vale'], { stdio: 'pipe' });
    chmodSync(unpacked, 0o755);
    // It is tried where it was unpacked, and takes its place only once it has run: a run that
    // stops before this line leaves no binary for the next one to find.
    let says;
    try {
      says = execFileSync(unpacked, ['--version'], { encoding: 'utf8', stdio: 'pipe' }).trim();
    } catch (error) {
      throw new Error(
        `Vale was not installed: ${wanted.file} was unpacked and its binary did not run on this ` +
          'machine. Nothing was kept.',
        { cause: error },
      );
    }
    renameSync(unpacked, binary);
    return `Fetched and checked ${wanted.file}: ${says}, at ${binary}`;
  } finally {
    rmSync(trial, { recursive: true, force: true });
  }
}

// Run as a command, by whatever path.
if (isMain(import.meta.url)) {
  try {
    console.log(await install(resolve(import.meta.dirname, '..')));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
