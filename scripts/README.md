# Scripts

Automation scripts for Obsidian vault management, walkthrough capture, visual comparison, and releases.

Subdirectories:
- [release/README.md](release/README.md): Release version validation and `versions.json` synchronization.
- [vault/README.md](vault/README.md): Example and live vault launch, reload, install, eval, screenshot, and sync CLIs.
- [walk-compare/README.md](walk-compare/README.md): PNG diffing, DOM diffing, and Markdown/HTML report helpers.

## Interface

- [appearance.ts](appearance.ts): Theme preset helper exporting [appearance.ts:OBSIDIAN_THEME_BY_MODE](appearance.ts), [appearance.ts:ViewMode](appearance.ts), and [appearance.ts:applyViewMode](appearance.ts).
- [initial-workspace.ts](initial-workspace.ts): Workspace layout preset helper exporting [initial-workspace.ts:BaseViewState](initial-workspace.ts), [initial-workspace.ts:MarkdownViewState](initial-workspace.ts), [initial-workspace.ts:TargetViewState](initial-workspace.ts), [initial-workspace.ts:resolveOpenTarget](initial-workspace.ts), [initial-workspace.ts:buildWorkspaceLayout](initial-workspace.ts), and [initial-workspace.ts:applyInitialWorkspace](initial-workspace.ts).
- [obsidian-cli.ts](obsidian-cli.ts): Official Obsidian CLI wrapper exporting [obsidian-cli.ts:ObsidianCliResult](obsidian-cli.ts) and [obsidian-cli.ts:runObsidianCli](obsidian-cli.ts).
- [start-virtual-display.sh](start-virtual-display.sh): Bash script configuring [start-virtual-display.sh:DISPLAY_NUM](start-virtual-display.sh), [start-virtual-display.sh:RESOLUTION](start-virtual-display.sh), [start-virtual-display.sh:VNC_PORT](start-virtual-display.sh), and [start-virtual-display.sh:NOVNC_PORT](start-virtual-display.sh) for virtual X11 display access.
- [walkthrough.ts](walkthrough.ts): CLI runner that validates `pluginDir` (`assertPluginDir`), serializes walkthrough options into environment variables, and runs the native CDP walkthrough in `e2e/walkthrough.manual.ts`.
- [walk-compare.ts](walk-compare.ts): Walkthrough comparison CLI requiring [walk-compare.ts:--before](walk-compare.ts), [walk-compare.ts:--after](walk-compare.ts), and [walk-compare.ts:--out](walk-compare.ts), with optional [walk-compare.ts:--threshold](walk-compare.ts), [walk-compare.ts:--before-label](walk-compare.ts), [walk-compare.ts:--after-label](walk-compare.ts), [walk-compare.ts:--repo](walk-compare.ts), [walk-compare.ts:--plugin-id](walk-compare.ts), [walk-compare.ts:--obsidian-version](walk-compare.ts), and [walk-compare.ts:--installer-version](walk-compare.ts); exports [walk-compare.ts:WalkCompareCliOptions](walk-compare.ts), [walk-compare.ts:WalkCompareResult](walk-compare.ts), [walk-compare.ts:parseThreshold](walk-compare.ts), [walk-compare.ts:parseWalkCompareArgs](walk-compare.ts), [walk-compare.ts:normalizeErrorMessage](walk-compare.ts), and [walk-compare.ts:runWalkCompare](walk-compare.ts).

## Invariants

- [appearance.ts:applyViewMode](appearance.ts) and [initial-workspace.ts:applyInitialWorkspace](initial-workspace.ts) must run on a copied vault before Obsidian launches so writes to `.obsidian/appearance.json` and `.obsidian/workspace.json` do not race Obsidian startup.
- [obsidian-cli.ts:runObsidianCli](obsidian-cli.ts) resolves `obsidian-cli` from `.obsidian-cache` matching `e2e/obsidian-version.json`'s `installerVersion`.
- [walkthrough.ts](walkthrough.ts) requires `main.js` and `manifest.json` in `options.pluginDir` before spawning Playwright.
- [walk-compare.ts:parseThreshold](walk-compare.ts) restricts `--threshold` to integers in `0..255`, and [walk-compare.ts:runWalkCompare](walk-compare.ts) validates both input `manifest.json` files and console JSON logs against Zod schemas.

## Side Effects

- [appearance.ts:applyViewMode](appearance.ts) and [initial-workspace.ts:applyInitialWorkspace](initial-workspace.ts) write `.obsidian/appearance.json` and `.obsidian/workspace.json` inside the target `vaultPath`.
- [obsidian-cli.ts:runObsidianCli](obsidian-cli.ts) downloads the Obsidian installer into `.obsidian-cache` if missing and spawns `obsidian-cli` against the running Obsidian instance.
- [start-virtual-display.sh](start-virtual-display.sh) starts background `Xvfb`, `fluxbox`, `x11vnc`, and `websockify` processes when not already running.
- [walkthrough.ts](walkthrough.ts) executes Playwright tests and propagates the child exit code.
- [walk-compare.ts:runWalkCompare](walk-compare.ts) copies per-case PNG, DOM, and console artifacts into `<outDir>/steps/<stepId>/<theme>-<viewport>/`, writes `manifest.json`, `report.md`, and `report.html` to `outDir`, and sets exit code 1 when `manifest.summary.errors > 0`.
