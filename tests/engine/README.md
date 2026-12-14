# Engine tests

Unit and integration tests for the timer state reducer, `EngineStore`, phase transitions, hooks, script hooks, registries, handler execution, ticker, and write-back logic.

## Interface

- Reducer, store, and timing:
  - `[timer.test.ts](timer.test.ts)` tests `[timer.test.ts:engineReducer](timer.test.ts)`, `[timer.test.ts:initialEngineState](timer.test.ts)`, `[timer.test.ts:deriveHookEvents](timer.test.ts)`, `[timer.test.ts:StampedEngineAction](timer.test.ts)`, `[timer.test.ts:EngineStore](timer.test.ts)`, and `[timer.test.ts:TimerTicker](timer.test.ts)`.
  - `[store.test.ts](store.test.ts)` tests `[store.test.ts:EngineStore](store.test.ts)`, `[store.test.ts:DEFAULT_PHASE_GRAPH](store.test.ts)`, `[store.test.ts:handleSelectorWinner](store.test.ts)`, and `[store.test.ts:createFormulaPredicateRegistry](store.test.ts)`.
  - `[ticker.test.ts](ticker.test.ts)` tests `[ticker.test.ts:TimerTicker](ticker.test.ts)` and `[ticker.test.ts:TickerTimers](ticker.test.ts)`.
  - `[progress.test.ts](progress.test.ts)` tests `[progress.test.ts:computeProgressFraction](progress.test.ts)`.
  - `[format.test.ts](format.test.ts)` tests `[format.test.ts:formatPhaseHeader](format.test.ts)` and `[format.test.ts:formatCountdown](format.test.ts)`.
- Phase graph, selection, and queue advancement:
  - `[find-next-phase.test.ts](find-next-phase.test.ts)` tests `[find-next-phase.test.ts:findNextPhase](find-next-phase.test.ts)`, `[find-next-phase.test.ts:DEFAULT_PHASE_GRAPH](find-next-phase.test.ts)`, and `[find-next-phase.test.ts:initialEngineState](find-next-phase.test.ts)`.
  - `[routine-selection.test.ts](routine-selection.test.ts)` tests `[routine-selection.test.ts:resolveRoutineGraph](routine-selection.test.ts)`, `[routine-selection.test.ts:decideStartAction](routine-selection.test.ts)`, `[routine-selection.test.ts:getPrimaryTransportLabel](routine-selection.test.ts)`, `[routine-selection.test.ts:formatRoutineIssue](routine-selection.test.ts)`, and `[routine-selection.test.ts:formatRoutineIssuePath](routine-selection.test.ts)`.
  - `[file-menu-action.test.ts](file-menu-action.test.ts)` tests `[file-menu-action.test.ts:decideFileMenuAction](file-menu-action.test.ts)`, `[file-menu-action.test.ts:focusTaskInActiveRoutine](file-menu-action.test.ts)`, and `[file-menu-action.test.ts:startRoutineForTask](file-menu-action.test.ts)`.
  - `[queue-advance.test.ts](queue-advance.test.ts)` tests `[queue-advance.test.ts:resolveActiveFilePath](queue-advance.test.ts)`.
  - `[fallback-task-sources.test.ts](fallback-task-sources.test.ts)` tests `[fallback-task-sources.test.ts:FallbackTaskSourceManager](fallback-task-sources.test.ts)` and `[fallback-task-sources.test.ts:createTaskSourceRegistry](fallback-task-sources.test.ts)`.
- Registries, hooks, handlers, and cues:
  - `[task-source-registry.test.ts](task-source-registry.test.ts)` tests `[task-source-registry.test.ts:createTaskSourceRegistry](task-source-registry.test.ts)`.
  - `[formula-predicate-registry.test.ts](formula-predicate-registry.test.ts)` tests `[formula-predicate-registry.test.ts:createFormulaPredicateRegistry](formula-predicate-registry.test.ts)`.
  - `[script-hook-registry.test.ts](script-hook-registry.test.ts)` tests `[script-hook-registry.test.ts:createScriptHookRegistry](script-hook-registry.test.ts)`.
  - `[hook.test.ts](hook.test.ts)` tests `[hook.test.ts:ACCUMULATOR_HOOK_NAME](hook.test.ts)`, `[hook.test.ts:createAccumulatorHook](hook.test.ts)`, `[hook.test.ts:AccumulatorHookDeps](hook.test.ts)`, and `[hook.test.ts:executeHandler](hook.test.ts)`.
  - `[hook-execution.test.ts](hook-execution.test.ts)` tests `[hook-execution.test.ts:EngineStore](hook-execution.test.ts)` hook firing, `[hook-execution.test.ts:HookRegistry](hook-execution.test.ts)`, `[hook-execution.test.ts:HookContext](hook-execution.test.ts)`, and `[hook-execution.test.ts:FileMutationPort](hook-execution.test.ts)`.
  - `[script-hook.test.ts](script-hook.test.ts)` tests `[script-hook.test.ts:createScriptHook](script-hook.test.ts)`, `[script-hook.test.ts:ScriptHookDeps](script-hook.test.ts)`, and `[script-hook.test.ts:ScriptHookTimers](script-hook.test.ts)`.
  - `[handler-executor.test.ts](handler-executor.test.ts)` tests `[handler-executor.test.ts:executeHandler](handler-executor.test.ts)` and `[handler-executor.test.ts:HandlerContext](handler-executor.test.ts)`.
  - `[write-back.test.ts](write-back.test.ts)` tests `[write-back.test.ts:createWriteBackHook](write-back.test.ts)`, `[write-back.test.ts:resolveTargetFilePaths](write-back.test.ts)`, `[write-back.test.ts:WriteBackHookDeps](write-back.test.ts)`, and `[write-back.test.ts:WriteBackPromptPort](write-back.test.ts)`.
  - `[celebratory-cue-store.test.ts](celebratory-cue-store.test.ts)` tests `[celebratory-cue-store.test.ts:EngineStore](celebratory-cue-store.test.ts)` with `[celebratory-cue-store.test.ts:NotificationPort](celebratory-cue-store.test.ts)` and `[celebratory-cue-store.test.ts:AudioCuePort](celebratory-cue-store.test.ts)`.
  - `[fanfare.test.ts](fanfare.test.ts)` tests `[fanfare.test.ts:playFanfareChord](fanfare.test.ts)`.

## Invariants

- `[timer.test.ts:engineReducer](timer.test.ts)` and `[store.test.ts:EngineStore](store.test.ts)` inject deterministic `Temporal.Instant` stamps and fake timers (`[ticker.test.ts:TickerTimers](ticker.test.ts)`, `[script-hook.test.ts:ScriptHookTimers](script-hook.test.ts)`) rather than depending on wall-clock intervals.
- `[hook-execution.test.ts:EngineStore](hook-execution.test.ts)` and `[store.test.ts:EngineStore](store.test.ts)` verify hook invocation isolation, hook-outcome folding, `queueExhausted` synchronization, and `trackerFrontmatter` synchronization.
- `[celebratory-cue-store.test.ts:AudioCuePort](celebratory-cue-store.test.ts)` and `[fanfare.test.ts:playFanfareChord](fanfare.test.ts)` mock audio/WebAudio dependencies in memory.

## Side Effects

- `[find-next-phase.test.ts:findNextPhase](find-next-phase.test.ts)` and `[timer.test.ts:engineReducer](timer.test.ts)` call `mock.module('obsidian', ...)` to stub Obsidian imports pulled in by engine modules.
- No filesystem writes or real audio device outputs occur; all ports (`[write-back.test.ts:WriteBackPromptPort](write-back.test.ts)`, `[celebratory-cue-store.test.ts:NotificationPort](celebratory-cue-store.test.ts)`, `[hook-execution.test.ts:FileMutationPort](hook-execution.test.ts)`) use in-memory mocks.
