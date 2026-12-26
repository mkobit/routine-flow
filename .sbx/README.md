# Docker Sandbox configuration

Docker Sandbox (`sbx`) environment definitions and thin v3 project mixin for running agents against this repository.

## Interface

- [`sbxenv.yaml`](sbxenv.yaml): parameterized multi-agent environment (`args.agent`, default `codex`; `args.kitsDir`, pass `--env-arg kitsDir="$HOME/.local/share/sbx-kits"`) mounting `workspace.path: ..` (`clone: false`) and composing three layers:
  1. `personal-base`: base `mise`, `chezmoi`, and OS tools.
  2. `xvfb-electron` and `beads`: capability mixins for virtual display/Electron runtime (`DISPLAY=:99`, `fluxbox`, `x11vnc`, `noVNC`) and pinned `bd`.
  3. `./kit`: thin per-repo v3 project mixin.
- [`sbxenv.visual-review.yaml`](sbxenv.visual-review.yaml): visual review environment used by `e2e/README.md`.
- [`kit/spec.yaml`](kit/spec.yaml) (`schemaVersion: "3"`, `kind: mixin`): defines runtime network policy and delegates build-time pre-staging to [`kit/Dockerfile`](kit/Dockerfile) and project `mise` trust to [`kit/install.sh`](kit/install.sh).

## Invariants

- [`sbxenv.yaml`](sbxenv.yaml): sets `workspace.clone: false`, parameterizes `agent` (for example `codex`, `claude`, or `shell`), and keeps secrets, PEM keys, and host credential mounts out of tracked files.
- [`kit/Dockerfile`](kit/Dockerfile): ends in `FROM scratch`, pins `BUN_VERSION=1.5.0` with SHA-256 verification for `amd64` and `arm64`, and copies `bun`, `bunx`, and `install.sh` without `ENTRYPOINT`, `CMD`, `USER`, or `WORKDIR`.
- [`kit/spec.yaml`](kit/spec.yaml): restricts project runtime egress to `bun.sh`, `registry.npmjs.org`, `releases.obsidian.md`, `github.com`, `api.github.com`, `*.githubusercontent.com`, and `mise.jdx.dev`.

## Side Effects

- [`kit/Dockerfile`](kit/Dockerfile): stages `/home/agent/.local/bin/bun`, `/home/agent/.local/bin/bunx`, and `/opt/sbx-kits/routine-flow/install.sh` at image build time.
- [`kit/install.sh`](kit/install.sh): runs `mise trust "$WORKSPACE_DIR/.mise/config.toml"` during sandbox install when the project `mise` config exists.
