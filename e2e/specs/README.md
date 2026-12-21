# End-to-end feature and UI specs

Playwright regression specs organized by Obsidian UI surface and platform capability under `modals/`, `platform/`, and `views/`.

## Interface

- `modals/` tests modal dialogs and hook execution:
  - [modals/routine-replace-modal.e2e.ts](modals/routine-replace-modal.e2e.ts) (`routine replace confirmation modal`)
  - [modals/script-hook.e2e.ts](modals/script-hook.e2e.ts) (`script-hook execution`)
  - [modals/write-back-modal.e2e.ts](modals/write-back-modal.e2e.ts) (`write-back confirmation modal`)
- `platform/` tests plugin lifecycle, process cleanup and theming:
  - [platform/fixture-cleanup.e2e.ts](platform/fixture-cleanup.e2e.ts) (`Obsidian subprocess cleanup`)
  - [platform/smoke.e2e.ts](platform/smoke.e2e.ts) (`plugin lifecycle`)
  - [platform/theme.e2e.ts](platform/theme.e2e.ts) (`Theme adaptability and CSS styling`)
- `views/` tests timer, side panel, and status bar:
  - [views/side-panel.e2e.ts](views/side-panel.e2e.ts) (`workspace-wide side panel view`)
  - [views/status-bar.e2e.ts](views/status-bar.e2e.ts) (`workspace-wide status bar item`)
  - [views/timer.e2e.ts](views/timer.e2e.ts) (`Routine Timer View`, `duration-less phase (finish-phase / "Done" control)`, `manualClear phase (advance-phase / "Clear" control)`, `BaseQuerySource-backed queue (base-query-task-source)`, `inline configuration controls (inline-bases-view-options)`)

The native [mobile platform](../native/mobile.test.ts), [mobile view](../native/mobile-views.test.ts), and [desktop Settings](../native/settings.test.ts) tests use Bun and direct CDP.

## Invariants

- [platform/fixture-cleanup.e2e.ts](platform/fixture-cleanup.e2e.ts) exercises [../fixtures/obsidian.ts:acquireObsidian](../fixtures/obsidian.ts) failure cleanup directly on an unreachable CDP port.
