# Vault scripts

CLI utilities for launching, inspecting, reloading, and syncing the example vault and live Obsidian vaults.

## Interface

- [shared.ts](shared.ts): Shared constants and helpers exporting [shared.ts:ROOT_DIR](shared.ts), [shared.ts:VAULT_BASENAME](shared.ts), [shared.ts:VAULT_PATH](shared.ts), [shared.ts:CACHE_DIR](shared.ts), [shared.ts:PLUGIN_ID](shared.ts), [shared.ts:PLUGIN_ARTIFACTS](shared.ts), [shared.ts:assertBuiltArtifacts](shared.ts), [shared.ts:copyPluginArtifacts](shared.ts), [shared.ts:resolveRunningVaultPath](shared.ts), [shared.ts:runCli](shared.ts), and re-exporting [shared.ts:runObsidianCli](shared.ts) and [shared.ts:ObsidianCliResult](shared.ts).
- [dev.ts](dev.ts): `vault-dev` CLI supporting [dev.ts:--build](dev.ts), [dev.ts:--no-build](dev.ts), [dev.ts:--generated](dev.ts), [dev.ts:--no-generated](dev.ts), [dev.ts:--headless](dev.ts), [dev.ts:--theme](dev.ts) (`light` or `dark`), and [dev.ts:--open](dev.ts); exports [dev.ts:DevOptions](dev.ts), [dev.ts:buildCleanupWatcherScript](dev.ts), [dev.ts:createDevProgram](dev.ts), and [dev.ts:parseDevOptions](dev.ts).
- [install.ts](install.ts): `vault-install` CLI supporting [install.ts:--vault](install.ts), [install.ts:--build](install.ts), [install.ts:--no-build](install.ts), [install.ts:--enable](install.ts), and [install.ts:--reload](install.ts); exports [install.ts:InstallOptions](install.ts), [install.ts:ObsidianVaultEntry](install.ts), [install.ts:InstallDependencies](install.ts), [install.ts:InstallResult](install.ts), [install.ts:getObsidianConfigPath](install.ts), [install.ts:readObsidianVaults](install.ts), [install.ts:resolveVaultPath](install.ts), [install.ts:assertObsidianVault](install.ts), [install.ts:enableCommunityPlugin](install.ts), [install.ts:installToVault](install.ts), [install.ts:createInstallProgram](install.ts), and [install.ts:parseInstallOptions](install.ts).
- [eval.ts](eval.ts): `vault-eval` CLI taking positional `<code>` and forwarding it to `obsidian-cli eval`.
- [reload.ts](reload.ts): `vault-reload` CLI that copies built artifacts into the running `vault:dev` vault and invokes `plugin:reload`.
- [screenshot.ts](screenshot.ts): `vault-screenshot` CLI taking optional `[output-path]` (default `.test-output/vault-screenshot.png`) and invoking `dev:screenshot`.
- [sync.ts](sync.ts): `vault-sync` CLI taking optional `[destination]` to `rsync` the example vault and copy plugin artifacts.

## Invariants

- [shared.ts:assertBuiltArtifacts](shared.ts) requires `main.js`, `manifest.json`, and `styles.css` ([shared.ts:PLUGIN_ARTIFACTS](shared.ts)) to exist at [shared.ts:ROOT_DIR](shared.ts), exiting with code 1 if any are missing.
- [dev.ts:createDevProgram](dev.ts) copies [shared.ts:VAULT_PATH](shared.ts) to a temporary directory before calling `stripGitignoredVaultState`, `applyViewMode`, and `applyInitialWorkspace` so the git-tracked example vault is never modified.
- [install.ts:resolveVaultPath](install.ts) and [install.ts:assertObsidianVault](install.ts) require either an explicit `--vault` path/unique registered name or an unambiguous vault entry in `obsidian.json` containing an `.obsidian` directory.
- [reload.ts](reload.ts), [eval.ts](eval.ts), and [screenshot.ts](screenshot.ts) target the single active Obsidian instance via [shared.ts:runObsidianCli](shared.ts).

## Side Effects

- [dev.ts](dev.ts) optionally runs `bun run build`, downloads/caches Obsidian in [shared.ts:CACHE_DIR](shared.ts), launches Obsidian with CDP enabled to resize the window to `2560x1440`, and removes temporary `configDir` and copied vault directories on exit (or via a detached watcher spawned from [dev.ts:buildCleanupWatcherScript](dev.ts)).
- [install.ts:installToVault](install.ts) optionally runs `bun run build`, copies [shared.ts:PLUGIN_ARTIFACTS](shared.ts) into `<vaultPath>/.obsidian/plugins/routine-flow`, optionally appends `routine-flow` to `.obsidian/community-plugins.json` via [install.ts:enableCommunityPlugin](install.ts), and optionally reloads the plugin via `obsidian-cli`.
- [reload.ts](reload.ts) overwrites `.obsidian/plugins/routine-flow` in the running vault from [shared.ts:resolveRunningVaultPath](shared.ts) and triggers `plugin:reload`.
- [screenshot.ts](screenshot.ts) creates parent directories and writes a PNG file at `[output-path]`.
- [sync.ts](sync.ts) runs `rsync -av --delete` from [shared.ts:VAULT_PATH](shared.ts) to `[destination]` (preserving `workspace.json`, `workspace-mobile.json`, `cache`, and `plugins`) and copies [shared.ts:PLUGIN_ARTIFACTS](shared.ts) into `.obsidian/plugins/routine-flow`.
