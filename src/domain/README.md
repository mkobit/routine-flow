# Domain layer

Pure, framework-independent domain models, Zod schemas, and deterministic helpers for routines, phases, queues, sessions, actions, handlers, hooks, mutations, rewards, and log targets.

Submodules:
- [action/](action/README.md): Queue item action schemas and mutation derivation.
- [handler/](handler/README.md): Declarative preset/script handler schemas and effect union.
- [hook/](hook/README.md): Hook contracts, transition predicates, and formula compiler/evaluator.
- [log-target/](log-target/README.md): Callback log-target resolver port and registry.
- [mutation/](mutation/README.md): Vault write intents, frontmatter reader, log entries, write-back prompt port, and sequential/batched mutation applicator.
- [phase/](phase/README.md): Phase node schemas, phase graph schemas, integrity checks, and stage progress derivation.
- [queue/](queue/README.md): Task source abstraction, queue item projection, badge projection, and random/roulette selection.
- [reward/](reward/README.md): Star-jar reward state derivation and tracker resolution.
- [routine/](routine/README.md): Routine markdown file parser and cadence-based routine selection.
- [session/](session/README.md): Engine runtime state and session/phase-instance lifecycle helpers.

## Interface

- [duration.ts:PositiveDurationSchema](duration.ts): Zod schema for `Temporal.Duration` with `sign > 0`.
- [duration.ts:FixedPositiveDurationSchema](duration.ts): Zod schema refining [duration.ts:PositiveDurationSchema](duration.ts) to disallow `years`, `months`, and `weeks`.
- [duration.ts:NonNegativeDurationSchema](duration.ts): Zod schema for `Temporal.Duration` with `sign >= 0`.
- [notification-policy.ts:NotificationPolicySchema](notification-policy.ts), [notification-policy.ts:NotificationPolicy](notification-policy.ts): Readonly schema and type for per-phase `{ sound: string | null, systemNotification: boolean }`.
- [result.ts:Result](result.ts): Discriminated union `{ success: true, value: T } | { success: false, error: E }`.
- [result.ts:map](result.ts), [result.ts:andThen](result.ts): Pure combinators over [result.ts:Result](result.ts).

## Invariants

- [duration.ts:FixedPositiveDurationSchema](duration.ts) rejects calendar-dependent units (`years`, `months`, `weeks`) so phase countdowns can be totaled without a reference date.
- [result.ts:map](result.ts) and [result.ts:andThen](result.ts) pass `{ success: false, error }` through without invoking `fn`.
- Domain modules never import Obsidian APIs or perform direct vault I/O; external interactions occur behind port interfaces.

## Side Effects

- None; [duration.ts:FixedPositiveDurationSchema](duration.ts), [notification-policy.ts:NotificationPolicySchema](notification-policy.ts), and [result.ts:map](result.ts) are pure schema definitions and data transformations.
