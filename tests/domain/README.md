# Domain tests

Unit tests for pure domain schemas, routine parsing, session models, phase-graph integrity, formula predicates, star-jar state, queue badges/actions, and random task selection in `tests/domain/*.test.ts` and `queue/`.

## Interface

- Core schemas, results, and mutations:
  - `[domain.test.ts](domain.test.ts)` tests `[domain.test.ts:PositiveDurationSchema](domain.test.ts)`, `[domain.test.ts:NonNegativeDurationSchema](domain.test.ts)`, `[domain.test.ts:LogEntrySchema](domain.test.ts)`, and `[domain.test.ts:nextLogEntry](domain.test.ts)`.
  - `[domain-v2.test.ts](domain-v2.test.ts)` tests `[domain-v2.test.ts:PhaseSchema](domain-v2.test.ts)`, `[domain-v2.test.ts:LogTargetResolverNameSchema](domain-v2.test.ts)`, `[domain-v2.test.ts:PhaseGraphSchema](domain-v2.test.ts)`, `[domain-v2.test.ts:EdgeGuardSchema](domain-v2.test.ts)`, `[domain-v2.test.ts:HandlerSchema](domain-v2.test.ts)`, and `[domain-v2.test.ts:FileMutationSchema](domain-v2.test.ts)`.
  - `[result.test.ts](result.test.ts)` tests `[result.test.ts:map](result.test.ts)`, `[result.test.ts:andThen](result.test.ts)`, and `[result.test.ts:Result](result.test.ts)`.
  - `[apply-mutations.test.ts](apply-mutations.test.ts)` tests `[apply-mutations.test.ts:applyMutations](apply-mutations.test.ts)` with `[apply-mutations.test.ts:FileMutationPort](apply-mutations.test.ts)` and `[apply-mutations.test.ts:FileMutationSchema](apply-mutations.test.ts)`.
  - `[write-back-prompt.test.ts](write-back-prompt.test.ts)` tests `[write-back-prompt.test.ts:coerceWriteBackValue](write-back-prompt.test.ts)`.
- Phases, phase graphs, routines, and sessions:
  - `[phase-graph-integrity.test.ts](phase-graph-integrity.test.ts)` tests `[phase-graph-integrity.test.ts:checkPhaseGraphIntegrity](phase-graph-integrity.test.ts)`, `[phase-graph-integrity.test.ts:PhaseNodeSchema](phase-graph-integrity.test.ts)`, `[phase-graph-integrity.test.ts:resolveNextPhaseId](phase-graph-integrity.test.ts)`, `[phase-graph-integrity.test.ts:findNextPhase](phase-graph-integrity.test.ts)`, `[phase-graph-integrity.test.ts:hasQueueExhaustedTransition](phase-graph-integrity.test.ts)`, and `[phase-graph-integrity.test.ts:formatPhaseHeader](phase-graph-integrity.test.ts)`.
  - `[phase-guidance.test.ts](phase-guidance.test.ts)` tests `[phase-guidance.test.ts:PhaseNodeSchema](phase-guidance.test.ts)` and `[phase-guidance.test.ts:parseRoutineFile](phase-guidance.test.ts)`.
  - `[routine-file.test.ts](routine-file.test.ts)` tests `[routine-file.test.ts:parseRoutineFile](routine-file.test.ts)` and `[routine-file.test.ts:PhaseGraphIdSchema](routine-file.test.ts)`.
  - `[cadence-selection.test.ts](cadence-selection.test.ts)` tests `[cadence-selection.test.ts:CadenceRuleSchema](cadence-selection.test.ts)`, `[cadence-selection.test.ts:CadenceRulesetSchema](cadence-selection.test.ts)`, `[cadence-selection.test.ts:resolveCadenceRoutine](cadence-selection.test.ts)`, and `[cadence-selection.test.ts:runCadenceRoutine](cadence-selection.test.ts)`.
  - `[session.test.ts](session.test.ts)` tests `[session.test.ts:openSession](session.test.ts)`, `[session.test.ts:openPhaseInstance](session.test.ts)`, `[session.test.ts:closePhaseInstance](session.test.ts)`, and `[session.test.ts:ItemTouch](session.test.ts)`.
  - `[stage-progress.test.ts](stage-progress.test.ts)` tests `[stage-progress.test.ts:deriveStageProgress](stage-progress.test.ts)`, `[stage-progress.test.ts:EngineState](stage-progress.test.ts)`, and `[stage-progress.test.ts:PhaseGraph](stage-progress.test.ts)`.
- Predicates, rewards, and queue models:
  - `[formula-predicate.test.ts](formula-predicate.test.ts)` tests `[formula-predicate.test.ts:compileFormula](formula-predicate.test.ts)`.
  - `[star-jar.test.ts](star-jar.test.ts)` tests `[star-jar.test.ts:deriveStarJarState](star-jar.test.ts)`, `[star-jar.test.ts:resolveGraphTrackerFilePath](star-jar.test.ts)`, `[star-jar.test.ts:hasAssociatedTracker](star-jar.test.ts)`, and `[star-jar.test.ts:isRewardPhase](star-jar.test.ts)`.
  - `[queue-badge.test.ts](queue-badge.test.ts)` tests `[queue-badge.test.ts:formatBadgeValue](queue-badge.test.ts)`, `[queue-badge.test.ts:projectQueueItemBadges](queue-badge.test.ts)`, and `[queue-badge.test.ts:PhaseQueueBadgeSchema](queue-badge.test.ts)`.
  - `[queue-item-action.test.ts](queue-item-action.test.ts)` tests `[queue-item-action.test.ts:QueueItemActionSchema](queue-item-action.test.ts)` and `[queue-item-action.test.ts:deriveActionMutations](queue-item-action.test.ts)`.
  - `[queue/random-task-selector.test.ts](queue/random-task-selector.test.ts)` tests `[queue/random-task-selector.test.ts:createMulberry32](queue/random-task-selector.test.ts)`, `[queue/random-task-selector.test.ts:selectRandomQueueItem](queue/random-task-selector.test.ts)`, and `[queue/random-task-selector.test.ts:createDecelerationSchedule](queue/random-task-selector.test.ts)`.

## Invariants

- All domain tests exercise pure functions and Zod schemas without Obsidian runtime dependencies or `mock.module('obsidian', ...)`.
- `[queue/random-task-selector.test.ts:createMulberry32](queue/random-task-selector.test.ts)` and `[queue/random-task-selector.test.ts:selectRandomQueueItem](queue/random-task-selector.test.ts)` verify deterministic PRNG output and deceleration curves for seeded random selection.
- `[apply-mutations.test.ts:applyMutations](apply-mutations.test.ts)` verifies mutation ordering and error handling strictly through a mocked `[apply-mutations.test.ts:FileMutationPort](apply-mutations.test.ts)`.
- `[cadence-selection.test.ts:runCadenceRoutine](cadence-selection.test.ts)` asserts that launching a cadence routine never clobbers an already active session.

## Side Effects

- None; all tests in `tests/domain/` and `tests/domain/queue/` run purely in memory with no filesystem, network, or global module-mock side effects.
