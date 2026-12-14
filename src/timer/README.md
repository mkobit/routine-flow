# Timer engine

Pure state reducer, serialized `EngineStore`, ticker, registries, hook execution, and routine/queue helpers.

## Interface

- **State machine and store**:
  - [reducer.ts:engineReducer](reducer.ts), [reducer.ts:initialEngineState](reducer.ts), [reducer.ts:deriveHookEvents](reducer.ts), [reducer.ts:EngineAction](reducer.ts), [reducer.ts:StampedEngineAction](reducer.ts), [reducer.ts:HookEventOccurrence](reducer.ts).
  - [store.ts:EngineStore](store.ts), [store.ts:HookEventApplication](store.ts).
  - [engine-deps.ts:EngineDeps](engine-deps.ts).
- **Clock and audio/notifications**:
  - [ticker.ts:TimerTicker](ticker.ts), [ticker.ts:TickerTimers](ticker.ts), [ticker.ts:TimerTickerOptions](ticker.ts).
  - [notification-port.ts:NotificationPort](notification-port.ts).
  - [audio-cue-port.ts:AudioCuePort](audio-cue-port.ts).
  - [fanfare.ts:playFanfareChord](fanfare.ts), [fanfare.ts:FanfareOptions](fanfare.ts).
- **Phase graph and routine selection**:
  - [phase-graph-query.ts:DEFAULT_PHASE_GRAPH](phase-graph-query.ts), [phase-graph-query.ts:FOCUS_PHASE_KIND](phase-graph-query.ts), [phase-graph-query.ts:BREAK_PHASE_KIND](phase-graph-query.ts), [phase-graph-query.ts:SELECTOR_PHASE_KIND](phase-graph-query.ts), [phase-graph-query.ts:FOCUS_QUEUE_TASK_SOURCE_ID](phase-graph-query.ts), [phase-graph-query.ts:BREAK_QUEUE_TASK_SOURCE_ID](phase-graph-query.ts), [phase-graph-query.ts:findPhaseById](phase-graph-query.ts), [phase-graph-query.ts:hasQueueExhaustedTransition](phase-graph-query.ts), [phase-graph-query.ts:findNextPhase](phase-graph-query.ts), [phase-graph-query.ts:resolveNextPhaseId](phase-graph-query.ts).
  - [routine-selection.ts:RoutineResolution](routine-selection.ts), [routine-selection.ts:resolveRoutineGraph](routine-selection.ts), [routine-selection.ts:formatRoutineIssuePath](routine-selection.ts), [routine-selection.ts:formatRoutineIssue](routine-selection.ts), [routine-selection.ts:decideStartAction](routine-selection.ts), [routine-selection.ts:getPrimaryTransportLabel](routine-selection.ts), [routine-selection.ts:runCadenceRoutine](routine-selection.ts), [routine-selection.ts:CadenceLaunchResult](routine-selection.ts), [routine-selection.ts:CadenceLauncherDeps](routine-selection.ts).
  - [file-menu-action.ts:decideFileMenuAction](file-menu-action.ts), [file-menu-action.ts:focusTaskInActiveRoutine](file-menu-action.ts), [file-menu-action.ts:startRoutineForTask](file-menu-action.ts), [file-menu-action.ts:FileMenuActionKind](file-menu-action.ts), [file-menu-action.ts:FileMenuRoutineCandidate](file-menu-action.ts), [file-menu-action.ts:FileMenuExecutionDeps](file-menu-action.ts).
- **Queue and selector helpers**:
  - [queue-advance.ts:resolveActiveFilePath](queue-advance.ts).
  - [selector-winner.ts:handleSelectorWinner](selector-winner.ts).
- **Hooks, registries, and handlers**:
  - [handler-executor.ts:executeHandler](handler-executor.ts), [handler-executor.ts:executeHandlers](handler-executor.ts), [handler-executor.ts:HandlerContext](handler-executor.ts), [handler-executor.ts:HandlerDeps](handler-executor.ts).
  - [write-back.ts:WRITE_BACK_HOOK_NAME](write-back.ts), [write-back.ts:createWriteBackHook](write-back.ts), [write-back.ts:resolveTargetFilePaths](write-back.ts), [write-back.ts:resolveTargetFilePath](write-back.ts), [write-back.ts:WriteBackHookDeps](write-back.ts).
  - [accumulator.ts:ACCUMULATOR_HOOK_NAME](accumulator.ts), [accumulator.ts:createAccumulatorHook](accumulator.ts), [accumulator.ts:resolveAccumulatorTrackerFilePath](accumulator.ts), [accumulator.ts:AccumulatorHookDeps](accumulator.ts).
  - [script-hook.ts:createScriptHook](script-hook.ts), [script-hook.ts:ScriptHookContext](script-hook.ts), [script-hook.ts:ScriptHookTimers](script-hook.ts), [script-hook.ts:ScriptHookDeps](script-hook.ts).
  - [script-hook-registry.ts:createScriptHookRegistry](script-hook-registry.ts), [script-hook-registry.ts:MutableScriptHookRegistry](script-hook-registry.ts), [script-hook-registry.ts:ScriptHookBindingSetting](script-hook-registry.ts).
  - [formula-predicate-registry.ts:createFormulaPredicateRegistry](formula-predicate-registry.ts), [formula-predicate-registry.ts:MutableFormulaPredicateRegistry](formula-predicate-registry.ts), [formula-predicate-registry.ts:FormulaPredicateSetting](formula-predicate-registry.ts).
  - [task-source-registry.ts:createTaskSourceRegistry](task-source-registry.ts), [task-source-registry.ts:MutableTaskSourceRegistry](task-source-registry.ts).
- **Formatting and progress**:
  - [format.ts:formatCountdown](format.ts), [format.ts:formatPhaseHeader](format.ts).
  - [progress.ts:computeProgressFraction](progress.ts).
  - [progress-meter-style.ts:PROGRESS_METER_STYLES](progress-meter-style.ts), [progress-meter-style.ts:ProgressMeterStyleSchema](progress-meter-style.ts), [progress-meter-style.ts:ProgressMeterStyle](progress-meter-style.ts), [progress-meter-style.ts:PROGRESS_METER_STYLE_LABELS](progress-meter-style.ts), [progress-meter-style.ts:progressMeterStyleClass](progress-meter-style.ts).

## Invariants

- **Pure reducer**: [reducer.ts:engineReducer](reducer.ts) is a pure function over `EngineState`, `StampedEngineAction`, `PhaseGraph`, and `EngineDeps`; it never reads live registries, frontmatter readers, or wall-clock time directly.
- **Serialized store queue**: [store.ts:EngineStore](store.ts) serializes `dispatch`, `executeAction`, and `reorderQueueItem` through an internal promise chain (`pendingDispatch`) so async handler execution and mutation writes cannot interleave out of order.
- **Scoped task source deduplication**: [task-source-registry.ts:createTaskSourceRegistry](task-source-registry.ts) merges multiple scopes registered under the same `TaskSourceId` in registration order, deduplicating items by `item.id` so earlier scopes win.
- **Script hook timeout and validation**: [script-hook.ts:createScriptHook](script-hook.ts) races script execution against a `5000ms` default timeout (swappable via `ScriptHookDeps.timeoutMs`) and validates resolved output against `z.array(FileMutationSchema)`.
- **Clamped progress and non-negative countdowns**: [progress.ts:computeProgressFraction](progress.ts) clamps elapsed progress to `[0, 1]`, and [format.ts:formatCountdown](format.ts) clamps remaining time at `0` before formatting (`'mm:ss'`, `'hh:mm:ss'`, `'ss.s'`, or `'ms'`).
- **Session-safe routine switching**: [routine-selection.ts:decideStartAction](routine-selection.ts) requires `'confirm'` whenever an active session is not `'stopped'` or `'ended'` and the requested graph ID differs from the active graph ID.

## Side Effects

- **Mutation execution and state notifications**: [store.ts:EngineStore](store.ts) applies `FileMutation` batches through `deps.port` (`applyMutations`), notifies subscribers on state changes, and dispatches in-app/OS notifications via `deps.notificationPort`.
- **Audio synthesis**: [store.ts:EngineStore](store.ts) triggers `deps.audioCuePort.playFanfare()` or [fanfare.ts:playFanfareChord](fanfare.ts) (which allocates and auto-closes a Web Audio `AudioContext` on `window.setTimeout`) when entering a reward phase.
- **Interval timers**: [ticker.ts:TimerTicker](ticker.ts) schedules and clears `setInterval` callbacks via `window` (or injected `TickerTimers`) to dispatch `{ type: 'tick', elapsed }`.
- **Dynamic script evaluation**: [script-hook.ts:createScriptHook](script-hook.ts) compiles confirmed script source strings with `new Function` and executes them in-process when invoked by [handler-executor.ts:executeHandler](handler-executor.ts).
- **Prompted write-backs**: [write-back.ts:createWriteBackHook](write-back.ts) invokes `deps.writeBackPrompt.prompt(...)` sequentially per target file when both global and phase confirmation are enabled.
