#!/usr/bin/env bash

set -Eeuo pipefail

input=release-inputs.json
output_dir=dist
source_root=
version=
source_commit=
index_digest=
amd64_digest=
arm64_digest=
dry_run=false

usage() {
  cat << 'EOF'
Usage: scripts/release.sh [--dry-run] [--source-root DIR]
                          [--input PATH] [--output-dir DIR]
                          [--version X.Y.Z] [--source-commit 40HEX]
                          [--index-digest sha256:HEX]
                          [--amd64-digest sha256:HEX]
                          [--arm64-digest sha256:HEX]

Render a derived version into the final exact-digest manifest and deterministic
Homebrew archive without modifying the source templates. --version is always
required and must not be the 0.0.0 source sentinel. In --dry-run mode omitted
digests are filled with obvious non-publishable sentinels and no output
directory is created. Publication must pass every identity explicitly. A
trusted tooling checkout may render an exact selected-source tree by passing
--source-root; the selected source remains the provenance identity.
EOF
}

die() {
  printf 'release: %s\n' "$*" >&2
  exit 1
}

sha256_file() {
  if command -v sha256sum > /dev/null; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

while (($#)); do
  case "$1" in
    --dry-run) dry_run=true ;;
    --source-root | --input | --output-dir | --version | --source-commit | --index-digest | --amd64-digest | --arm64-digest)
      (($# >= 2)) || die "$1 requires a value"
      case "$1" in
        --source-root) source_root=$2 ;;
        --input) input=$2 ;;
        --output-dir) output_dir=$2 ;;
        --version) version=$2 ;;
        --source-commit) source_commit=$2 ;;
        --index-digest) index_digest=$2 ;;
        --amd64-digest) amd64_digest=$2 ;;
        --arm64-digest) arm64_digest=$2 ;;
      esac
      shift
      ;;
    --help | -h)
      usage
      exit 0
      ;;
    *) die "unknown argument: $1" ;;
  esac
  shift
done

((BASH_VERSINFO[0] >= 5)) || die "Bash 5 or newer is required"
command -v git > /dev/null || die "git is required"
command -v jq > /dev/null || die "jq is required"
script_dir=$(cd -P -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
tooling_root=$(cd -P -- "$script_dir/.." && pwd)
source_root=${source_root:-$tooling_root}
[[ -d $source_root ]] || die "source root is not a directory: $source_root"
source_root=$(cd -P -- "$source_root" && pwd)
if [[ $input != /* ]]; then
  input="$source_root/$input"
fi
[[ -f $input ]] || die "missing release inputs: $input"
[[ -f $tooling_root/libexec/state.py ]] || die "trusted manifest validator is missing"

source_version=0.0.0
input_version=$(jq -er '.agentbox_version | select(type == "string")' "$input")
[[ -n $version ]] || die "--version is required"
source_commit=${source_commit:-$(git -C "$source_root" rev-parse HEAD)}
if [[ $dry_run == true ]]; then
  index_digest=${index_digest:-sha256:0000000000000000000000000000000000000000000000000000000000000000}
  amd64_digest=${amd64_digest:-sha256:1111111111111111111111111111111111111111111111111111111111111111}
  arm64_digest=${arm64_digest:-sha256:2222222222222222222222222222222222222222222222222222222222222222}
fi

[[ $version =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] ||
  die "version must be canonical X.Y.Z"
[[ $version != "$source_version" ]] || die "version must not be the 0.0.0 source sentinel"
[[ $input_version == "$source_version" ]] || die "release-inputs.json must contain the 0.0.0 source sentinel"
[[ $source_commit =~ ^[0-9a-f]{40}$ ]] || die "source commit must be 40 lowercase hex characters"
for digest in "$index_digest" "$amd64_digest" "$arm64_digest"; do
  [[ $digest =~ ^sha256:[0-9a-f]{64}$ ]] || die "all OCI digests must be exact sha256 digests"
done

repository=$(jq -er '.runtime.image_repository | select(type == "string")' "$input")
[[ $repository == ghcr.io/zurfyx/agentbox-runtime ]] || die "unexpected runtime image repository"

jq -e '
  .schema_version == 1 and
  .runtime_protocol_version == 1 and
  (.tools | keys == ["claude", "codex"]) and
  .tools.claude.kind == "raw-executable" and
  .tools.codex.kind == "tar.gz-package" and
  .tools.codex.layout_version == 1 and
  .tools.codex.entrypoint == "bin/codex" and
  ([.tools.claude.platforms[].platform] | sort == ["linux/amd64", "linux/arm64"]) and
  ([.tools.codex.platforms[].platform] | sort == ["linux/amd64", "linux/arm64"])
' "$input" > /dev/null || die "release inputs do not match schema 1"

packaged_docs=(
  docs/usage.md
  docs/security.md
  docs/development.md
  docs/release.md
)
# Commits are released oldest first with this newer script, so a commit from before the command
# reference existed ships without it: only when Git shows that its history never had the file.
if ! reference_history=$(git -C "$source_root" log --full-history -1 --format=%H HEAD -- docs/commands.md 2> /dev/null) ||
  [[ -n $reference_history ]]; then
  packaged_docs+=(docs/commands.md)
fi
required_files=(
  VERSION
  Dockerfile
  Formula/agentbox.rb
  bin/agentbox
  libexec/host.sh
  libexec/state.py
  completions/agentbox.bash
  completions/_agentbox
  completions/agentbox.fish
  setup-host-bridge.sh
  README.md
  LICENSE
  THIRD_PARTY_NOTICES.md
  "${packaged_docs[@]}"
)
for path in "${required_files[@]}"; do
  [[ -f $source_root/$path ]] || die "required source file is missing: $path"
done
root_version=$(< "$source_root/VERSION")
[[ $root_version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "VERSION is invalid"
cmp -s "$source_root/VERSION" <(printf '%s\n' "$root_version") || die "VERSION must be one canonical line"
[[ $root_version == "$source_version" ]] || die "VERSION must contain the 0.0.0 source sentinel"
[[ "$(jq -er .version "$source_root/package.json")" == "$source_version" ]] ||
  die "package.json must contain the 0.0.0 source sentinel"
[[ "$(jq -er .version "$source_root/package-lock.json")" == "$source_version" ]] ||
  die "package-lock.json must contain the 0.0.0 source sentinel"
[[ "$(jq -er '.packages[""].version' "$source_root/package-lock.json")" == "$source_version" ]] ||
  die "package-lock root package must contain the 0.0.0 source sentinel"
[[ "$(grep -Ec '^ARG AGENTBOX_VERSION=' "$source_root/Dockerfile")" == 1 ]] &&
  [[ "$(grep -Fxc 'ARG AGENTBOX_VERSION=0.0.0' "$source_root/Dockerfile")" == 1 ]] ||
  die "Dockerfile must contain exactly the canonical Agentbox version sentinel"
formula_url='  url "https://github.com/zurfyx/agentbox/releases/download/v0.0.0/agentbox-0.0.0.tar.gz"'
formula_version='  version "0.0.0"'
formula_sha='  sha256 "0000000000000000000000000000000000000000000000000000000000000000"'
[[ "$(grep -Ec '^  url .*agentbox/releases/download/' "$source_root/Formula/agentbox.rb")" == 1 ]] &&
  [[ "$(grep -Fxc "$formula_url" "$source_root/Formula/agentbox.rb")" == 1 ]] &&
  [[ "$(grep -Ec '^  version ' "$source_root/Formula/agentbox.rb")" == 1 ]] &&
  [[ "$(grep -Fxc "$formula_version" "$source_root/Formula/agentbox.rb")" == 1 ]] &&
  [[ "$(grep -Ec '^  sha256 ' "$source_root/Formula/agentbox.rb")" == 1 ]] &&
  [[ "$(grep -Fxc "$formula_sha" "$source_root/Formula/agentbox.rb")" == 1 ]] ||
  die "Formula/agentbox.rb must contain exactly the canonical release identity sentinels"
[[ "$(sha256_file "$source_root/runtime/instructions.md")" == "$(jq -er .managed_files.runtime_instructions.sha256 "$input")" ]] ||
  die "runtime instructions do not match the reviewed release inputs"
[[ "$(sha256_file "$source_root/runtime/statusline.sh")" == "$(jq -er .managed_files.statusline.sha256 "$input")" ]] ||
  die "runtime status line does not match the reviewed release inputs"

if [[ $dry_run == false ]]; then
  [[ -n $index_digest && -n $amd64_digest && -n $arm64_digest ]] ||
    die "publication requires the index and both child digests"
  [[ "$(git -C "$source_root" rev-parse HEAD)" == "$source_commit" ]] || die "source commit is not checked out"
  for path in "${packaged_docs[@]}"; do
    [[ ! -L $source_root/$path ]] || die "packaged documentation must not be a symlink: $path"
    git -C "$source_root" ls-files --error-unmatch -- "$path" > /dev/null 2>&1 ||
      die "packaged documentation is not tracked: $path"
  done
  git -C "$source_root" diff --quiet --ignore-submodules -- || die "tracked source changes are not releasable"
  git -C "$source_root" diff --cached --quiet --ignore-submodules -- || die "staged source changes are not releasable"
fi

tmp_dir=$(mktemp -d "${TMPDIR:-/tmp}/agentbox-release.XXXXXX")
trap 'rm -rf -- "$tmp_dir"' EXIT
root="$tmp_dir/agentbox-$version"
install -d -m 0755 "$root" "$root/bin" "$root/libexec" "$root/completions" "$root/docs" "$root/share" "$root/share/agentbox"

printf '%s\n' "$version" > "$root/VERSION"
chmod 0444 "$root/VERSION"
install -m 0555 "$source_root/bin/agentbox" "$root/bin/agentbox"
install -m 0555 "$source_root/libexec/host.sh" "$root/libexec/host.sh"
install -m 0555 "$source_root/libexec/state.py" "$root/libexec/state.py"
install -m 0444 "$source_root/completions/agentbox.bash" "$root/completions/agentbox.bash"
install -m 0444 "$source_root/completions/_agentbox" "$root/completions/_agentbox"
install -m 0444 "$source_root/completions/agentbox.fish" "$root/completions/agentbox.fish"
install -m 0555 "$source_root/setup-host-bridge.sh" "$root/setup-host-bridge.sh"
install -m 0444 "$source_root/README.md" "$root/README.md"
for path in "${packaged_docs[@]}"; do
  install -m 0444 "$source_root/$path" "$root/$path"
done
install -m 0444 "$source_root/LICENSE" "$root/LICENSE"
install -m 0444 "$source_root/THIRD_PARTY_NOTICES.md" "$root/THIRD_PARTY_NOTICES.md"
printf '%s\n' "$version" > "$root/share/agentbox/VERSION"
chmod 0444 "$root/share/agentbox/VERSION"
install -m 0444 "$source_root/README.md" "$root/share/agentbox/README.md"
install -m 0444 "$source_root/THIRD_PARTY_NOTICES.md" "$root/share/agentbox/THIRD_PARTY_NOTICES.md"

jq -cS --arg version "$version" --arg image "$repository@$index_digest" '
  .agentbox_version = $version | del(.runtime) + {runtime: {image: $image}}
' "$input" > "$root/share/agentbox/release-manifest.json"
chmod 0444 "$root/share/agentbox/release-manifest.json"

# The host validator is the release manifest contract authority.
python3 "$tooling_root/libexec/state.py" --expected-version "$version" validate-manifest "$root/share/agentbox/release-manifest.json" > /dev/null

asset="agentbox-$version.tar.gz"
if [[ $dry_run == true ]]; then
  printf 'Dry run: would create %s from %s at source %s.\n' "$asset" "$repository@$index_digest" "$source_commit"
  printf 'Platform manifests: linux/amd64@%s linux/arm64@%s\n' "$amd64_digest" "$arm64_digest"
  exit 0
fi

mkdir -p "$output_dir"
[[ ! -e "$output_dir/$asset" ]] || die "refusing to replace $output_dir/$asset"
[[ ! -e "$output_dir/$asset.sha256" ]] || die "refusing to replace $output_dir/$asset.sha256"
[[ ! -e "$output_dir/agentbox-$version.provenance.json" ]] || die "refusing to replace provenance"

epoch=$(git -C "$source_root" show -s --format=%ct "$source_commit")
tar --version | grep -F 'GNU tar' > /dev/null || die "deterministic publication requires GNU tar"
tar --sort=name --format=ustar --mtime="@$epoch" --owner=0 --group=0 --numeric-owner \
  -C "$tmp_dir" -czf "$output_dir/$asset" "agentbox-$version"

archive_sha=$(sha256_file "$output_dir/$asset")
printf '%s  %s\n' "$archive_sha" "$asset" > "$output_dir/$asset.sha256"
jq -cnS \
  --arg version "$version" --arg source_commit "$source_commit" \
  --arg image "$repository@$index_digest" --arg index "$index_digest" \
  --arg amd64 "$amd64_digest" --arg arm64 "$arm64_digest" \
  --arg archive "$asset" --arg archive_sha256 "$archive_sha" \
  '{schema_version:1,agentbox_version:$version,source_commit:$source_commit,runtime_image:$image,runtime_index_digest:$index,runtime_platform_digests:{"linux/amd64":$amd64,"linux/arm64":$arm64},archive:$archive,archive_sha256:$archive_sha256}' \
  > "$output_dir/agentbox-$version.provenance.json"

printf 'Created %s (sha256:%s).\n' "$output_dir/$asset" "$archive_sha"
