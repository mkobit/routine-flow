# End-to-end test suite

Playwright test suite, global setup, walkthrough capture, screenshot regeneration, and end-to-end routine workflow specs running against real Obsidian Desktop instances.

## Visual review

On Linux, install Xvfb, GNU timeout, and FFmpeg. From the repository root, run the same walkthrough on both revisions. Use a new output directory for each run. Omit the output argument to create a timestamped run under the current checkout's `.scratch/visual-review/`.

```bash
mise run vault:review .scratch/visual-review/before
# Make the candidate change after mockup review.
mise run vault:review .scratch/visual-review/after
mise run vault:review:compare .scratch/visual-review/before .scratch/visual-review/after
```

Mise builds the plugin before each capture. The default walkthrough starts one isolated Obsidian instance and captures the timer in its idle and running states. The running case includes a GIF of the Start interaction. Set `VAULT_REVIEW_TIMEOUT` to change the default three-minute limit. Use the same theme, viewport, steps, and example data for both runs. Pass walkthrough options such as `--themes dark` to override the defaults.

### Choose a pointer action

Use `--action` to select `hover`, `click` (left), `right-click`, `middle-click`, `mod-hover`, `mod-click`, `mod-right-click`, or `mod-middle-click`. Mod is Ctrl on Linux and Windows and Command on macOS.

```bash
mise run vault:review .scratch/visual-review/before-right-click --action right-click
mise run vault:review --action mod-middle-click
```

Action mode records the idle timer and the selected input on the desktop Start button. The result and GIF are in the `08-timer-input` case. A gesture can leave the timer unchanged. When you omit `--action`, the walkthrough still clicks Start and verifies that the timer runs. Compare two captures of the same action.

### Docker Sandbox

Run `mise run vault:review` inside a sandbox that has the repository tools installed. To provision a dedicated sandbox with the current SBX CLI, run these commands from the checkout that owns the captures:

```bash
sbx env create .sbx/sbxenv.visual-review.yaml
sbx env exec .sbx/sbxenv.visual-review.yaml -- ./.mise/tasks/vault/review/setup
sbx env exec .sbx/sbxenv.visual-review.yaml -- mise run vault:review
```

Run the setup task directly once if the sandbox has no Mise binary. If Mise is already available, use `mise run vault:review:setup` inside the sandbox. It installs Xvfb, FFmpeg, the Electron runtime libraries, and the locked project tools. For a second worktree, use a distinct `--name` on all three commands. Each sandbox mounts its own checkout and writes captures to that checkout's `.scratch/`.

### Review the captures

Open `comparison/report.html` in the candidate directory for PNG, DOM, and console differences. Play the two `capture.gif` files from the `02-timer-running` cases to review the interaction. Use `mise run vault:dev` and `mise run vault:screenshot` for hands-on exploration and capture with a display.

Describe the user goal and capture the current state before changing the UI. Follow the [Routine Flow design workflow](../design/AGENTS.md) to sketch and review the relevant surface in the existing Stitch project. After mockup review, implement the selected change and replay the same walkthrough. Use the images, GIFs, and behavior checks to decide whether to accept or revise the change.

## Subdirectories

- [fixtures/README.md](fixtures/README.md) — Obsidian fixtures and subprocess cleanup.
- [helpers/README.md](helpers/README.md) — Renderer evaluation (`evaluateObsidian`), Bases view selection, and mobile emulation helpers.
- [openshell/README.md](openshell/README.md) — OpenShell container image, network/filesystem policy, and headless Weston runner.
- [specs/README.md](specs/README.md) — Feature and UI specs under `modals/`, `platform/`, and `views/`.
- [vault/README.md](vault/README.md) — Deterministic note schema, frontmatter serializer, vault writer, and routine note generators.

## Interface

- [../playwright.config.ts](../playwright.config.ts) runs `**/*.e2e.ts` with `workers: 1` and [global-setup.ts:globalSetup](global-setup.ts).
- [capture-screenshots.manual.ts](capture-screenshots.manual.ts) runs the native walkthrough to regenerate documentation screenshots.
- [walkthrough-options.ts](walkthrough-options.ts) exposes CLI option parsing and target/step helpers ([walkthrough-options.ts:parseWalkthroughArgs](walkthrough-options.ts), [walkthrough-options.ts:WALKTHROUGH_STEPS](walkthrough-options.ts), [walkthrough-options.ts:DEFAULT_WALKTHROUGH_TARGETS](walkthrough-options.ts), [walkthrough-options.ts:WALKTHROUGH_ENV_KEYS](walkthrough-options.ts), [walkthrough-options.ts:serializeWalkthroughOptionsToEnv](walkthrough-options.ts), [walkthrough-options.ts:readWalkthroughOptionsFromEnv](walkthrough-options.ts)) with flags `--plugin-dir <dir>`, `--out <dir>`, `--themes <list>`, `--viewports <list>`, and `--steps <list>`.
- [obsidian-version.json](obsidian-version.json) pins [obsidian-version.json:appVersion](obsidian-version.json) and [obsidian-version.json:installerVersion](obsidian-version.json) (`1.15.1`).
- [obsidian-internal.d.ts](obsidian-internal.d.ts) augments `Window` (`window.app`) and `obsidian` internal interfaces (`PluginsRegistry`, `SettingManager`, `InternalPluginsRegistry`, `App.isMobile`).
- Root workflow specs verify end-to-end routine flows: [chore-blitz.e2e.ts](chore-blitz.e2e.ts), [focus-sandwich.e2e.ts](focus-sandwich.e2e.ts), [leitner-box.e2e.ts](leitner-box.e2e.ts), [random-selector.e2e.ts](random-selector.e2e.ts), [review-cadences.e2e.ts](review-cadences.e2e.ts), and [reward-economy.e2e.ts](reward-economy.e2e.ts).

## Invariants

- The native walkthrough prepares and removes its own temporary vault. It loads the built plugin given by `--plugin-dir`.
- Playwright runs the remaining desktop cases with one worker. Bun runs the native mobile and Settings cases.
- Native captures mark their accessibility snapshot format. Comparison reports retain the PNG and console comparison across formats and show a message in place of the accessibility diff.


## Side Effects

- [capture-screenshots.manual.ts](capture-screenshots.manual.ts) writes PNG screenshots to `docs/static/img/screenshots/`.
- [walkthrough.manual.ts](walkthrough.manual.ts) writes `capture.png`, `capture.dom.txt`, `capture.console.json`, and manifest files under the configured `--out` directory.
