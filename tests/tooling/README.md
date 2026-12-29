# Tooling tests

Unit and CLI tests for repository scripts, vault installation/dev helpers, walkthrough configuration and diffing, mobile emulation, process termination, and CSS class scoping.

## Interface

- Vault and workspace scripts:
  - `[vault-install.test.ts](vault-install.test.ts)` tests `[vault-install.test.ts:parseInstallOptions](vault-install.test.ts)`, `[vault-install.test.ts:getObsidianConfigPath](vault-install.test.ts)`, `[vault-install.test.ts:resolveVaultPath](vault-install.test.ts)`, `[vault-install.test.ts:enableCommunityPlugin](vault-install.test.ts)`, `[vault-install.test.ts:installToVault](vault-install.test.ts)`, `[vault-install.test.ts:PLUGIN_ARTIFACTS](vault-install.test.ts)`, and `[vault-install.test.ts:PLUGIN_ID](vault-install.test.ts)`.
  - `[vault-dev.test.ts](vault-dev.test.ts)` tests `[vault-dev.test.ts:parseDevOptions](vault-dev.test.ts)` and `[vault-dev.test.ts:buildCleanupWatcherScript](vault-dev.test.ts)`.
  - `[initial-workspace.test.ts](initial-workspace.test.ts)` tests `[initial-workspace.test.ts:resolveOpenTarget](initial-workspace.test.ts)` and `[initial-workspace.test.ts:buildWorkspaceLayout](initial-workspace.test.ts)`.
  - `[sync-versions.test.ts](sync-versions.test.ts)` tests `[sync-versions.test.ts:parseManifestSummary](sync-versions.test.ts)`, `[sync-versions.test.ts:parseVersionsMap](sync-versions.test.ts)`, `[sync-versions.test.ts:syncVersionsFiles](sync-versions.test.ts)`, and `[sync-versions.test.ts:syncVersionsMap](sync-versions.test.ts)`.
  - `[release-version.test.ts](release-version.test.ts)` tests `[release-version.test.ts:createCalverVersioningStrategy](release-version.test.ts)` and `scripts/release/validate-calver.sh`.
- Walkthrough, E2E helper, and UI scoping checks:
  - `[walkthrough-options.test.ts](walkthrough-options.test.ts)` tests `[walkthrough-options.test.ts:parseWalkthroughArgs](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:buildWalkthroughTargets](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:filterWalkthroughSteps](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:getViewportSize](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:getWalkthroughOutputPaths](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:isStepSupportedOnViewport](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:parseSteps](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:parseThemes](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:parseViewports](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:readWalkthroughOptionsFromEnv](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:serializeWalkthroughOptionsToEnv](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:WALKTHROUGH_STEPS](walkthrough-options.test.ts)`, `[walkthrough-options.test.ts:DESKTOP_VIEWPORT_SIZE](walkthrough-options.test.ts)`, and `[walkthrough-options.test.ts:MOBILE_PHONE_VIEWPORT_SIZE](walkthrough-options.test.ts)`.
  - `[walk-compare.test.ts](walk-compare.test.ts)` tests `[walk-compare.test.ts:normalizeErrorMessage](walk-compare.test.ts)`, `[walk-compare.test.ts:parseThreshold](walk-compare.test.ts)`, `[walk-compare.test.ts:parseWalkCompareArgs](walk-compare.test.ts)`, `[walk-compare.test.ts:runWalkCompare](walk-compare.test.ts)`, `[walk-compare.test.ts:WalkthroughCaptureRecord](walk-compare.test.ts)`, `[walk-compare.test.ts:WalkthroughConsoleEntry](walk-compare.test.ts)`, and `[walk-compare.test.ts:WalkthroughManifest](walk-compare.test.ts)`.
  - `[mobile-emulation.test.ts](mobile-emulation.test.ts)` tests `[mobile-emulation.test.ts:MOBILE_VIEWPORTS](mobile-emulation.test.ts)`.
  - `[process-lifecycle.test.ts](process-lifecycle.test.ts)` tests `[process-lifecycle.test.ts:terminateProcess](process-lifecycle.test.ts)`.
  - `[css-class-scoping.test.ts](css-class-scoping.test.ts)` tests `[css-class-scoping.test.ts:progressMeterStyleClass](css-class-scoping.test.ts)` and CSS scoping across `[css-class-scoping.test.ts:RoutineSidePanelView](css-class-scoping.test.ts)`, `[css-class-scoping.test.ts:RoutineStatusBarItem](css-class-scoping.test.ts)`, `[css-class-scoping.test.ts:ResetConfirmModal](css-class-scoping.test.ts)`, `[css-class-scoping.test.ts:ScriptHookConfirmModal](css-class-scoping.test.ts)`, `[css-class-scoping.test.ts:WriteBackModal](css-class-scoping.test.ts)`, `[css-class-scoping.test.ts:RoutineReplaceModal](css-class-scoping.test.ts)`, `[css-class-scoping.test.ts:RoutineGalleryModal](css-class-scoping.test.ts)`, and `[css-class-scoping.test.ts:RoutineFlowSettingTab](css-class-scoping.test.ts)`.

## Invariants

- Filesystem tests isolate all writes to temporary directories under `os.tmpdir()` and never modify repository `manifest.json`, `versions.json`, or user Obsidian vaults.
- `[walk-compare.test.ts:runWalkCompare](walk-compare.test.ts)` generates synthetic PNG buffers in memory using `zlib` and CRC32 helpers rather than committing binary fixtures.
- `[css-class-scoping.test.ts:progressMeterStyleClass](css-class-scoping.test.ts)` verifies that plugin view and modal CSS classes remain scoped to plugin prefixes.

## Side Effects

- `[vault-install.test.ts:installToVault](vault-install.test.ts)`, `[sync-versions.test.ts:syncVersionsFiles](sync-versions.test.ts)`, `[vault-dev.test.ts:buildCleanupWatcherScript](vault-dev.test.ts)`, and `[walk-compare.test.ts:runWalkCompare](walk-compare.test.ts)` create and remove temporary files/directories during test execution.
- `[process-lifecycle.test.ts:terminateProcess](process-lifecycle.test.ts)`, `[vault-dev.test.ts:buildCleanupWatcherScript](vault-dev.test.ts)`, and `[walk-compare.test.ts:runWalkCompare](walk-compare.test.ts)` spawn short-lived child processes via `node:child_process`.
- `[css-class-scoping.test.ts:RoutineSidePanelView](css-class-scoping.test.ts)` calls `mock.module('obsidian', ...)` to load UI view/modal modules.
