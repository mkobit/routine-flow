# End-to-end feature and UI specs

Playwright regression specs organized by Obsidian UI surface and platform capability under `modals/`, `platform/`, and `views/`.

## Interface

- `modals/` tests modal dialogs, settings, and hook execution:
  - [modals/routine-replace-modal.e2e.ts](modals/routine-replace-modal.e2e.ts) (`routine replace confirmation modal`)
  - [modals/script-hook.e2e.ts](modals/script-hook.e2e.ts) (`script-hook execution`)
  - [modals/settings-tab.e2e.ts](modals/settings-tab.e2e.ts) (`settings tab`)
  - [modals/write-back-modal.e2e.ts](modals/write-back-modal.e2e.ts) (`write-back confirmation modal`)
- `platform/` tests plugin lifecycle, process cleanup, theming, and mobile emulation:
  - [platform/fixture-cleanup.e2e.ts](platform/fixture-cleanup.e2e.ts) (`Obsidian subprocess cleanup`)
  - [platform/mobile.e2e.ts](platform/mobile.e2e.ts) (`mobile obsidian fixture and emulation`)
  - [platform/smoke.e2e.ts](platform/smoke.e2e.ts) (`plugin lifecycle`)
  - [platform/theme.e2e.ts](platform/theme.e2e.ts) (`Theme adaptability and CSS styling`)
- `views/` tests timer, side panel, status bar, and mobile views:
  - [views/mobile-views.e2e.ts](views/mobile-views.e2e.ts) (`mobile bases timer views on phone and tablet`, `mobile phase transitions`, `mobile write-back confirmation modal`, `mobile routine replace confirmation modal`)
  - [views/side-panel.e2e.ts](views/side-panel.e2e.ts) (`workspace-wide side panel view`)
  - [views/status-bar.e2e.ts](views/status-bar.e2e.ts) (`workspace-wide status bar item`)
  - [views/timer.e2e.ts](views/timer.e2e.ts) (`Routine Timer View`, `duration-less phase (finish-phase / "Done" control)`, `manualClear phase (advance-phase / "Clear" control)`, `BaseQuerySource-backed queue (base-query-task-source)`, `inline configuration controls (inline-bases-view-options)`)

## Invariants

- Desktop specs import [../fixtures/obsidian.ts:test](../fixtures/obsidian.ts) (`obsidianPage`) and [../helpers/evaluate.ts:evaluateObsidian](../helpers/evaluate.ts); mobile specs import [../fixtures/obsidian.ts:mobileObsidianPage](../fixtures/obsidian.ts) and [../helpers/mobile.ts](../helpers/mobile.ts) helpers.
- [platform/fixture-cleanup.e2e.ts](platform/fixture-cleanup.e2e.ts) exercises [../fixtures/obsidian.ts:acquireObsidian](../fixtures/obsidian.ts) failure cleanup directly on an unreachable CDP port.
- [modals/settings-tab.e2e.ts](modals/settings-tab.e2e.ts) captures the desktop Settings `BrowserWindow` via `context.waitForEvent('page')` while keeping `evaluateObsidian` bound to `obsidianPage.page`.

## Side Effects

- Tests that create or modify notes (such as [modals/write-back-modal.e2e.ts](modals/write-back-modal.e2e.ts), [modals/script-hook.e2e.ts](modals/script-hook.e2e.ts), and [views/mobile-views.e2e.ts](views/mobile-views.e2e.ts)) write to the per-test temporary `obsidianPage.vaultPath` copy via [../vault/vault.ts:writeNoteToVault](../vault/vault.ts), which [../fixtures/obsidian.ts:releaseObsidian](../fixtures/obsidian.ts) deletes after the test.
- [modals/settings-tab.e2e.ts](modals/settings-tab.e2e.ts) updates plugin settings in the per-test vault copy's plugin data directory.
