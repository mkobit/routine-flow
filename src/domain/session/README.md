# Domain sessions and engine state

Runtime engine state model and session/phase-instance lifecycle types and constructors.

## Interface

- [engine-state.ts:EngineStatusSchema](engine-state.ts), [engine-state.ts:EngineStatus](engine-state.ts): Status enum (`'running' | 'paused' | 'stopped' | 'completed' | 'ended'`).
- [engine-state.ts:EngineState](engine-state.ts): Readonly runtime state (`status`, `phaseGraphId`, `currentPhaseId`, `remaining`, `activeFilePath`, `phaseVisitCounts`, `queueExhausted`, optional `trackerFrontmatter`, `session`).
- [session.ts:SessionIdSchema](session.ts), [session.ts:SessionId](session.ts), [session.ts:PhaseInstanceIdSchema](session.ts), [session.ts:PhaseInstanceId](session.ts), [session.ts:PhaseInstanceEndReason](session.ts): Branded IDs and end reason union (`'completed' | 'skipped' | 'abandoned'`).
- [session.ts:ItemTouchStatus](session.ts), [session.ts:ItemTouch](session.ts), [session.ts:PhaseInstanceHookFailure](session.ts), [session.ts:PhaseInstance](session.ts), [session.ts:Session](session.ts): Session history, touched item snapshots, and hook failure records.
- [session.ts:openPhaseInstance](session.ts), [session.ts:closePhaseInstance](session.ts), [session.ts:openSession](session.ts): Lifecycle factories for `PhaseInstance` and `Session`.

## Invariants

- [session.ts:Session](session.ts) keeps the in-progress [session.ts:PhaseInstance](session.ts) (`endedAt: null`) in `currentInstance` and only closed instances (`endedAt !== null`) in `history`.
- [session.ts:closePhaseInstance](session.ts) sets `actualDuration` to wall-clock elapsed time `now.since(instance.startedAt)` (including pauses).
- [session.ts:ItemTouch](session.ts) snapshots immutable item identity/display fields (`id`, `sourcePath`, `displayName`, `status`, `completedAt`) without mutable queue properties.

## Side Effects

- [session.ts:openPhaseInstance](session.ts) and [session.ts:openSession](session.ts) call `crypto.randomUUID()` to mint `PhaseInstanceId` and `SessionId`.
