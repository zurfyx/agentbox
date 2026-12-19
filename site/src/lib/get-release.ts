// Any failure falls back to the committed snapshot rather than breaking the
// build; `npm run snapshot` refreshes it.

import snapshot from "../data/release-snapshot.json";
import { fetchRelease, type Release } from "./release";

function resolve(): Promise<Release> {
  return fetchRelease().catch((error: Error) => {
    console.warn(`[release] using the committed snapshot: ${error.message}`);
    return { ...(snapshot as Omit<Release, "live">), live: false };
  });
}

// Resolved once per build, so every page names the same release. `astro dev` asks again for each
// page, so a release that is published, or a network that comes back, shows without a restart.
let release: Promise<Release> | undefined;

export function getRelease(): Promise<Release> {
  if (import.meta.env.DEV) return resolve();
  release ??= resolve();
  return release;
}
