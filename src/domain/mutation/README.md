# Domain mutations and write-back

Vault write intent schemas, read/prompt ports, counter log-entry calculation, and deterministic sequential/batched mutation application.

## Interface

- [file-mutation.ts:FileMutationSchema](file-mutation.ts), [file-mutation.ts:FileMutation](file-mutation.ts): Discriminated union of `'frontmatter'`, `'append'`, `'queueReorder'`, and `'queueStatusChange'` intents.
- [frontmatter-reader.ts:FrontmatterReader](frontmatter-reader.ts): Read-only port exposing `readValue(filePath, property)` and `readAll(filePath)`.
- [log-entry.ts:LogEntrySchema](log-entry.ts), [log-entry.ts:LogEntry](log-entry.ts), [log-entry.ts:nextLogEntry](log-entry.ts): Write-back log entry schema and pure counter incrementer.
- [write-back-prompt.ts:WriteBackFormValues](write-back-prompt.ts), [write-back-prompt.ts:WriteBackPromptResult](write-back-prompt.ts), [write-back-prompt.ts:WriteBackPromptPort](write-back-prompt.ts), [write-back-prompt.ts:coerceWriteBackValue](write-back-prompt.ts): Interactive prompt port and numeric string coercion helper.
- [apply-mutations.ts:FrontmatterMutation](apply-mutations.ts), [apply-mutations.ts:FileMutationPort](apply-mutations.ts), [apply-mutations.ts:ApplyMutationsResult](apply-mutations.ts), [apply-mutations.ts:applyMutations](apply-mutations.ts): Port contract and ordered mutation executor.

## Invariants

- [apply-mutations.ts:applyMutations](apply-mutations.ts) dispatches mutations sequentially in array order and fails fast on the first rejected port call, returning `{ success: false, mutation, cause, appliedCount }` instead of throwing.
- When [apply-mutations.ts:FileMutationPort](apply-mutations.ts) provides `writeFrontmatterBatch`, [apply-mutations.ts:applyMutations](apply-mutations.ts) coalesces same-file [apply-mutations.ts:FrontmatterMutation](apply-mutations.ts) writes within each non-`'append'` segment into a single batch call while preserving `'append'` ordering boundaries.
- [log-entry.ts:nextLogEntry](log-entry.ts) increments finite numeric values by `1` and starts at `1` for missing, non-numeric, `NaN`, or `Infinity` values.
- [write-back-prompt.ts:coerceWriteBackValue](write-back-prompt.ts) converts trimmed non-empty strings that parse as finite numbers to `number`, returning the original string otherwise.

## Side Effects

- [apply-mutations.ts:applyMutations](apply-mutations.ts) invokes [apply-mutations.ts:FileMutationPort](apply-mutations.ts) methods (`writeFrontmatter`, `appendText`, `reorderQueueItem`, `changeQueueItemStatus`, `writeFrontmatterBatch`) which perform external vault writes in adapter implementations.
- [write-back-prompt.ts:WriteBackPromptPort](write-back-prompt.ts) `prompt()` delegates UI confirmation/editing to an adapter.
