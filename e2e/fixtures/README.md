# End-to-end test fixtures

Playwright test fixtures and subprocess lifecycle utilities for launching, connecting to, and tearing down isolated Obsidian Desktop instances over CDP.

## Interface

- [obsidian.ts:test](obsidian.ts) and [obsidian.ts:expect](obsidian.ts) extend `@playwright/test` with [obsidian.ts:ObsidianPage](obsidian.ts) (`obsidianPage` and `mobileObsidianPage` fixtures).
- [obsidian.ts:acquireObsidian](obsidian.ts), [obsidian.ts:releaseObsidian](obsidian.ts), and [obsidian.ts:findFreePort](obsidian.ts) manage manual Obsidian launch, CDP connection, and cleanup, returning [obsidian.ts:ObsidianResources](obsidian.ts).
- [obsidian.ts](obsidian.ts) re-exports mobile emulation helpers and types ([obsidian.ts:MobileDevice](obsidian.ts), [obsidian.ts:EnableMobileEmulationOptions](obsidian.ts), [obsidian.ts:MOBILE_VIEWPORTS](obsidian.ts), [obsidian.ts:enableMobileEmulation](obsidian.ts), [obsidian.ts:setMobileViewport](obsidian.ts), [obsidian.ts:openMobileSettings](obsidian.ts), [obsidian.ts:closeMobileSettings](obsidian.ts), [obsidian.ts:closeMobileSidebars](obsidian.ts), [obsidian.ts:getMobileSettingsModal](obsidian.ts), [obsidian.ts:expectInPageSettingsModal](obsidian.ts)).
- [process-lifecycle.ts:terminateProcess](process-lifecycle.ts) sends `SIGTERM` to a detached process group (`-pid`) and escalates to `SIGKILL` after `sigkillEscalationMs` (default `5000`).

## Invariants

- [obsidian.ts:acquireObsidian](obsidian.ts) requires `ROUTINE_FLOW_E2E_VAULT` to be set (by global setup) and loads the pinned Obsidian release from [../obsidian-version.json:appVersion](../obsidian-version.json) and [../obsidian-version.json:installerVersion](../obsidian-version.json).
- [obsidian.ts:acquireObsidian](obsidian.ts) waits for `window.app`, `window.app.workspace.layoutReady`, and `window.app.plugins.plugins['routine-flow']` before resolving.
- [obsidian.ts:acquireObsidian](obsidian.ts) launches Chromium with `--disable-gpu`, `--disable-gpu-compositing`, `--disable-software-rasterizer`, `--disable-gpu-sandbox`, and `spawnOptions: { detached: true }`, which [process-lifecycle.ts:terminateProcess](process-lifecycle.ts) relies on to signal the full process group.
- On any failure during [obsidian.ts:acquireObsidian](obsidian.ts), the spawned Obsidian process is stopped and its temporary directories are removed before rethrowing.

## Side Effects

- [obsidian.ts:acquireObsidian](obsidian.ts) copies the template vault into a temporary directory via `ObsidianLauncher.setupVault({ copy: true })`, optionally applies a theme via `applyViewMode`, spawns an Obsidian Electron process listening on `--remote-debugging-port`, and caches Obsidian binaries in `OBSIDIAN_CACHE_DIR` (or `.obsidian-cache`).
- [obsidian.ts:releaseObsidian](obsidian.ts) closes the CDP browser, sends `Browser.close` (falling back to [process-lifecycle.ts:terminateProcess](process-lifecycle.ts)), and deletes both `configDir` and `vaultPath` temporary directories.
- [obsidian.ts:mobileObsidianPage](obsidian.ts) sets `localStorage.EmulateMobile = '1'`, resizes the viewport, and reloads the Obsidian renderer page.
