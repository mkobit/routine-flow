# GitHub configuration

Repository automation configuration for Dependabot ([dependabot.yml](dependabot.yml)), composite actions ([actions/](actions/README.md)), and GitHub Actions workflows ([workflows/](workflows/README.md)).

## Interface

- [`dependabot.yml:updates`](dependabot.yml): configures four update schedules: `docker` for `/e2e/openshell` (weekly), `bun` for `/` (weekly, grouped into `runtime-dependencies`, `test-tooling`, `lint-tooling`, `build-tooling`, and `e2e-tooling`), `bun` for `/docs` (monthly, grouped into `docs-dependencies`), and `github-actions` for `/` (weekly).
- [`setup-env/action.yml`](actions/setup-env/action.yml) (see [actions/README.md](actions/README.md)): composite action providing shared Bun setup and dependency installation for workflows.
- [workflows/README.md](workflows/README.md): documents [`ci.yml`](workflows/ci.yml), [`actions-lock.yml`](workflows/actions-lock.yml), [`docs.yml`](workflows/docs.yml), [`pr-title.yml`](workflows/pr-title.yml), [`release-please.yml`](workflows/release-please.yml), [`release.yml`](workflows/release.yml), and [`sbx-validation.yml`](workflows/sbx-validation.yml).

## Invariants

- [`dependabot.yml:ignore`](dependabot.yml): blocks `version-update:semver-major` updates for `typescript` in the root `bun` ecosystem.
- [`dependabot.yml:cooldown`](dependabot.yml): enforces `default-days: 21` before Dependabot opens `github-actions` update PRs.
- [`actions-lock.yml:verify`](workflows/actions-lock.yml) and [`actions.lock`](workflows/actions.lock): every action referenced in `.github/workflows/` must match its pinned entry in `actions.lock`.

## Side Effects

- [`dependabot.yml:open-pull-requests-limit`](dependabot.yml): opens automated dependency PRs with `deps` commit prefixes (capped at 25 for root `bun`, 10 for `/docs` `bun`, and 5 for `github-actions`).
- Workflows under [workflows/](workflows/README.md) upload build, coverage, and Playwright artifacts, publish GitHub Pages, write PR commit statuses, and manage GitHub releases.
