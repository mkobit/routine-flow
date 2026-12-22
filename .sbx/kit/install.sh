#!/bin/sh
set -eu

export PATH="/home/agent/.local/bin:/home/agent/.local/share/mise/shims:$PATH"
export MISE_YES=1

if [ -n "${WORKSPACE_DIR:-}" ] && [ -f "$WORKSPACE_DIR/.mise/config.toml" ] && command -v mise >/dev/null 2>&1; then
    mise trust "$WORKSPACE_DIR/.mise/config.toml"
fi
