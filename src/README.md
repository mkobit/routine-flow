# Plugin source architecture

Top-level source tree for the Routine Flow Obsidian plugin, organized into pure domain contracts ([domain/](domain/README.md)), timer state/execution (`timer/`), Obsidian vault/Bases adapters (`adapters/`), settings (`settings/`), templates (`templates/`), onboarding (`onboarding/`), and views (`views/`).

## Interface

- [main.ts:RoutineFlowPlugin](main.ts): Obsidian `Plugin` subclass exposing `settings`, `store` (`EngineStore`), `ticker` (`TimerTicker`), `taskSourceRegistry`, `fallbackTaskSources`, `formulaPredicateRegistry`, `scriptHookRegistry`, `hookRegistry`, and lifecycle/view helpers (`setActiveViewStatusConfig`, `getActiveViewStatusConfigOwner`, `getEffectiveStatusProperty`, `getEffectiveDoneStatusValue`, `activateView`, `loadSettings`, `saveSettings`).
- [main.ts:ActiveViewStatusConfig](main.ts): Per-view status property override (`owner`, `statusProperty`, `doneStatusValue`) supplied by an active Bases view.
- Top-level modules wired by [main.ts:RoutineFlowPlugin](main.ts): [domain/](domain/README.md) for pure schemas/types, `timer/` for engine dispatch and registries, `adapters/` for Obsidian I/O ports, `views/` for Bases view, side panel, status bar, and modals, `settings/` for persisted configuration, `onboarding/` for example routine scaffolding, and `templates/` for built-in routine templates.

## Invariants

- [main.ts:RoutineFlowPlugin](main.ts) imports `temporal-polyfill/global` at module entry so `Temporal` globals exist before any domain schema or timer code executes.
- [main.ts:RoutineFlowPlugin](main.ts) resolves effective queue status property (`getEffectiveStatusProperty`) and done value (`getEffectiveDoneStatusValue`) with precedence: active view override (`ActiveViewStatusConfig`) -> plugin settings (`RoutineFlowSettings`) -> defaults (`'routine-status'` / `'done'`).
- [main.ts:RoutineFlowPlugin](main.ts) resolves hooks through `hookRegistry` in fixed order: built-in `WRITE_BACK_HOOK_NAME` and `ACCUMULATOR_HOOK_NAME`, then user-configured `scriptHookRegistry`.

## Side Effects

- [main.ts:RoutineFlowPlugin](main.ts) `onload()` loads persisted plugin data (`loadData`), registers Bases view `'routine-timer'`, side panel view `SIDE_PANEL_VIEW_TYPE`, ribbon icon, commands (`open-routine-panel`, `open-routine-gallery`, `seed-example-routine`, `run-scheduled-cadence`), setting tab, status bar item, and vault/metadataCache/workspace event listeners (`changed`, `deleted`, `rename`, `file-menu`).
- [main.ts:RoutineFlowPlugin](main.ts) subscribes to `store` to start/stop `TimerTicker` on `'running'` vs non-running states and clears `fallbackTaskSources` and `activeViewStatusConfig` when state becomes `'stopped'`.
- [main.ts:RoutineFlowPlugin](main.ts) `onunload()` stops `TimerTicker` and unloads `RoutineStatusBarItem`.
- [main.ts:RoutineFlowPlugin](main.ts) surfaces hook invocation and write-back failures via Obsidian `Notice` (`reportFailedHookApplications`).
