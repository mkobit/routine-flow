# Domain task queues

Task source abstractions, queue item schemas, queue badge projection, and random/roulette task selection.

## Interface

- [task-source.ts:TaskSourceIdSchema](task-source.ts), [task-source.ts:TaskSourceId](task-source.ts), [task-source.ts:TaskQueueItemIdSchema](task-source.ts), [task-source.ts:TaskQueueItemId](task-source.ts), [task-source.ts:TaskQueueItemCycleStatusSchema](task-source.ts), [task-source.ts:TaskQueueItemCycleStatus](task-source.ts): Branded IDs and cycle status enum (`'pending' | 'active' | 'done' | 'skipped' | 'deferred'`).
- [task-source.ts:TaskQueueItem](task-source.ts), [task-source.ts:TaskQueueItemExtraProperties](task-source.ts), [task-source.ts:TaskSource](task-source.ts), [task-source.ts:TaskSourceRegistry](task-source.ts): Queue item shape and resolve-only source registry interface.
- [queue-badge.ts:RenderedQueueBadge](queue-badge.ts), [queue-badge.ts:formatBadgeValue](queue-badge.ts), [queue-badge.ts:projectQueueItemBadges](queue-badge.ts): Pure badge formatter and projector over `item.extraProperties` and `PhaseQueueBadge[]`.
- [random-task-selector.ts:RandomGenerator](random-task-selector.ts), [random-task-selector.ts:createMulberry32](random-task-selector.ts), [random-task-selector.ts:SelectRandomQueueItemOptions](random-task-selector.ts), [random-task-selector.ts:selectRandomQueueItem](random-task-selector.ts): Uniform candidate selector and deterministic Mulberry32 PRNG.
- [random-task-selector.ts:DecelerationStep](random-task-selector.ts), [random-task-selector.ts:DecelerationScheduleOptionsSchema](random-task-selector.ts), [random-task-selector.ts:DecelerationScheduleOptions](random-task-selector.ts), [random-task-selector.ts:createDecelerationSchedule](random-task-selector.ts): Easing interval generator for roulette animations.

## Invariants

- [queue-badge.ts:formatBadgeValue](queue-badge.ts) returns `null` for `null`, `undefined`, non-finite numbers, blank strings, and `false`, and `'✓'` for `true`; [queue-badge.ts:projectQueueItemBadges](queue-badge.ts) returns frozen arrays and badge objects.
- [random-task-selector.ts:selectRandomQueueItem](random-task-selector.ts) filters by `allowedStatuses` (default `['pending', 'active']`) and `excludePaths`, clamps RNG output to `[0, 1 - Number.EPSILON]`, and returns `null` when no eligible candidates remain.
- [random-task-selector.ts:createDecelerationSchedule](random-task-selector.ts) validates options with `DecelerationScheduleOptionsSchema.parse` (`minInterval <= maxInterval`, positive `exponent`), returning `[]` for `totalSteps <= 0` and `[maxInterval]` for `totalSteps === 1`.

## Side Effects

- None; [random-task-selector.ts:selectRandomQueueItem](random-task-selector.ts) uses `Math.random` only when no custom `rng` is supplied.
