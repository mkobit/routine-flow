#!/usr/bin/env bash
# Shared headless Weston startup and cleanup helpers for OpenShell scripts.
# Intended to be sourced, not executed directly.

WESTON_PID=
_WESTON_OWN_SCRATCH=

start_weston() {
    local runtime_root="${1:-}"
    if [[ -z $runtime_root ]]; then
        _WESTON_OWN_SCRATCH=$(mktemp -d /var/tmp/weston-env.XXXXXXXX)
        runtime_root="$_WESTON_OWN_SCRATCH"
    fi

    export XDG_RUNTIME_DIR="$runtime_root/run"
    export XDG_CACHE_HOME="$runtime_root/cache"
    export WAYLAND_DISPLAY="${WAYLAND_DISPLAY:-wayland-routine-flow}"
    export XDG_SESSION_TYPE=wayland
    unset DISPLAY
    mkdir -p "$XDG_RUNTIME_DIR" "$XDG_CACHE_HOME"
    chmod 700 "$XDG_RUNTIME_DIR" "$XDG_CACHE_HOME"

    local weston_log="$runtime_root/weston.log"
    weston --no-config --shell=kiosk-shell.so --backend=headless-backend.so \
        --use-pixman --width=2560 --height=1440 --socket="$WAYLAND_DISPLAY" > "$weston_log" 2>&1 &
    WESTON_PID=$!

    local attempt
    for ((attempt = 0; attempt < 10; attempt++)); do
        if [[ -S "$XDG_RUNTIME_DIR/$WAYLAND_DISPLAY" ]]; then
            break
        fi
        kill -0 "$WESTON_PID" 2>/dev/null || break
        sleep 1
    done

    if ! wayland-info > /dev/null; then
        cat "$weston_log" >&2
        return 1
    fi
}

stop_weston() {
    if [[ -n ${WESTON_PID:-} ]]; then
        kill "$WESTON_PID" 2>/dev/null || true
        wait "$WESTON_PID" 2>/dev/null || true
        WESTON_PID=
    fi
    if [[ -n ${_WESTON_OWN_SCRATCH:-} ]]; then
        rm -rf -- "$_WESTON_OWN_SCRATCH"
        _WESTON_OWN_SCRATCH=
    fi
}
