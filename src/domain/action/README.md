# Domain actions

Schemas for interactive queue item actions and pure derivation of file mutations from an action and active item path.

## Interface

- [queue-item-action.ts:QueueItemActionStyleSchema](queue-item-action.ts), [queue-item-action.ts:QueueItemActionStyle](queue-item-action.ts): Action button style enum (`'default' | 'primary' | 'destructive'`).
- [queue-item-action.ts:QueueItemActionPayloadSchema](queue-item-action.ts), [queue-item-action.ts:QueueItemActionPayload](queue-item-action.ts): Discriminated union of `'queueCycle'`, `'markDone'`, `'deferDuration'`, and `'setFrontmatter'` payloads.
- [queue-item-action.ts:QueueItemActionSchema](queue-item-action.ts), [queue-item-action.ts:QueueItemAction](queue-item-action.ts): Action descriptor (`id`, `label`, optional `style`, `payload`).
- [derive-action-mutations.ts:deriveActionMutations](derive-action-mutations.ts): Pure function `(action, activeFilePath, now) => readonly FileMutation[]`.

## Invariants

- [derive-action-mutations.ts:deriveActionMutations](derive-action-mutations.ts) returns `[]` when `activeFilePath` is `null`.
- For `'deferDuration'`, [derive-action-mutations.ts:deriveActionMutations](derive-action-mutations.ts) emits a `'queueStatusChange'` (`status: 'deferred'`) followed by a `'frontmatter'` write defaulting to `'routine-due'` (or `payload.property`) with `now` shifted in UTC by `payload.after`, plus optional `box` (`payload.boxProperty ?? 'box'`) and `setProperties` frontmatter writes.
- [queue-item-action.ts:QueueItemActionPayloadSchema](queue-item-action.ts) requires `after` to satisfy [../duration.ts:PositiveDurationSchema](../duration.ts).

## Side Effects

- None; [derive-action-mutations.ts:deriveActionMutations](derive-action-mutations.ts) returns `FileMutation` intents without performing vault writes.
