# Views

Obsidian `BasesView`, `ItemView`, status bar item, and confirmation/selection modals. Timer-panel subcomponents live in [timer/README.md](timer/README.md).

## Interface

- **Bases timer view**: [timer-view.ts:RoutineTimerView](timer-view.ts) (`type = 'routine-timer'`, `getViewOptions`), [timer-view.ts:TimerViewLayout](timer-view.ts), [timer-view.ts:handleSelectorWinner](timer-view.ts).
- **Workspace side panel and status bar**: [side-panel-view.ts:RoutineSidePanelView](side-panel-view.ts), [side-panel-view.ts:SIDE_PANEL_VIEW_TYPE](side-panel-view.ts), [status-bar.ts:RoutineStatusBarItem](status-bar.ts).
- **Modals**:
  - [reset-confirm-modal.ts:ResetConfirmModal](reset-confirm-modal.ts), [reset-confirm-modal.ts:ResetConfirmResult](reset-confirm-modal.ts).
  - [routine-replace-modal.ts:RoutineReplaceModal](routine-replace-modal.ts), [routine-replace-modal.ts:RoutineReplaceResult](routine-replace-modal.ts).
  - [script-hook-confirm-modal.ts:ScriptHookConfirmModal](script-hook-confirm-modal.ts), [script-hook-confirm-modal.ts:ScriptHookConfirmResult](script-hook-confirm-modal.ts).
  - [write-back-modal.ts:WriteBackModal](write-back-modal.ts), [write-back-modal.ts:ObsidianWriteBackPromptPort](write-back-modal.ts).
  - [routine-picker-modal.ts:RoutinePickerModal](routine-picker-modal.ts), [routine-picker-modal.ts:RoutinePickerChoice](routine-picker-modal.ts).
  - [routine-gallery-modal.ts:RoutineGalleryModal](routine-gallery-modal.ts).

## Invariants

- **Single-resolution awaitable modals**: [reset-confirm-modal.ts:ResetConfirmModal](reset-confirm-modal.ts), [routine-replace-modal.ts:RoutineReplaceModal](routine-replace-modal.ts), [script-hook-confirm-modal.ts:ScriptHookConfirmModal](script-hook-confirm-modal.ts), and [write-back-modal.ts:WriteBackModal](write-back-modal.ts) expose `waitForResult()` returning a promise that resolves once—either on explicit confirmation/submission or as `'cancelled'`/`{ kind: 'cancelled' }` in `onClose()`.
- **Async routine load race guard**: [timer-view.ts:RoutineTimerView](timer-view.ts) increments `routineLoadGeneration` and checks both generation and `routineFilePath` before applying `loadRoutineFile` results, preventing stale async reads from overwriting newer selections.
- **Snapshot-gated DOM rebuilds**: [timer-view.ts:RoutineTimerView](timer-view.ts) and [side-panel-view.ts:RoutineSidePanelView](side-panel-view.ts) compare render snapshots (`TimerRenderSnapshot` / `SidePanelRenderSnapshot`) so per-second ticks update only the countdown text and `--routine-flow-progress` CSS property without tearing down controls or queues.
- **Bystander view isolation**: When another routine is active (`!isViewRoutineActive && state.status !== 'stopped'`), [timer-view.ts:RoutineTimerView](timer-view.ts) renders as inert and prompts via [routine-replace-modal.ts:RoutineReplaceModal](routine-replace-modal.ts) before switching the active graph.
- **Status bar visibility**: [status-bar.ts:RoutineStatusBarItem](status-bar.ts) hides itself whenever `state.status === 'stopped'` or no current phase resolves.

## Side Effects

- **Store subscriptions and dispatches**: [timer-view.ts:RoutineTimerView](timer-view.ts), [side-panel-view.ts:RoutineSidePanelView](side-panel-view.ts), and [status-bar.ts:RoutineStatusBarItem](status-bar.ts) subscribe to `plugin.store` (and `plugin.taskSourceRegistry` in `RoutineSidePanelView`), dispatch transport/queue/file actions, and mutate `plugin.settings.clockSpeedMultiplier` + call `plugin.saveSettings()` from the side panel speed selector.
- **Task source registration and fallback retention**: [timer-view.ts:RoutineTimerView](timer-view.ts) registers scoped `TaskSource` instances on `plugin.taskSourceRegistry` during `onload`/`onDataUpdated`/`handleStart`, unregisters its scope in `onunload`, and hands active snapshots to `plugin.fallbackTaskSources?.retainIfUnprovided`.
- **Vault reads, writes, and leaf navigation**: [timer-view.ts:RoutineTimerView](timer-view.ts) reads routine markdown files via `app.vault.cachedRead` and activates views via `plugin.activateView()`; [routine-gallery-modal.ts:RoutineGalleryModal](routine-gallery-modal.ts) imports templates into the vault, shows `Notice` toasts, and opens imported files in a workspace leaf.
