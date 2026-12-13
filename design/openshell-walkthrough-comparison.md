# Isolated OpenShell walkthrough and UX comparison workflow

Design specification for Beads spike `flow-vov2`.
This document defines a reusable "walk the app" screenshot and UX comparison workflow that runs in an isolated OpenShell MicroVM guest and supports multiple Obsidian plugin repositories (`routine-flow` and `bases-chartkit`).

## 1. Dual-ref baseline vs. candidate runner

### Execution model

One orchestrator invocation runs a single repository walkthrough specification against two targets:

- **Baseline (`before`)**: a Git ref such as `main` or a commit SHA.
- **Candidate (`after`)**: a Git ref, a feature branch, a worktree commit, or the current uncommitted working tree.

The runner executes both targets sequentially inside one disposable OpenShell sandbox under identical software rendering (`weston` headless Wayland kiosk compositor at `2560x1440` with Chromium `--disable-gpu`, `--disable-gpu-compositing`, `--disable-software-rasterizer`, and `--disable-gpu-sandbox` flags, matching `e2e/fixtures/obsidian.ts` and `e2e/openshell/test.sh`).
Running both targets in the same guest image version and Obsidian pin eliminates host display variance and ensures pixel diffs reflect plugin changes rather than environment drift.

### Build location: `git-bundle` mode only for v1

Version 1 commits to **`git-bundle` mode only** (no host-prebuilt artifact upload):

- The host exports a `git bundle` for the baseline ref (`before.bundle`) and a second bundle for the candidate ref (`after.bundle`). For an uncommitted working tree, the host builds a synthetic commit object using a temporary `GIT_INDEX_FILE` that respects `.gitignore` without touching `HEAD` or the working tree, then bundles that SHA.
- Inside the guest, `walk.sh` verifies both bundles with `git bundle verify`, unpacks each into a separate directory under `/var/tmp/` (`/var/tmp/walk-before` and `/var/tmp/walk-after`), runs `bun install --frozen-lockfile` (sharing a warm `BUN_INSTALL_CACHE_DIR` under `/var/tmp/bun-cache`), and runs `bun run build` (`main.js`, `manifest.json`, `styles.css`).
- After `before` captures finish, `walk.sh` deletes `/var/tmp/walk-before` before unpacking or building `after` to conserve MicroVM disk and tmpfs space.
- Benefit: zero dependence on host `node_modules`, zero `.gitignore` upload leaks, and every comparison builds cleanly from source inside the guest.

### Matrix: themes, viewports, and multi-window handling

The default v1 matrix covers **`dark-desktop`** and **`light-desktop`**, plus **`mobile-phone` (`390x844`)** only for steps that support mobile (dropping `mobile-tablet` from v1):

| Axis | Values | Mechanism in `routine-flow` | Mechanism in `bases-chartkit` |
| :--- | :--- | :--- | :--- |
| Theme | `light`, `dark` | `acquireObsidian()` accepts `theme: ViewMode` and calls `applyViewMode(copiedVault, theme)` (`scripts/appearance.ts`) between `setupVault()` and `launch()` | `applyViewMode` in `shared/appearance.ts` / `SURVEY_THEME=dark` in `scripts/survey-chart-types.ts` |
| Viewport | `desktop` (`1280x800` or `2560x1440`), `mobile-phone` (`390x844`) | `obsidianPage` (desktop) and `enableMobileEmulation(page, { device: 'phone' })` in `e2e/helpers/mobile.ts` | Desktop `1920x1080` (`docs:screenshots:headless`); no mobile emulation yet |

Each `(theme, viewport)` combination uses a fresh Obsidian launch because `applyViewMode` must write `.obsidian/appearance.json` before Obsidian reads it on startup, and `enableMobileEmulation` sets `EmulateMobile` in `localStorage` and reloads the renderer.
To avoid Obsidian's Electron window-size quirk (where `--window-size` is ignored and Electron opens at `~1024x800`, documented in `scripts/vault/dev.ts`), desktop viewports resize explicitly via `page.setViewportSize(...)` (Playwright) or CDP `window.resizeTo(...)` (`bases-chartkit`).

Multi-window and surface-specific rules:

- **`settings-tab`**: on desktop, `app.setting.open()` opens a separate Electron `BrowserWindow` (observed in `e2e/capture-screenshots.manual.ts`), so the walkthrough captures the new `page` from `context.waitForEvent('page')`; on `mobile-phone`, settings opens in-page as `.modal.mod-settings` (`e2e/helpers/mobile.ts`).
- **`status-bar`**: `desktop`-only; skipped on `mobile-phone` with status `skipped`.
- **Console and page errors across windows**: attach `console` and `pageerror` listeners via `context.on('page', ...)` (and to already-open pages) so secondary `BrowserWindow` errors (such as Settings) are captured alongside the main workspace window.

### Deterministic seeding and stability waits

Every run must produce deterministic screenshots across identical inputs:

1. **Fixed vault seed**: pass `VAULT_SEED=424242` (`DEFAULT_VAULT_SEED` and `ANCHOR_DATE = 2026-01-01` in `e2e/vault/seed.ts`) and strip gitignored runtime state via `stripGitignoredVaultState(vaultPath)` before launch (`e2e/global-setup.ts`).
2. **Wait for Obsidian readiness**: wait for `window.app`, `window.app.workspace.layoutReady`, plugin registration (`window.app.plugins.plugins[pluginId]`), and vault indexing completion (`waitForVaultIndexed` pattern from `bases-chartkit/scripts/compare-screenshots.ts` and `scripts/survey-chart-types.ts`, which prevents the transient "Indexing vault..." banner from polluting screenshots).
3. **Settle animations and focus**: pause timers or step simulated ticks deterministically (`e2e/capture-screenshots.manual.ts` dispatches `{ type: 'pause' }` and `{ type: 'tick' }`), blur auto-focused suggestion dropdowns when capturing modals, and allow repositories to mark known non-deterministic steps (such as `word-cloud`, `graph`, and `effect-scatter` in `bases-chartkit/scripts/compare-screenshots.ts`) with explicit per-step diff tolerances.

---

## 2. OpenShell host/guest handoff

### Verified OpenShell CLI behavior (`openshell` 0.1.12)

Inspection of `openshell --help`, `openshell sandbox --help`, and `openshell-cli/SKILL.md` confirms these constraints on the local `openshell-microvm` gateway:

- `--no-keep` deletes the sandbox immediately after the canonical main command exits and drains output. You **cannot** run `openshell sandbox download` after a `--no-keep` command completes.
- `openshell sandbox create --upload` cannot be combined with a trailing main command because uploads complete after the canonical process starts.
- `openshell sandbox upload` honors `.gitignore` by default inside a Git work tree and stops if filtering fails or selects zero files; `--no-git-ignore` disables that filter.
- `openshell sandbox download <name> <sandbox_path> [dest]` downloads files or directories from a running sandbox to the host.

### Recommended handoff lifecycle (retained scratch sandbox + `trap` cleanup)

Do **not** use `--no-keep` for walkthrough comparisons. Instead, use the `--detach` + `exec` + `download` + `delete` pattern established in `chezmoi/docs/openshell-bootstrap.md`, with `sleep infinity`:

1. **Host prepares inputs in a private temp directory (`umask 077`)**:
   - Create `before.bundle` from the baseline ref: `git bundle create "$tmp/before.bundle" "$BASELINE_REF"`.
   - Create `after.bundle` from the candidate ref (or synthetic index commit if working tree is dirty).
   - Copy the host's candidate `e2e/openshell/walk.sh` into `$tmp/inputs/walk.sh`.
2. **Host creates a disposable detached sandbox**:
   ```bash
   openshell sandbox create -g openshell-microvm \
     --name "$sandbox_name" \
     --from "$image_tag" \
     --policy "$policy_path" \
     --no-auto-providers \
     --detach \
     -- sleep infinity
   ```
   Register a host `trap cleanup EXIT INT TERM` handler that always runs `openshell sandbox delete -g openshell-microvm "$sandbox_name"` and removes temporary host staging files.
3. **Host uploads inputs**:
   ```bash
   openshell sandbox upload -g openshell-microvm "$sandbox_name" \
     --no-git-ignore "$tmp/inputs" /var/tmp/walk-in
   ```
   Using `--no-git-ignore` ensures `.bundle` files transfer cleanly even if `*.bundle` is gitignored.
4. **Host executes the uploaded candidate `walk.sh` with pass-through flags**:
   ```bash
   openshell sandbox exec -g openshell-microvm --no-tty --no-login-shell \
     "$sandbox_name" -- bash /var/tmp/walk-in/walk.sh \
     --inputs /var/tmp/walk-in --out /var/tmp/walk-out \
     "$@"
   ```
   CLI flags (`--themes`, `--viewports`, `--steps`) pass straight through to `walk.sh` without any intermediate `walk.json` or `walk-config.json`.
   Executing `/var/tmp/walk-in/walk.sh` (from the host candidate) rather than `/var/tmp/walk-before/e2e/openshell/walk.sh` avoids bootstrap version-skew when `before` predates the walkthrough runner.
5. **Fallback when `before` predates `walkthrough.manual.ts`**:
   - If the `before` checkout does not contain `e2e/walkthrough.manual.ts` (or equivalent walkthrough script), `walk.sh` builds `before`'s plugin artifacts (`main.js`, `manifest.json`, `styles.css`) and runs the candidate's `walkthrough.manual.ts` against `before`'s built plugin directory (or exits with a clear diagnostic if `--strict-baseline-spec` is requested).
6. **Host extracts the artifact bundle and deletes the sandbox**:
   ```bash
   openshell sandbox download -g openshell-microvm \
     "$sandbox_name" /var/tmp/walk-out/bundle "$host_output_dir"
   ```
   On exit, the host `trap` deletes `$sandbox_name` cleanly.

### Required `policy.yaml`, `Dockerfile`, and harness adjustments

1. **Mandatory pre-warmed Obsidian cache in `Dockerfile`**:
   - Pre-warm `/sandbox/.obsidian-cache` inside `e2e/openshell/Dockerfile` so repeated walkthrough runs do not re-download Obsidian `v1.15.1` (~100+ MB) on every disposable guest.
   - Because `/sandbox` is `read_only` in `e2e/openshell/policy.yaml` and `CACHE_DIR` in `e2e/fixtures/obsidian.ts` is currently hardcoded to `path.join(ROOT_DIR, '.obsidian-cache')` (and similarly in `bases-chartkit/scripts/run-e2e.ts`), add an `OBSIDIAN_CACHE_DIR` environment variable override to both harnesses.
   - `walk.sh` copies `/sandbox/.obsidian-cache` to writable `/var/tmp/obsidian-cache` once and sets `OBSIDIAN_CACHE_DIR=/var/tmp/obsidian-cache` for both `before` and `after`.
   - Note: `obsidian-launcher` may still query `obsidian-versions.json` over HTTPS unless cached or bypassed; keep the existing `raw.githubusercontent.com/.../obsidian-versions.json` allowlist in `policy.yaml` as fallback.
2. **Shared Weston helper**:
   - Factor Weston headless startup and cleanup out of `e2e/openshell/test.sh` into a shared helper script (for example `e2e/openshell/weston-env.sh`) sourced by both `test.sh` and `walk.sh`, instead of duplicating Weston setup.
3. **`policy.yaml` network rules**:
   - Keep `project_dependencies` (`registry.npmjs.org`, `raw.githubusercontent.com`, `github.com/obsidianmd/obsidian-releases/...`, `release-assets.githubusercontent.com`) for `bun install` and launcher fallback. `project_clone` (`github.com/mkobit/routine-flow.git`) is not needed for local `git-bundle` walkthrough runs.
   - Keep `filesystem_policy` (`read_only: [..., /sandbox]`, `read_write: [/tmp, /var/tmp, /dev/null, /dev/shm]`) and `landlock.compatibility: hard_requirement`.

---

## 3. Structured comparison bundle schema

### Directory layout

```text
<output-dir>/
  manifest.json
  report.md
  report.html
  steps/
    <step-id>/
      <theme>-<viewport>/
        before.png
        after.png
        before.dom.txt          # Accessibility tree / compact DOM snapshot
        after.dom.txt
        before.console.json     # Console warnings/errors and uncaught page errors
        after.console.json
```

Example `<step-id>`: `01-timer-idle`, `02-timer-running`, `03-side-panel`, `04-settings-tab`, `05-write-back-modal`, `06-routine-replace-modal`.
Example `<theme>-<viewport>`: `dark-desktop`, `light-desktop`, `dark-mobile-phone`.
Per-step `metrics.json` and on-disk `diff.png` files are omitted in v1 to avoid duplicating `manifest.json` and inflating bundle size.

### `manifest.json` structure

`cases[].status` is strictly one of: `identical | changed | dimension_mismatch | error | skipped`.
When `status` is `dimension_mismatch`, `error`, or `skipped`, pixel metrics (`diffPixels`, `diffPercent`, `maxDelta`) are `null` (or omitted).

```json
{
  "schemaVersion": "1.0.0",
  "runId": "2026-12-13T17-00-00Z-abc123",
  "repo": "mkobit/routine-flow",
  "pluginId": "routine-flow",
  "obsidian": {
    "appVersion": "1.15.1",
    "installerVersion": "1.15.1"
  },
  "baseline": {
    "label": "main",
    "ref": "refs/heads/main",
    "commit": "0123456789abcdef0123456789abcdef01234567",
    "dirty": false
  },
  "candidate": {
    "label": "feat/timer-polish",
    "ref": "HEAD",
    "commit": "fedcba9876543210fedcba9876543210fedcba98",
    "dirty": true
  },
  "environment": {
    "seed": 424242,
    "compositor": "weston-headless-pixman",
    "screen": "2560x1440",
    "sandboxImage": "routine-flow-e2e:local",
    "startedAt": "2026-12-13T17:00:00Z",
    "finishedAt": "2026-12-13T17:02:18Z"
  },
  "summary": {
    "totalCases": 12,
    "identical": 7,
    "changed": 4,
    "dimensionMismatches": 0,
    "errors": 0,
    "skipped": 1,
    "newErrorMessages": 0
  },
  "cases": [
    {
      "stepId": "01-timer-idle",
      "title": "Bases timer view (idle)",
      "theme": "dark",
      "viewport": "desktop",
      "viewportSize": { "width": 1280, "height": 800 },
      "status": "changed",
      "paths": {
        "beforePng": "steps/01-timer-idle/dark-desktop/before.png",
        "afterPng": "steps/01-timer-idle/dark-desktop/after.png",
        "beforeDom": "steps/01-timer-idle/dark-desktop/before.dom.txt",
        "afterDom": "steps/01-timer-idle/dark-desktop/after.dom.txt",
        "beforeConsole": "steps/01-timer-idle/dark-desktop/before.console.json",
        "afterConsole": "steps/01-timer-idle/dark-desktop/after.console.json"
      },
      "metrics": {
        "beforeWidth": 1280,
        "beforeHeight": 800,
        "afterWidth": 1280,
        "afterHeight": 800,
        "threshold": 0,
        "totalPixels": 1024000,
        "diffPixels": 1420,
        "diffPercent": 0.1387,
        "maxDelta": 64,
        "beforeErrors": 0,
        "afterErrors": 0,
        "newErrorMessagesCount": 0
      }
    }
  ]
}
```

### Diff, DOM snapshot, and exit-code semantics

- **Pixel diff (`scripts/walk-compare.ts`)**: reuse the zero-dependency 8-bit PNG decoder and comparison logic from `bases-chartkit/scripts/compare-screenshots.ts` (`diffPixels`, `diffPercent`, `maxDelta`). No SSIM or on-disk `diff.png` is generated in v1.
- **Exit-code semantics**: `scripts/walk-compare.ts` exits `0` on valid comparison runs (even when `changed > 0`), matching `compare-screenshots.ts` as a reporting tool rather than a brittle pass/fail gate. It exits non-zero only on invalid CLI inputs, missing/corrupt artifacts, or capture/runner failures.
- **DOM / accessibility tree snapshot**:
  - In `routine-flow` (Playwright): capture `page.locator(targetSelector).ariaSnapshot()` into `before.dom.txt` and `after.dom.txt`.
  - In `bases-chartkit` (`bun:test` + raw CDP, no Playwright): capture `Accessibility.getFullAXTree` over CDP and normalize it to a compact indented role/name text tree matching `ariaSnapshot()` readability.
- **Console and page errors**: attach `console` (warning/error) and `pageerror` listeners via `context.on('page', ...)` (Playwright) or CDP `Runtime.consoleAPICalled` / `Runtime.exceptionThrown` (`bases-chartkit`) and write normalized entries to `*.console.json`.

---

## 4. LLM + HITL review packet

The comparison step generates two root artifacts:

### 1. LLM triage summary (`report.md` + `manifest.json`)

`report.md` is sorted by **`(newErrorMessagesCount, afterErrors, diffPercent)` descending**, where `newErrorMessagesCount` counts normalized error messages present in `after.console.json` that did not appear in `before.console.json`.

Contents of `report.md`:

- Run metadata: baseline vs. candidate refs, commit SHAs, dirty flag, Obsidian version, `VAULT_SEED`.
- Summary counts (`totalCases`, `identical`, `changed`, `dimensionMismatches`, `errors`, `skipped`, `newErrorMessages`).
- Priority table of non-identical cases.
- Per-changed/errored-step block with metrics, normalized new console/page error messages, unified diff of `before.dom.txt` vs. `after.dom.txt`, and relative paths to `before.png` and `after.png` so an LLM only inspects changed images.

### 2. Minimal static human gallery (`report.html`)

`report.html` is a single static HTML file (<100 lines of HTML/CSS plus an optional ~20-line client-side `<canvas>` pixel-diff / opacity-toggle script) with relative links to `steps/.../*.png`:

- Displays side-by-side `Before` | `After` images (plus optional client-side canvas diff/opacity toggle), `diffPercent`, `maxDelta`, console errors, and DOM diff per case.
- No stateful review web app (`Approve`/`Needs fix`/`Ignore`) and no `bd create` command generator in v1; humans and agents record follow-up Beads issues directly via `bd` after reading the gallery.

---

## 5. Cross-repo boundary (`chezmoi` vs. per-repo)

Respecting `chezmoi/AGENTS.md` ("Consuming repositories own their Docker Sandbox kits") and the `flow-cof` precedent (`bases-chartkit` remains the canonical E2E harness until a shared package is extracted):

### Owned by `chezmoi` dotfiles

| Component | Target path in `chezmoi` source | Purpose |
| :--- | :--- | :--- |
| Thin host CLI wrapper (~60 lines) | `dot_local/bin/executable_openshell-walk.tmpl` | Creates `before`/`after` `git bundle`s (including dirty working tree via temporary `GIT_INDEX_FILE`), creates `--detach -- sleep infinity` sandbox, uploads bundles + host candidate `e2e/openshell/walk.sh`, runs `openshell sandbox exec` on `/var/tmp/walk-in/walk.sh` passing `--themes`/`--viewports`/`--steps` straight through, downloads `/var/tmp/walk-out/bundle`, and deletes the sandbox via `trap`. |
| Agent skill | `dot_local/share/agent-plugins/marketplace/exact_plugins/exact_openshell/exact_skills/exact_openshell-walkthrough/SKILL.md` | Guides agents on invoking `openshell-walk`, reading `manifest.json` / `report.md`, inspecting changed `before.png`/`after.png`, and filing Beads issues for regressions. Follows `exact_plugins/AGENTS.md` (`exact_agents/openai.yaml`, `mise run check:skill-content`, `mise run check:skill-metadata`). |

### Owned by each repository (`routine-flow`, `bases-chartkit`)

| Component | `routine-flow` path | `bases-chartkit` path |
| :--- | :--- | :--- |
| Walkthrough spec | `e2e/walkthrough.manual.ts` (evolved from `e2e/capture-screenshots.manual.ts`) | `scripts/walkthrough.ts` (evolved from `scripts/survey-chart-types.ts`) |
| Guest entrypoint | `e2e/openshell/walk.sh` (sources shared `weston-env.sh` helper; declares supported viewports) | `e2e/openshell/walk.sh` (new, sources shared Weston helper; filters unsupported viewports such as `mobile-phone` until mobile emulation exists) |
| Comparison & report generator | `scripts/walk-compare.ts` (reusing `bases-chartkit/scripts/compare-screenshots.ts` logic) | `scripts/walk-compare.ts` (shared/ported until `flow-cof` package extraction) |
| Sandbox image & policy | `e2e/openshell/Dockerfile` (pre-warmed `.obsidian-cache`), `e2e/openshell/policy.yaml` | `e2e/openshell/Dockerfile`, `e2e/openshell/policy.yaml` |
| Harness env & theme support | `OBSIDIAN_CACHE_DIR` + `theme` param in `e2e/fixtures/obsidian.ts` | `OBSIDIAN_CACHE_DIR` in `scripts/run-e2e.ts` |

---

## 6. Proposed follow-up implementation beads

Ordered list of small, concrete implementation beads for the v1 scope:

1. **Factor shared Weston helper and pre-warm Obsidian cache in `routine-flow`**
   - *Scope*: Extract Weston startup/cleanup from `e2e/openshell/test.sh` into `e2e/openshell/weston-env.sh`; pre-warm `/sandbox/.obsidian-cache` in `e2e/openshell/Dockerfile`; add `OBSIDIAN_CACHE_DIR` override and `theme: ViewMode` parameter (`applyViewMode` between `setupVault()` and `launch()`) to `e2e/fixtures/obsidian.ts`.
   - *Acceptance criteria*: `e2e/openshell/test.sh` passes using `weston-env.sh` and `OBSIDIAN_CACHE_DIR=/var/tmp/obsidian-cache` without re-downloading Obsidian at runtime.
   - *Dependencies*: None.

2. **Add `e2e/walkthrough.manual.ts` and `e2e/openshell/walk.sh` in `routine-flow`**
   - *Scope*: Add `e2e/walkthrough.manual.ts` capturing `dark-desktop`, `light-desktop`, and `mobile-phone` (where supported) PNGs, `ariaSnapshot()` `.dom.txt`, and `context.on('page', ...)` `.console.json` across `settings-tab` (`BrowserWindow` vs `.modal.mod-settings`), `status-bar` (`desktop`-only), and core views. Add `e2e/openshell/walk.sh` (`git bundle verify`, `before` build + capture + `/var/tmp/walk-before` cleanup, `after` build + capture, fallback when `before` predates `walkthrough.manual.ts`).
   - *Acceptance criteria*: Running `walk.sh` inside OpenShell against two bundles produces `before/` and `after/` step directories under `/var/tmp/walk-out/`.
   - *Dependencies*: Bead 1.

3. **Implement `scripts/walk-compare.ts` in `routine-flow`**
   - *Scope*: Port `bases-chartkit/scripts/compare-screenshots.ts` PNG decoder/diff logic into `scripts/walk-compare.ts` to emit `manifest.json` (with `identical | changed | dimension_mismatch | error | skipped`), `report.md` (sorted by `(newErrorMessagesCount, afterErrors, diffPercent)` descending), and minimal static `report.html` (<100 lines HTML/CSS + optional ~20-line canvas diff/opacity toggle). Exit `0` on valid comparison runs and non-zero only on invalid inputs or capture failures.
   - *Acceptance criteria*: Unit tests cover status classification, normalized error sorting, exit-code behavior, and `manifest.json`/`report.md`/`report.html` generation.
   - *Dependencies*: Bead 2.

4. **Add thin `openshell-walk` Bash wrapper and `openshell-walkthrough` skill in `chezmoi`**
   - *Scope*: `dot_local/bin/executable_openshell-walk.tmpl` (~60 lines: `git bundle` including dirty index via `GIT_INDEX_FILE`, `--detach -- sleep infinity`, `--no-git-ignore` upload of bundles + candidate `walk.sh`, `exec` with pass-through flags, `download`, `trap` `delete`) and `exact_openshell-walkthrough/SKILL.md` + `exact_agents/openai.yaml`.
   - *Acceptance criteria*: `openshell-walk --base main --head HEAD` runs end-to-end against `routine-flow` on `openshell-microvm` with zero leaked sandboxes; skill passes `mise run check:skill-content` and `mise run check:skill-metadata`.
   - *Dependencies*: Beads 1–3.

5. **Adopt OpenShell walkthrough runner in `bases-chartkit`**
   - *Scope*: Add `OBSIDIAN_CACHE_DIR` override to `scripts/run-e2e.ts`; add `e2e/openshell/Dockerfile`, `policy.yaml`, `walk.sh`, and `scripts/walkthrough.ts` (using CDP `Accessibility.getFullAXTree` normalized to text, skipping `mobile-phone` until mobile emulation exists, and applying `word-cloud`/`graph`/`effect-scatter` tolerances); port `scripts/walk-compare.ts`.
   - *Acceptance criteria*: `openshell-walk --base main --head HEAD` runs cleanly in `bases-chartkit` and outputs a unified `manifest.json` + `report.md` + `report.html`.
   - *Dependencies*: Bead 4.
