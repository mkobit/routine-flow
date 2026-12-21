# End-to-end test fixtures

Playwright test fixtures and subprocess lifecycle utilities for launching, connecting to, and tearing down isolated Obsidian Desktop instances over CDP.

## Interface

- [native-test.ts](native-test.ts) runs Bun tests against an isolated Obsidian session from [native-obsidian.ts](native-obsidian.ts).
- [obsidian.ts:test](obsidian.ts) and [obsidian.ts:expect](obsidian.ts) extend `@playwright/test` with [obsidian.ts:ObsidianPage](obsidian.ts) (`obsidianPage` fixture).
- [obsidian.ts:acquireObsidian](obsidian.ts), [obsidian.ts:releaseObsidian](obsidian.ts), and [obsidian.ts:findFreePort](obsidian.ts) manage manual Obsidian launch, CDP connection, and cleanup, returning [obsidian.ts:ObsidianResources](obsidian.ts).
- [process-lifecycle.ts:terminateProcess](process-lifecycle.ts) sends `SIGTERM` to a detached process group (`-pid`) and escalates to `SIGKILL` after `sigkillEscalationMs` (default `5000`).

## Invariants

- [obsidian.ts:acquireObsidian](obsidian.ts) requires `ROUTINE_FLOW_E2E_VAULT` to be set (by global setup) and loads the pinned Obsidian release from [../obsidian-version.json:appVersion](../obsidian-version.json) and [../obsidian-version.json:installerVersion](../obsidian-version.json).
- [obsidian.ts:acquireObsidian](obsidian.ts) waits for `window.app`, `window.app.workspace.layoutReady`, and `window.app.plugins.plugins['routine-flow']` before resolving.
- [obsidian.ts:acquireObsidian](obsidian.ts) launches Chromium with `--disable-gpu`, `--disable-gpu-compositing`, `--disable-software-rasterizer`, `--disable-gpu-sandbox`, and `spawnOptions: { detached: true }`, which [process-lifecycle.ts:terminateProcess](process-lifecycle.ts) relies on to signal the full process group.
- On any failure during [obsidian.ts:acquireObsidian](obsidian.ts), the spawned Obsidian process is stopped and its temporary directories are removed before rethrowing.

## Side Effects

- [obsidian.ts:acquireObsidian](obsidian.ts) copies the template vault into a temporary directory via `ObsidianLauncher.setupVault({ copy: true })`, optionally applies a theme via `applyViewMode`, spawns an Obsidian Electron process listening on `--remote-debugging-port`, and caches Obsidian binaries in `OBSIDIAN_CACHE_DIR` (or `.obsidian-cache`).
- [obsidian.ts:releaseObsidian](obsidian.ts) closes the CDP browser, sends `Browser.close` (falling back to [process-lifecycle.ts:terminateProcess](process-lifecycle.ts)), and deletes both `configDir` and `vaultPath` temporary directories.
