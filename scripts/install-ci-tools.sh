#!/bin/sh
# Installs the tools CI needs that a runner image lacks, from pinned upstream releases, each
# checked against the SHA-256 written here before anything is unpacked or built.
#
#   scripts/install-ci-tools.sh <dir> shellcheck   the official ShellCheck binary
#   scripts/install-ci-tools.sh <dir> bash         Bash 5.3, GNU's release built from source
#
# Each lands in <dir>/bin; CI puts that first on PATH. Run it locally too, to lint with CI's
# ShellCheck. Not Homebrew: it has no bottles for Intel Macs, so `brew install` builds ShellCheck
# (with ghc, cabal and pandoc) and Bash (with readline and libunistring) from source there, which
# does not fit the job's time. Pinned, every lane, Linux and macOS, lints with the same rules, and
# both Macs run the scripts on the same Bash. It is GNU's 5.3 release without its later patches:
# the scripts need Bash 5, and the CLI itself runs on the system's /bin/bash.
#
# POSIX sh, so it runs under the /bin/bash 3.2 an Intel runner starts with.
#
# To move to another version: change it here, with each checksum from the release
# (ShellCheck's GitHub release lists a sha256 per asset; Bash's is in Homebrew's formula and
# can be checked against GNU's .sig).
set -eu

SHELLCHECK_VERSION=0.12.0
BASH_VERSION_PINNED=5.3
BASH_SHA256=0d5cd86965f869a26cf64f4b71be7b96f90a3ba8b3d74e27e8e9d9d5550f31ba

die() {
  printf 'install-ci-tools: %s\n' "$*" >&2
  exit 1
}

shellcheck_sha256() {
  case $1 in
    darwin.aarch64) echo c014f7e5f766d68c9ce6f2cd322f8c2b7e531dc7ad7f008b30ec76b6d606a307 ;;
    darwin.x86_64) echo 5d7d970bb3b1f4bbc085bb832931732628969873df9e13678cd0204ab540fc65 ;;
    linux.aarch64) echo 67c620344c90f87fe229844d537bc45499c9e6bb93efeb136d0ccf05b6f51aed ;;
    linux.x86_64) echo 11b3672390576d2dc9d7172d52d51a90f917100b07e0f840a1a96bcc6bc9294e ;;
    *) die "no ShellCheck release is pinned for $1" ;;
  esac
}

# This machine in ShellCheck's release names: darwin.aarch64, linux.x86_64, ...
platform() {
  case $(uname -s) in
    Darwin) os=darwin ;;
    Linux) os=linux ;;
    *) die "unsupported system: $(uname -s)" ;;
  esac
  case $(uname -m) in
    arm64 | aarch64) arch=aarch64 ;;
    x86_64) arch=x86_64 ;;
    *) die "unsupported processor: $(uname -m)" ;;
  esac
  echo "$os.$arch"
}

sha256() {
  if command -v sha256sum > /dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  else
    shasum -a 256 "$1" | cut -d' ' -f1
  fi
}

# fetch <file> <sha256> <url>...: downloads from the first URL that gives a file with the pinned
# SHA-256, and keeps nothing else. A later URL is a fallback mirror.
fetch() {
  file=$1 want=$2
  shift 2
  for url in "$@"; do
    # A try that stalls, under 1 KB/s for 30 s, is dropped. A failed or stalled try is retried,
    # whatever the error (a redirector's next try can reach another mirror), but only within
    # the source's first two minutes; a try that keeps moving gets ten. CI's step timeout, not
    # these numbers, bounds the whole step.
    if curl --fail --silent --show-error --location --connect-timeout 20 \
      --speed-limit 1024 --speed-time 30 --max-time 600 \
      --retry 3 --retry-all-errors --retry-max-time 120 --output "$file" "$url"; then
      actual=$(sha256 "$file")
      [ "$actual" = "$want" ] && return 0
      printf 'install-ci-tools: %s has SHA-256 %s, not the pinned %s\n' "$url" "$actual" "$want" >&2
    fi
    rm -f "$file"
  done
  die "no source gave $(basename "$file") with the pinned SHA-256. Nothing was unpacked."
}

install_shellcheck() {
  plat=$(platform)
  want=$(shellcheck_sha256 "$plat")
  name=shellcheck-v$SHELLCHECK_VERSION.$plat.tar.gz
  fetch "$work/$name" "$want" \
    "https://github.com/koalaman/shellcheck/releases/download/v$SHELLCHECK_VERSION/$name"
  tar -xzf "$work/$name" -C "$work" "shellcheck-v$SHELLCHECK_VERSION/shellcheck"
  mv "$work/shellcheck-v$SHELLCHECK_VERSION/shellcheck" "$dir/bin/shellcheck"
  "$dir/bin/shellcheck" --version | grep -qx "version: $SHELLCHECK_VERSION" ||
    die "the unpacked ShellCheck does not report version $SHELLCHECK_VERSION"
}

install_bash() {
  name=bash-$BASH_VERSION_PINNED.tar.gz
  # GNU's own server first: the mirror redirector sends each request to a mirror it picks, and
  # one it picked hung. The redirector is the fallback when GNU's server is down.
  fetch "$work/$name" "$BASH_SHA256" "https://ftp.gnu.org/gnu/bash/$name" \
    "https://ftpmirror.gnu.org/bash/$name"
  tar -xzf "$work/$name" -C "$work"
  # One make job: Bash's generated headers have raced under -j before. The build's output is
  # kept to show only if it fails: its compiler warnings are noise.
  (
    cd "$work/bash-$BASH_VERSION_PINNED"
    ./configure --prefix="$dir" --disable-nls &&
      make &&
      make install
  ) > "$work/bash-build.log" 2>&1 || {
    tail -n 40 "$work/bash-build.log" >&2
    die "Bash $BASH_VERSION_PINNED did not build"
  }
  built=$("$dir/bin/bash" -c 'echo "${BASH_VERSINFO[0]}.${BASH_VERSINFO[1]}"')
  [ "$built" = "$BASH_VERSION_PINNED" ] || die "the built Bash is $built, not $BASH_VERSION_PINNED"
}

[ $# -ge 2 ] || die "usage: $0 <dir> shellcheck|bash..."
target=$1
shift
# Every name is checked before any work starts.
for tool in "$@"; do
  case $tool in
    shellcheck | bash) ;;
    *) die "unknown tool: $tool" ;;
  esac
done
mkdir -p "$target/bin"
# Absolute: Bash's configure takes no relative prefix. CDPATH would make cd print the path too.
dir=$(CDPATH='' cd -- "$target" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
trap 'exit 1' HUP INT TERM

for tool in "$@"; do
  case $tool in
    shellcheck) install_shellcheck ;;
    bash) install_bash ;;
  esac
  printf 'install-ci-tools: %s ready in %s/bin\n' "$tool" "$dir"
done
