# GitHub Actions workflows

This directory stores the CI, release, documentation, and validation workflows, plus the dependency lockfile [actions.lock](actions.lock).

## Lockfile maintenance

Install the pinned CLI extension before you update or verify workflow dependencies:

```bash
gh extension install github/gh-actions-lock --pin v0.5.1
```

Refresh or onboard workflow action pins (migrating local `./` action references to `$/`):

```bash
gh actions-lock --migrate-local-actions
```

Re-resolve all tracked refs to their current upstream commits:

```bash
gh actions-lock --relock
```

## Verification

Run the same strict check that CI runs:

```bash
gh actions-lock --verify
```

Run an offline coverage check without network calls:

```bash
gh actions-lock --verify-local
```

## Interface

- [`ci.yml`](ci.yml): runs on `push` (`main`), `pull_request` (`**`), and `workflow_dispatch`. Defines jobs `build` (outputs `artifact-name`; runs `bun run build`), `typecheck` (`bun run typecheck`), `lint` (`bun run lint`), `test` (`bun run test:coverage`), and `e2e` (`needs: build`; runs `xvfb-run --auto-servernum --server-args="-screen 0 1280x1024x24" bun run test:e2e`).
- [`actions-lock.yml`](actions-lock.yml): runs on `push` (`main`), `pull_request` (`**`), and `workflow_dispatch`. Job `verify` runs `github/gh-actions-lock@verify/v0.5.1`.
- [`docs.yml`](docs.yml): runs on `push` (`main`), `pull_request` (`**`) for `docs/**`, and `workflow_dispatch`. Defines jobs `build` (runs `bun install` and `bun run build` in `docs`) and `deploy` (`needs: build`).
- [`pr-title.yml`](pr-title.yml): runs on `pull_request` (`opened`, `edited`, `synchronize`, `reopened`). Job `validate` runs `amannn/action-semantic-pull-request@v6.1.2` for types `feat`, `fix`, `perf`, `deps`, `docs`, `infra`, `build`, `ci`, `chore`, `test`, `refactor`, `style`, and `revert`.
- [`release-please.yml`](release-please.yml): runs on `push` to `main`. Job `release-please` (outputs `release-created`, `tag`) runs [`run-release-please.ts`](../../scripts/release/run-release-please.ts) to open or update the release PR or to create the tag and draft release, and job `publish` (`needs: release-please`) calls [`release.yml`](release.yml) with `tag`.
- [`release.yml`](release.yml): reusable (`workflow_call`) and manual (`workflow_dispatch`) workflow accepting required string input `inputs.tag`. Job `release` checks out `refs/tags/${{ inputs.tag }}`, runs `bun run build`, and publishes the release.
- [`sbx-validation.yml`](sbx-validation.yml): runs on `push` (`main`) and `pull_request` (`**`) for `.sbx/**`, `.mise/**`, and `.github/workflows/sbx-validation.yml`, weekly `schedule` (`"0 4 * * 1"`), and `workflow_dispatch`. Job `validate` checks `.sbx/kit/install.sh` syntax (`sh -n`) and builds `.sbx/kit/Dockerfile` (`docker build`).

## Invariants

- [`actions.lock:workflows`](actions.lock) and [`actions-lock.yml:jobs.verify`](actions-lock.yml): all workflow action references must match their pinned entries in `actions.lock`.
- [`ci.yml:jobs.e2e`](ci.yml): depends on `build`, downloads `needs.build.outputs.artifact-name`, and caches `.obsidian-cache` keyed by `bun.lock` and `e2e/obsidian-version.json`.
- [`release-please.yml:jobs.release-please`](release-please.yml): installs only the locked dependencies, runs no lifecycle scripts, and gives `RELEASE_PLEASE_TOKEN` only to the step that runs Release Please.
- [`release.yml:jobs.release`](release.yml): validates the CalVer tag with `scripts/release/validate-calver.sh`, requires `manifest.json` `.version` to match the tag, and requires the GitHub release to be a draft (`isDraft == true`) before uploading assets.
- [`actions-lock.yml:permissions`](actions-lock.yml), [`pr-title.yml:permissions`](pr-title.yml), [`release-please.yml:permissions`](release-please.yml), [`release.yml:permissions`](release.yml), and [`sbx-validation.yml:permissions`](sbx-validation.yml): default `permissions: {}` at workflow level and grant only required per-job scopes.

## Side Effects

- [`ci.yml:jobs.build`](ci.yml), [`ci.yml:jobs.test`](ci.yml), and [`ci.yml:jobs.e2e`](ci.yml): upload plugin artifacts (`main.js`, `manifest.json`, `styles.css`), a zipped `<artifact-name>-bundle`, `coverage/`, and `playwright-report/`, and append bundle instructions to `$GITHUB_STEP_SUMMARY`.
- [`docs.yml:jobs.deploy`](docs.yml): uploads `docs/build` as a Pages artifact and deploys to the `github-pages` environment on `push` to `main`.
- [`release-please.yml:jobs.release-please`](release-please.yml) and [`release.yml:jobs.release`](release.yml): open or update release PRs, create draft releases using `secrets.RELEASE_PLEASE_TOKEN` (job `release-please` uses the `release-please` environment, which permits only `main`), upload `main.js`, `manifest.json`, and `styles.css` with `gh release upload --clobber`, and publish via `gh release edit --draft=false`.
- [`sbx-validation.yml:jobs.validate`](sbx-validation.yml): downloads and installs `/tmp/sbx.deb` via `apt-get` and caches it in Actions cache.
