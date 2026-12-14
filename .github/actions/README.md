# GitHub composite actions

Shared composite actions invoked by repository workflows.

## Interface

- [`setup-env/action.yml:name`](setup-env/action.yml) (`Setup Bun and Install`): composite action (`runs.using: "composite"`) that installs Bun and workspace dependencies.
- [`setup-env/action.yml:inputs.bun-version-file`](setup-env/action.yml): optional path to the file specifying the Bun version; defaults to `package.json`.

## Invariants

- [`setup-env/action.yml:runs.steps`](setup-env/action.yml): pins `oven-sh/setup-bun@v2.2.0` to read `inputs.bun-version-file` before running `bun install` in `bash`.

## Side Effects

- [`setup-env/action.yml:runs.steps`](setup-env/action.yml): installs the Bun binary onto the runner `PATH` and populates `node_modules` via `bun install`.
