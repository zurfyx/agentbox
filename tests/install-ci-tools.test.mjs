import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { ROOT, expectExit, run, tempDir, writeExecutable } from "./helpers.mjs";

const SCRIPT = resolve(ROOT, "scripts/install-ci-tools.sh");
const VERSION = /^BASH_VERSION_PINNED=(\S+)$/m.exec(
  readFileSync(SCRIPT, "utf8"),
)[1];
const TARBALL = `bash-${VERSION}.tar.gz`;
const BASH_SOURCES = [
  `https://ftp.gnu.org/gnu/bash/${TARBALL}`,
  `https://ftpmirror.gnu.org/bash/${TARBALL}`,
];

// A curl on PATH that logs each call's arguments and fails the call (FAKE_CURL_MODE=fail) or
// answers with bytes no pinned checksum matches (corrupt). No network is reached. Arguments are
// logged one a line, with an empty line after each call.
function fakeCurl(t, mode) {
  const dir = tempDir(t);
  const log = resolve(dir, "curl.log");
  writeExecutable(
    resolve(dir, "curl"),
    `#!/bin/sh
printf '%s\\n' "$@" >> "$FAKE_CURL_LOG"
printf '\\n' >> "$FAKE_CURL_LOG"
output=
previous=
for argument in "$@"; do
  if [ "$previous" = --output ]; then output=$argument; fi
  previous=$argument
done
if [ "$FAKE_CURL_MODE" = corrupt ]; then printf 'not bash' > "$output"; exit 0; fi
exit 22
`,
  );
  const calls = () =>
    readFileSync(log, "utf8")
      .split("\n\n")
      .filter(Boolean)
      .map((call) => call.split("\n"));
  const env = {
    PATH: `${dir}:${process.env.PATH}`,
    FAKE_CURL_LOG: log,
    FAKE_CURL_MODE: mode,
  };
  return { env, calls };
}

function installBash(t, curl) {
  const target = tempDir(t);
  const result = run("/bin/sh", [SCRIPT, target, "bash"], {
    env: { ...curl.env, TMPDIR: tempDir(t) },
  });
  expectExit(result, 1, "install-ci-tools.sh bash");
  return { result, target };
}

test("CI's Bash comes from GNU's server first, then the mirror redirector", (t) => {
  const curl = fakeCurl(t, "fail");
  const { result, target } = installBash(t, curl);
  assert.deepEqual(
    curl.calls().map((call) => call.at(-1)),
    BASH_SOURCES,
  );
  assert.ok(
    result.stderr.includes(`no source gave ${TARBALL} with the pinned SHA-256`),
    result.stderr,
  );
  assert.deepEqual(readdirSync(resolve(target, "bin")), []);
});

test("a source whose file does not match the pin is dropped for the next, and nothing is kept", (t) => {
  const curl = fakeCurl(t, "corrupt");
  const { result, target } = installBash(t, curl);
  for (const url of BASH_SOURCES) {
    assert.ok(
      result.stderr.includes(`${url} has SHA-256 `),
      `no mismatch reported for ${url}`,
    );
  }
  assert.equal(curl.calls().length, BASH_SOURCES.length);
  assert.ok(!existsSync(resolve(target, "bin/bash")));
});

// What curl does with these flags is curl's, and CI's step timeout bounds the step; this holds
// that a stalled try is dropped and that every error is retried, not only transient ones.
test("a stalled try is dropped, and a failed one is retried whatever the error", (t) => {
  const curl = fakeCurl(t, "fail");
  installBash(t, curl);
  for (const call of curl.calls()) {
    for (const flag of [
      "--speed-limit",
      "--speed-time",
      "--retry",
      "--retry-all-errors",
    ]) {
      assert.ok(call.includes(flag), `${flag} missing: ${call.join(" ")}`);
    }
  }
});
