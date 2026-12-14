# Domain handlers and effects

Declarative handler definitions attached to phase lifecycle events and the effect union produced by handler execution.

## Interface

- [handler.ts:PresetHandlerNameSchema](handler.ts), [handler.ts:PresetHandlerName](handler.ts): Enum of built-in handler presets (`'markDone'`, `'queueCycle'`, `'deferDuration'`, `'setFrontmatter'`, `'notify'`, `'resetReward'`, `'deductReward'`, `'accumulateReward'`).
- [handler.ts:HandlerSchema](handler.ts), [handler.ts:Handler](handler.ts): Discriminated union of `'preset'` (`preset`, optional `params`) and `'script'` (`scriptPath`, optional `params`) handlers.
- [effect.ts:NotificationEffectSchema](effect.ts), [effect.ts:NotificationEffect](effect.ts): Notification payload (`title`, `body`, `system` defaulting to `false`).
- [effect.ts:EffectSchema](effect.ts), [effect.ts:Effect](effect.ts): Discriminated union of `'fileMutation'` (`mutations: readonly FileMutation[]`), `'notification'` (`notification`), and `'invocationFailed'` (`cause`).

## Invariants

- [handler.ts:HandlerSchema](handler.ts) enforces non-empty `scriptPath` on `'script'` handlers and restricts `'preset'` handlers to [handler.ts:PresetHandlerNameSchema](handler.ts).
- [effect.ts:EffectSchema](effect.ts) validates embedded mutations with [../mutation/file-mutation.ts:FileMutationSchema](../mutation/file-mutation.ts) and defaults `system` to `false` on [effect.ts:NotificationEffectSchema](effect.ts).

## Side Effects

- None; [handler.ts:HandlerSchema](handler.ts) and [effect.ts:EffectSchema](effect.ts) are pure Zod schemas and type definitions.
