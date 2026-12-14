# Timer view components

Modular DOM renderers, focus preservation, and Bases view-option schema used by `RoutineTimerView` and `RoutineSidePanelView`.

## Interface

- **View options schema**: [view-options.ts:getViewOptions](view-options.ts).
- **Configuration bar and panel**: [config-panel.ts:renderConfigBar](config-panel.ts), [config-panel.ts:renderConfigPanel](config-panel.ts), [config-panel.ts:ConfigBarOptions](config-panel.ts), [config-panel.ts:ConfigPanelOptions](config-panel.ts).
- **Countdown meter and reward meter**: [progress-meter.ts:renderProgressMeter](progress-meter.ts), [progress-meter.ts:ProgressMeterOptions](progress-meter.ts), [star-jar-meter.ts:renderStarJarMeter](star-jar-meter.ts), [star-jar-meter.ts:StarJarMeterOptions](star-jar-meter.ts).
- **Stage progress and guidance**: [stage-progress-panel.ts:renderStageProgress](stage-progress-panel.ts), [stage-progress-panel.ts:renderGuidanceChecklist](stage-progress-panel.ts), [stage-progress-panel.ts:GuidanceChecklistOptions](stage-progress-panel.ts).
- **Queue panel and ordered entry properties**: [queue-panel.ts:renderQueuePanel](queue-panel.ts), [queue-panel.ts:QueuePanelOptions](queue-panel.ts), [queue-panel.ts:QueueActionExecutor](queue-panel.ts), [queue-entry-properties.ts:renderOrderedEntryProperties](queue-entry-properties.ts), [queue-entry-properties.ts:isEmptyBasesValue](queue-entry-properties.ts).
- **Focus and icon utilities**: [control-focus.ts:ROUTINE_CONTROL_ATTR](control-focus.ts), [control-focus.ts:RoutineControlKey](control-focus.ts), [control-focus.ts:captureFocusedControlKey](control-focus.ts), [control-focus.ts:restoreFocusedControl](control-focus.ts), [state-icon.ts:renderStateIcon](state-icon.ts).

## Invariants

- **Lucide icon version resilience**: [state-icon.ts:renderStateIcon](state-icon.ts) tries icon names in order and stops on the first name that populates `childElementCount > 0`.
- **Progress meter CSS contract**: [progress-meter.ts:renderProgressMeter](progress-meter.ts) skips rendering meter DOM when `options.isInert` is true or `duration`/`remaining` is `null`; otherwise it sets `--routine-flow-progress` on the dial element and renders all built-in meter elements so CSS class toggles select the active style.
- **Empty Bases property filtering**: [queue-entry-properties.ts:renderOrderedEntryProperties](queue-entry-properties.ts) skips `'file.name'` and values where [queue-entry-properties.ts:isEmptyBasesValue](queue-entry-properties.ts) is true (`null`, `NullValue`, or empty/all-empty `ListValue`).
- **Focus preservation across rebuilds**: [control-focus.ts:captureFocusedControlKey](control-focus.ts) and [control-focus.ts:restoreFocusedControl](control-focus.ts) match controls by [control-focus.ts:ROUTINE_CONTROL_ATTR](control-focus.ts) (`'data-routine-control'`) and restore focus with `{ preventScroll: true }`.
- **Reduced-motion selector spin**: [queue-panel.ts:renderQueuePanel](queue-panel.ts) disables the roulette spin button when fewer than 2 items exist and resolves immediately without animation timers when `prefers-reduced-motion: reduce` (or `options.prefersReducedMotion`) is active.

## Side Effects

- **Bases config mutations**: [config-panel.ts:renderConfigPanel](config-panel.ts) writes `routineFile`, `focusProperty`, `focusValue`, `breakProperty`, `breakValue`, `statusProperty`, `doneStatusValue`, and `layout` via `options.config?.set(...)` and invokes caller change callbacks.
- **Queue action execution and file opening**: [queue-panel.ts:renderQueuePanel](queue-panel.ts) opens notes in a new workspace tab via `app.workspace.getLeaf('tab')` (unless `options.onOpenFile` is provided), dispatches `record-item-completion` / `set-queue-exhausted` / `advance-phase`, executes `QueueItemAction`s via `actionExecutor.executeAction`, displays `Notice` on action errors, and schedules spin steps via `window.setTimeout` (or `options.setTimeout`).
- **DOM and CSS custom property updates**: [stage-progress-panel.ts:renderStageProgress](stage-progress-panel.ts) and [star-jar-meter.ts:renderStarJarMeter](star-jar-meter.ts) set `--routine-stage-progress`, `--routine-star-jar-progress`, and `width` inline styles on rendered progress elements.
