#!/usr/bin/env bash
set -Eeuo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=e2e/openshell/weston-env.sh
source "$script_dir/weston-env.sh"

scratch=$(mktemp -d /var/tmp/routine-flow-e2e.XXXXXXXX)
cleanup() {
    stop_weston
    rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export TMPDIR="$scratch"
export BUN_INSTALL_CACHE_DIR="$scratch/bun-cache"
if [[ -d /sandbox/.obsidian-cache && ! -d /var/tmp/obsidian-cache ]]; then
    cp -a /sandbox/.obsidian-cache /var/tmp/obsidian-cache
fi
export OBSIDIAN_CACHE_DIR="${OBSIDIAN_CACHE_DIR:-/var/tmp/obsidian-cache}"

bun install --frozen-lockfile
start_weston "$scratch"

bun run test:e2e "$@"
