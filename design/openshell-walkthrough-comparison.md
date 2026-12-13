# Isolated OpenShell walkthrough and UX comparison workflow

Design specification for Beads spike `flow-vov2`.
This document defines a reusable "walk the app" screenshot and UX comparison workflow that runs in an isolated OpenShell MicroVM guest and supports multiple Obsidian plugin repositories (`routine-flow` and `bases-chartkit`).

## 1. Agent-controlled directory comparison runner

### Execution model

One orchestrator invocation compares **two plain directories** inside **one disposable OpenShell guest**:

- **Baseline (`before`)**: a directory containing the baseline version (for example from a Git worktree, a `jj` workspace, a built plugin folder, or a prerelease bundle).
- **Candidate (`after`)**: a directory containing the candidate version to test.

Using two plain directories removes all Git coupling (`git bundle`, temporary `GIT_INDEX_FILE`, or branch/ref assumptions) so the workflow works regardless of VCS.
Running both targets inside **one** isolated OpenShell sandbox avoids two-guest coordinator overhead while keeping the host and other sandboxes isolated.

An agent drives the comparison using skill guidance (Section 5):

1. Start Obsidian under `weston` headless Wayland kiosk (`2560x1440`, with Chromium `--disable-gpu`, `--disable-gpu-compositing`, `--disable-software-rasterizer`, and `--disable-gpu-sandbox` flags from `e2e/fixtures/obsidian.ts` and `e2e/openshell/test.sh`) against `before/` and `after/` sequentially (or on separate ephemeral CDP ports when side-by-side interactive probing is needed).
2. Execute matching walkthrough actions across both targets.
3. Capture PNG screenshots, accessibility/DOM snapshots, and console/page errors into `/var/tmp/walk-out/`.
4. Cleanly close Obsidian and Weston resources before exiting.

### Build and cleanup inside the guest

- Inside the guest, `walk.sh` receives `/var/tmp/walk-in/before` and `/var/tmp/walk-in/after` (each either a source directory needing `bun install --frozen-lockfile && bun run build`, or an already-built plugin directory with `main.js`, `manifest.json`, and `styles.css`).
- When building from source, both targets share a warm `BUN_INSTALL_CACHE_DIR` under `/var/tmp/bun-cache`.
- After `before` captures finish in sequential mode, `walk.sh` removes `/var/tmp/walk-before` working/build artifacts before preparing `after` to conserve MicroVM disk and tmpfs space.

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

1. **Host stages two plain directories**:
   - The caller provides two directory paths (`--before <dir>` and `--after <dir>`), which can come from worktrees, `jj` workspaces, unpacked prerelease archives, or any local directory.
   - Staging excludes heavy local artifacts (such as `node_modules` and `.obsidian-cache`) before upload unless prebuilt mode is used.
2. **Host creates one disposable detached sandbox**:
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
3. **Host uploads `before/`, `after/`, and the candidate `walk.sh`**:
   ```bash
   openshell sandbox upload -g openshell-microvm "$sandbox_name" \
     --no-git-ignore "$before_dir" /var/tmp/walk-in/before
   openshell sandbox upload -g openshell-microvm "$sandbox_name" \
     --no-git-ignore "$after_dir" /var/tmp/walk-in/after
   openshell sandbox upload -g openshell-microvm "$sandbox_name" \
     --no-git-ignore "$walk_sh" /var/tmp/walk-in/walk.sh
   ```
4. **Host (or agent) executes `/var/tmp/walk-in/walk.sh` with pass-through flags**:
   ```bash
   openshell sandbox exec -g openshell-microvm --no-tty --no-login-shell \
     "$sandbox_name" -- bash /var/tmp/walk-in/walk.sh \
     --before /var/tmp/walk-in/before \
     --after /var/tmp/walk-in/after \
     --out /var/tmp/walk-out \
     "$@"
   ```
   CLI flags (`--themes`, `--viewports`, `--steps`) pass straight through to `walk.sh` without any intermediate config file.
   Executing `/var/tmp/walk-in/walk.sh` (from the candidate directory) avoids bootstrap version-skew when `before/` predates the walkthrough runner.
5. **Fallback when `before/` predates the walkthrough spec**:
   - If `before/` does not contain `e2e/walkthrough.manual.ts` (or equivalent walkthrough script), `walk.sh` builds `before/`'s plugin artifacts (`main.js`, `manifest.json`, `styles.css`) and runs the candidate's `walkthrough.manual.ts` against `before/`'s built plugin directory (or exits with a clear diagnostic if `--strict-baseline-spec` is requested).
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
   - Keep `project_dependencies` (`registry.npmjs.org`, `raw.githubusercontent.com`, `github.com/obsidianmd/obsidian-releases/...`, `release-assets.githubusercontent.com`) for `bun install` and launcher fallback. `project_clone` (`github.com/mkobit/routine-flow.git`) is not needed for directory-upload walkthrough runs.
   - Keep `filesystem_policy` (`read_only: [..., /sandbox]`, `read_write: [/tmp, /var/tmp, /dev/null, /dev/shm]`) and `landlock.compatibility: hard_requirement`.

### Future stretch goal: interactive live-app testing

Exposing a live running Obsidian desktop window over a remote endpoint for interactive human testing is difficult in a headless sandbox and is **deferred** from v1.
In the interim, use prerelease bundles or experimental releases for interactive human testing outside the sandbox until a fuller remote-display workflow exists.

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
    "label": "before",
    "sourcePath": "/path/to/before"
  },
  "candidate": {
    "label": "after",
    "sourcePath": "/path/to/after"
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

- Run metadata: baseline vs. candidate directory labels, Obsidian version, `VAULT_SEED`.
- Summary counts (`totalCases`, `identical`, `changed`, `dimensionMismatches`, `errors`, `skipped`, `newErrorMessages`).
- Priority table of non-identical cases.
- Per-changed/errored-step block with metrics, normalized new console/page error messages, unified diff of `before.dom.txt` vs. `after.dom.txt`, and relative paths to `before.png` and `after.png` so an LLM only inspects changed images.

### 2. Minimal static human gallery (`report.html`)

`report.html` is a single static HTML file (<100 lines of HTML/CSS plus an optional ~20-line client-side `<canvas>` pixel-diff / opacity-toggle script) with relative links to `steps/.../*.png`:

- Displays side-by-side `Before` | `After` images (plus optional client-side canvas diff/opacity toggle), `diffPercent`, `maxDelta`, console errors, and DOM diff per case.
- No stateful review web app (`Approve`/`Needs fix`/`Ignore`) and no `bd create` command generator in v1; the Beads/HITL review skill guides agents on attaching images and recording follow-up issues via `bd`.

---

## 5. Cross-repo boundary (`chezmoi` vs. per-repo)

Respecting `chezmoi/AGENTS.md` ("Consuming repositories own their Docker Sandbox kits") and the `flow-cof` precedent (`bases-chartkit` remains the canonical E2E harness until a shared package is extracted):

### Owned by `chezmoi` dotfiles

| Component | Target path in `chezmoi` source | Purpose |
| :--- | :--- | :--- |
| Thin VCS-agnostic host CLI wrapper (~60 lines) | `dot_local/bin/executable_openshell-walk.tmpl` | Takes `--before <dir>` and `--after <dir>`, creates `--detach -- sleep infinity` sandbox, uploads both directories + candidate `e2e/openshell/walk.sh` with `--no-git-ignore`, runs `openshell sandbox exec` on `/var/tmp/walk-in/walk.sh` passing `--themes`/`--viewports`/`--steps` straight through, downloads `/var/tmp/walk-out/bundle`, and deletes the sandbox via `trap`. |
| Capture & resource-control skill | `dot_local/share/agent-plugins/marketplace/exact_plugins/exact_openshell/exact_skills/exact_openshell-walkthrough/SKILL.md` | Guides agents on starting, driving, capturing, and cleanly tearing down Obsidian/Weston resources inside an isolated OpenShell guest (including sequential vs. dual-CDP port control). |
| HITL & Beads review orchestration skill | `dot_local/share/agent-plugins/marketplace/exact_plugins/exact_openshell/exact_skills/exact_bead-visual-review/SKILL.md` | Guides agents on running `scripts/walk-compare.ts`, reading `manifest.json` / `report.md`, attaching or linking captured PNGs and `report.html` to Beads issues or PRs, and presenting a structured HITL review packet. |

Both skills follow `exact_plugins/AGENTS.md` (`exact_agents/openai.yaml`, `mise run check:skill-content`, `mise run check:skill-metadata`).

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

1. **`flow-x66h`: Factor shared Weston helper and pre-warm Obsidian cache in `routine-flow`**
   - *Scope*: Extract Weston startup/cleanup from `e2e/openshell/test.sh` into `e2e/openshell/weston-env.sh`; pre-warm `/sandbox/.obsidian-cache` in `e2e/openshell/Dockerfile`; add `OBSIDIAN_CACHE_DIR` override and `theme: ViewMode` parameter (`applyViewMode` between `setupVault()` and `launch()`) to `e2e/fixtures/obsidian.ts`.
   - *Acceptance criteria*: `e2e/openshell/test.sh` passes using `weston-env.sh` and `OBSIDIAN_CACHE_DIR=/var/tmp/obsidian-cache` without re-downloading Obsidian at runtime.
   - *Dependencies*: None.

2. **`flow-kg9y`: Add `e2e/walkthrough.manual.ts` and `e2e/openshell/walk.sh` in `routine-flow`**
   - *Scope*: Add `e2e/walkthrough.manual.ts` capturing `dark-desktop`, `light-desktop`, and `mobile-phone` (where supported) PNGs, `ariaSnapshot()` `.dom.txt`, and `context.on('page', ...)` `.console.json` across `settings-tab` (`BrowserWindow` vs `.modal.mod-settings`), `status-bar` (`desktop`-only), and core views. Add `e2e/openshell/walk.sh` accepting `--before <dir>` and `--after <dir>` (build or use prebuilt plugin artifacts, capture `before` + clean `/var/tmp/walk-before`, capture `after`, fallback when `before` predates `walkthrough.manual.ts`, clean teardown of Obsidian/Weston).
   - *Acceptance criteria*: Running `walk.sh` inside OpenShell against two directories produces `before/` and `after/` step directories under `/var/tmp/walk-out/`.
   - *Dependencies*: `flow-x66h`.

3. **`flow-o5cl`: Implement `scripts/walk-compare.ts` in `routine-flow`**
   - *Scope*: Port `bases-chartkit/scripts/compare-screenshots.ts` PNG decoder/diff logic into `scripts/walk-compare.ts` to compare two capture directories and emit `manifest.json` (`identical | changed | dimension_mismatch | error | skipped`), `report.md` (sorted by `(newErrorMessagesCount, afterErrors, diffPercent)` descending), and minimal static `report.html` (<100 lines HTML/CSS + optional ~20-line canvas diff/opacity toggle). Exit `0` on valid comparison runs and non-zero only on invalid inputs or capture failures.
   - *Acceptance criteria*: Unit tests cover status classification, normalized error sorting, exit-code behavior, and `manifest.json`/`report.md`/`report.html` generation.
   - *Dependencies*: `flow-kg9y`.

4. **`flow-ql9l`: Add thin `openshell-walk` wrapper and two walkthrough/review skills in `chezmoi`**
   - *Scope*: Add `dot_local/bin/executable_openshell-walk.tmpl` (~60 lines: VCS-agnostic `--before <dir>` / `--after <dir>` staging, `--detach -- sleep infinity`, `--no-git-ignore` upload of both directories + candidate `walk.sh`, `exec` with pass-through flags, `download`, `trap` `delete`), `exact_openshell-walkthrough/SKILL.md` (starting/driving/capturing/closing Obsidian and Weston resources inside an isolated OpenShell guest), and `exact_bead-visual-review/SKILL.md` (running `walk-compare.ts`, attaching/linking images to Beads issues or PRs, and presenting a HITL review packet).
   - *Acceptance criteria*: `openshell-walk --before <dir-a> --after <dir-b>` runs end-to-end against `routine-flow` on `openshell-microvm` with zero leaked sandboxes; both skills pass `mise run check:skill-content` and `mise run check:skill-metadata`.
   - *Dependencies*: `flow-x66h`, `flow-kg9y`, `flow-o5cl`.

5. **`flow-jaw5`: Adopt OpenShell walkthrough runner in `bases-chartkit`**
   - *Scope*: Add `OBSIDIAN_CACHE_DIR` override to `scripts/run-e2e.ts`; add `e2e/openshell/Dockerfile`, `policy.yaml`, `walk.sh`, and `scripts/walkthrough.ts` (using CDP `Accessibility.getFullAXTree` normalized to text, skipping `mobile-phone` until mobile emulation exists, and applying `word-cloud`/`graph`/`effect-scatter` tolerances); port `scripts/walk-compare.ts`.
   - *Acceptance criteria*: `openshell-walk --before <dir-a> --after <dir-b>` runs cleanly in `bases-chartkit` and outputs a unified `manifest.json` + `report.md` + `report.html`.
   - *Dependencies*: `flow-ql9l`.
