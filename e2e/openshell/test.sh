#!/usr/bin/env bash
set -Eeuo pipefail

scratch=$(mktemp -d /var/tmp/routine-flow-e2e.XXXXXXXX)
weston_pid=
cleanup() {
    if [[ -n $weston_pid ]]; then
        kill "$weston_pid" 2>/dev/null || true
        wait "$weston_pid" 2>/dev/null || true
    fi
    rm -rf -- "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

export TMPDIR="$scratch" XDG_RUNTIME_DIR="$scratch/run" XDG_CACHE_HOME="$scratch/cache"
export BUN_INSTALL_CACHE_DIR="$scratch/bun-cache"
export WAYLAND_DISPLAY=wayland-routine-flow XDG_SESSION_TYPE=wayland
unset DISPLAY
mkdir -m 700 "$XDG_RUNTIME_DIR" "$XDG_CACHE_HOME"

bun install --frozen-lockfile
weston --no-config --shell=kiosk-shell.so --backend=headless-backend.so \
    --use-pixman --width=2560 --height=1440 --socket="$WAYLAND_DISPLAY" > "$scratch/weston.log" 2>&1 &
weston_pid=$!
for ((attempt = 0; attempt < 10; attempt++)); do
    if [[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]]; then
        break
    fi
    kill -0 "$weston_pid" 2>/dev/null || break
    sleep 1
done
if ! wayland-info > /dev/null; then
    cat "$scratch/weston.log" >&2
    exit 1
fi

bun run test:e2e "$@"
