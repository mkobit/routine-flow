# End-to-end test suite

Playwright test suite, global setup, walkthrough capture, screenshot regeneration, and end-to-end routine workflow specs running against real Obsidian Desktop instances.

## Subdirectories

- [fixtures/README.md](fixtures/README.md) — Playwright `obsidianPage` and `mobileObsidianPage` fixtures and subprocess cleanup.
- [helpers/README.md](helpers/README.md) — Renderer evaluation (`evaluateObsidian`), Bases view selection, and mobile emulation helpers.
- [openshell/README.md](openshell/README.md) — OpenShell container image, network/filesystem policy, and headless Weston runner.
- [specs/README.md](specs/README.md) — Feature and UI specs under `modals/`, `platform/`, and `views/`.
- [vault/README.md](vault/README.md) — Deterministic note schema, frontmatter serializer, vault writer, and routine note generators.

## Interface

- [../playwright.config.ts](../playwright.config.ts) runs `**/*.e2e.ts` with `workers: 1` and [global-setup.ts:globalSetup](global-setup.ts).
- [capture-screenshots.playwright.config.ts](capture-screenshots.playwright.config.ts) runs [capture-screenshots.manual.ts](capture-screenshots.manual.ts) with [global-setup.ts:globalSetup](global-setup.ts) to regenerate documentation screenshots.
- [walkthrough.playwright.config.ts](walkthrough.playwright.config.ts) runs [walkthrough.manual.ts](walkthrough.manual.ts) with [walkthrough-global-setup.ts:walkthroughGlobalSetup](walkthrough-global-setup.ts).
- [walkthrough-options.ts](walkthrough-options.ts) exposes CLI option parsing and target/step helpers ([walkthrough-options.ts:parseWalkthroughArgs](walkthrough-options.ts), [walkthrough-options.ts:WALKTHROUGH_STEPS](walkthrough-options.ts), [walkthrough-options.ts:DEFAULT_WALKTHROUGH_TARGETS](walkthrough-options.ts), [walkthrough-options.ts:WALKTHROUGH_ENV_KEYS](walkthrough-options.ts), [walkthrough-options.ts:serializeWalkthroughOptionsToEnv](walkthrough-options.ts), [walkthrough-options.ts:readWalkthroughOptionsFromEnv](walkthrough-options.ts)) with flags `--plugin-dir <dir>`, `--out <dir>`, `--themes <list>`, `--viewports <list>`, and `--steps <list>`.
- [obsidian-version.json](obsidian-version.json) pins [obsidian-version.json:appVersion](obsidian-version.json) and [obsidian-version.json:installerVersion](obsidian-version.json) (`1.15.1`).
- [obsidian-internal.d.ts](obsidian-internal.d.ts) augments `Window` (`window.app`) and `obsidian` internal interfaces (`PluginsRegistry`, `SettingManager`, `InternalPluginsRegistry`, `App.isMobile`).
- Root workflow specs verify end-to-end routine flows: [chore-blitz.e2e.ts](chore-blitz.e2e.ts), [focus-sandwich.e2e.ts](focus-sandwich.e2e.ts), [leitner-box.e2e.ts](leitner-box.e2e.ts), [random-selector.e2e.ts](random-selector.e2e.ts), [review-cadences.e2e.ts](review-cadences.e2e.ts), and [reward-economy.e2e.ts](reward-economy.e2e.ts).

## Invariants

- [../playwright.config.ts](../playwright.config.ts), [capture-screenshots.playwright.config.ts](capture-screenshots.playwright.config.ts), and [walkthrough.playwright.config.ts](walkthrough.playwright.config.ts) all set `workers: 1` and match `.e2e.ts` vs `.manual.ts` so manual capture runners never run as part of `bun run test:e2e`.
- [global-setup.ts:globalSetup](global-setup.ts) runs `bun run build` before creating the template vault; [walkthrough-global-setup.ts:walkthroughGlobalSetup](walkthrough-global-setup.ts) skips the build so walkthroughs test the explicitly provided `--plugin-dir`.
- Both [global-setup.ts:globalSetup](global-setup.ts) and [walkthrough-global-setup.ts:walkthroughGlobalSetup](walkthrough-global-setup.ts) copy `routine-flow-example-vault`, strip `.gitignore` entries, rebuild generated routine folders with `resolveVaultSeed()`, and pass the path via `process.env.ROUTINE_FLOW_E2E_VAULT`.

## Side Effects

- [global-setup.ts:globalSetup](global-setup.ts) executes `bun run build` (updating root `main.js`) and creates a temporary `routine-flow-e2e-*` vault directory cleaned up on teardown; [walkthrough-global-setup.ts:walkthroughGlobalSetup](walkthrough-global-setup.ts) creates a temporary `routine-flow-walkthrough-*` directory.
- [capture-screenshots.manual.ts](capture-screenshots.manual.ts) writes PNG screenshots to `docs/static/img/screenshots/`.
- [walkthrough.manual.ts](walkthrough.manual.ts) writes `capture.png`, `capture.dom.txt`, `capture.console.json`, and manifest files under the configured `--out` directory.
