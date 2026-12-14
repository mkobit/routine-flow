# Docker Sandbox configuration

Docker Sandbox (`sbx`) environment definitions and toolchain mixin kit for running agents against this repository.

## Interface

- [`sbxenv.yaml:name`](sbxenv.yaml) (`routine-flow-codex`): Codex sandbox (`agent: codex`) mounting `workspace.path: ..` with `kits: [./kit]`.
- [`sbxenv.claude.yaml:name`](sbxenv.claude.yaml) (`routine-flow-claude`): Claude sandbox (`agent: claude`) mounting `workspace.path: ..` with `kits: [./kit]`.
- [`sbxenv.agy.yaml:name`](sbxenv.agy.yaml) (`routine-flow-agy`): Antigravity sandbox (`agent: antigravity`) accepting [`sbxenv.agy.yaml:args.hostGeminiDir`](sbxenv.agy.yaml) (default `/home/mkobit/.gemini/antigravity-cli`), mounting it via `additionalWorkspaces` (`readOnly: true`), and composing the pinned `antigravity` contrib kit with `./kit`.
- [`kit/spec.yaml:name`](kit/spec.yaml) (`routine-flow-toolchain`, `schemaVersion: "2"`, `kind: mixin`): defines `permissions.network.allow`, `environment.variables` (`PATH`, `MISE_YES`, `DISPLAY`, `XDG_RUNTIME_DIR`), `setup.install`, and `setup.startup`.

## Invariants

- [`sbxenv.yaml:workspace`](sbxenv.yaml), [`sbxenv.claude.yaml:workspace`](sbxenv.claude.yaml), and [`sbxenv.agy.yaml:workspace`](sbxenv.agy.yaml): all environments set `workspace.clone: false` and include `./kit`.
- [`kit/spec.yaml:permissions.network.allow`](kit/spec.yaml): restricts outbound network access to `mise.run`, `mise.jdx.dev`, `github.com`, `api.github.com`, `*.githubusercontent.com`, `registry.npmjs.org`, `bun.sh`, `releases.obsidian.md`, and `github-releases.githubusercontent.com`.
- [`kit/spec.yaml:setup.install`](kit/spec.yaml) and [`kit/spec.yaml:environment.variables`](kit/spec.yaml): pin `MISE_VERSION=v2026.8.14`, `bun@1.4.5`, and `github:gastownhall/beads@1.3.1` for user `1000`, and set `DISPLAY: ":99"` and `XDG_RUNTIME_DIR: /tmp/runtime-agent`.

## Side Effects

- [`kit/spec.yaml:setup.install`](kit/spec.yaml): installs `apt-get` system, Xvfb/fluxbox/noVNC, and Electron runtime packages, writes `/usr/local/bin/mise`, `/etc/profile.d/mise.sh`, and `/etc/sandbox-persistent.sh`, installs global `bun` and `beads` via `mise`, and creates `/tmp/runtime-agent` (`0700`, owned by `1000:1000`).
- [`kit/spec.yaml:setup.startup`](kit/spec.yaml): copies `antigravity-oauth-token` into `$HOME/.gemini/antigravity-cli/antigravity-oauth-token` (`chmod 600`) when a newer host token is mounted, and starts background `Xvfb :99`, `fluxbox`, `x11vnc` (port `5900`), and `websockify` noVNC (port `6080`).
