# GitHub composite actions

Shared composite actions invoked by repository workflows.

## Interface

- [`setup-env/action.yml:name`](setup-env/action.yml) (`Setup Bun and Install`): composite action (`runs.using: "composite"`) that installs Bun and workspace dependencies.

## Invariants

- [`setup-env/action.yml:runs.steps`](setup-env/action.yml): uses `jdx/mise-action@v5.4.0` to install only the Bun version from [`.mise/config.toml`](../../.mise/config.toml), checked against `.mise/mise.lock`, before running `bun install` in `bash`.

## Side Effects

- [`setup-env/action.yml:runs.steps`](setup-env/action.yml): installs the Bun binary onto the runner `PATH` and populates `node_modules` via `bun install`.
