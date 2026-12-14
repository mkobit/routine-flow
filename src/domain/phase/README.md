# Domain phases and phase graphs

Schemas and types for routine phase nodes, transition edges and guards, graph referential-integrity validation, and runtime stage progress derivation.

## Interface

- [phase.ts:PhaseIdSchema](phase.ts), [phase.ts:PhaseId](phase.ts), [phase.ts:PhaseKindSchema](phase.ts), [phase.ts:PhaseKind](phase.ts): Branded phase identifiers and kinds (`FOCUS_PHASE_KIND`, `BREAK_PHASE_KIND`, `SELECTOR_PHASE_KIND`).
- [phase.ts:PhaseNodeSchema](phase.ts), [phase.ts:PhaseNode](phase.ts), [phase.ts:PhaseSchema](phase.ts), [phase.ts:Phase](phase.ts): Phase schema with preprocessing for legacy aliases (`label`, `taskSource`, `completionPolicy`, `onEnter`/`onComplete`/`onSkip`/`onExit`, `autoSpin`/`promoteToFront`, `checklist`, ISO/object `duration`).
- Supporting phase schemas in [phase.ts](phase.ts): `PhaseSelectorConfigSchema`, `LogTargetResolverNameSchema`, `PhaseLogTargetSchema`, `TimeFormatSchema`, `PropertyIdSchema` (`PropertyId`), `PhaseQueryFilterSchema`, `PhaseQueueBadgeSchema`, `PhaseNodeHandlersSchema`.
- [phase-graph.ts:PhaseGraphIdSchema](phase-graph.ts), [phase-graph.ts:PhaseGraphId](phase-graph.ts), [phase-graph.ts:EdgeGuardSchema](phase-graph.ts) (`TransitionConditionSchema`), [phase-graph.ts:TransitionEdgeSchema](phase-graph.ts) (`PhaseTransitionSchema`), [phase-graph.ts:PhaseGraphSchema](phase-graph.ts), [phase-graph.ts:PhaseGraph](phase-graph.ts): Graph and transition schemas with alias preprocessing (`n` -> `count`, `predicate` -> `predicateName`, `fromPhaseId`/`toPhaseId`/`condition`, `trackerFile` -> `trackerFilePath`).
- [phase-graph.ts:PhaseGraphIntegrityIssue](phase-graph.ts), [phase-graph.ts:checkPhaseGraphIntegrity](phase-graph.ts): Referential integrity checker.
- [stage-progress.ts:StageItem](stage-progress.ts), [stage-progress.ts:StageProgress](stage-progress.ts), [stage-progress.ts:deriveStageProgress](stage-progress.ts): Pure projection of ordered stage statuses (`'completed' | 'active' | 'upcoming'`) and `progressFraction`.

## Invariants

- [phase.ts:PhaseNodeSchema](phase.ts) requires `duration` to be `null` or satisfy [../duration.ts:FixedPositiveDurationSchema](../duration.ts), and [phase.ts:PhaseQueryFilterSchema](phase.ts) normalizes unprefixed property names to `note.<property>`.
- [phase-graph.ts:PhaseGraphSchema](phase-graph.ts) requires at least one phase in `phases`.
- [phase-graph.ts:checkPhaseGraphIntegrity](phase-graph.ts) reports duplicate `PhaseId`s and transitions referencing undeclared `from`/`to` phase IDs; terminal phases with zero outgoing edges are valid.
- [stage-progress.ts:deriveStageProgress](stage-progress.ts) marks the current phase `'active'`, previously visited non-current phases (`phaseVisitCounts[id] > 0`) `'completed'`, and unvisited phases `'upcoming'`.

## Side Effects

- None; all schemas, integrity checks, and stage progress projections are pure.
