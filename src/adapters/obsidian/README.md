# Obsidian adapters

Obsidian-backed adapters for Bases task queries, vault file mutations, frontmatter reads, and notifications.

## Interface

- **Bases task sources and filtering**:
  - [bases/query-task-source.ts:createBaseQuerySource](bases/query-task-source.ts), [bases/query-task-source.ts:BaseQueryEntry](bases/query-task-source.ts), [bases/query-task-source.ts:BaseQuerySourceOptions](bases/query-task-source.ts), [bases/query-task-source.ts:ExtraPropertiesLens](bases/query-task-source.ts), [bases/query-task-source.ts:REVIEW_DATE_KEYS](bases/query-task-source.ts), [bases/query-task-source.ts:parseTemporalInstant](bases/query-task-source.ts), [bases/query-task-source.ts:readReviewDate](bases/query-task-source.ts), [bases/query-task-source.ts:resolveNow](bases/query-task-source.ts), [bases/query-task-source.ts:resolveFrontmatterKey](bases/query-task-source.ts), [bases/query-task-source.ts:isDeferredInFuture](bases/query-task-source.ts).
  - [bases/queue-filter.ts:filterQueueCandidates](bases/queue-filter.ts), [bases/queue-filter.ts:QueueFilterConfigSource](bases/queue-filter.ts), [bases/queue-filter.ts:QueueFilterCandidate](bases/queue-filter.ts), [bases/queue-filter.ts:FilterQueueCandidatesOptions](bases/queue-filter.ts).
  - [bases/fallback-task-sources.ts:FallbackTaskSourceManager](bases/fallback-task-sources.ts), [bases/fallback-task-sources.ts:FallbackTaskSourceSnapshot](bases/fallback-task-sources.ts).
- **Vault mutation and frontmatter reads**:
  - [mutation/file-mutation-port.ts:ObsidianFileMutationPort](mutation/file-mutation-port.ts), [mutation/file-mutation-port.ts:ObsidianFileMutationPortDeps](mutation/file-mutation-port.ts), [mutation/file-mutation-port.ts:VaultFile](mutation/file-mutation-port.ts), [mutation/file-mutation-port.ts:resolveFile](mutation/file-mutation-port.ts).
  - [mutation/frontmatter-reader.ts:ObsidianFrontmatterReader](mutation/frontmatter-reader.ts), [mutation/frontmatter-reader.ts:ObsidianFrontmatterReaderDeps](mutation/frontmatter-reader.ts).
- **Notifications**:
  - [notification/notification-port.ts:ObsidianNotificationPort](notification/notification-port.ts).

## Invariants

- **Minimal Obsidian surface**: [bases/query-task-source.ts:BaseQueryEntry](bases/query-task-source.ts), [bases/queue-filter.ts:QueueFilterConfigSource](bases/queue-filter.ts), [bases/queue-filter.ts:QueueFilterCandidate](bases/queue-filter.ts), [mutation/file-mutation-port.ts:VaultFile](mutation/file-mutation-port.ts), [mutation/file-mutation-port.ts:ObsidianFileMutationPortDeps](mutation/file-mutation-port.ts), and [mutation/frontmatter-reader.ts:ObsidianFrontmatterReaderDeps](mutation/frontmatter-reader.ts) declare narrow structural interfaces rather than Obsidian's full `App`, `TFile`, `BasesEntry`, or `BasesViewConfig` classes.
- **Frontmatter key normalization**: [bases/query-task-source.ts:resolveFrontmatterKey](bases/query-task-source.ts) strips at most one leading `note.` prefix and falls back to `'routine-status'` (or the caller-supplied fallback) when the input is non-string, empty, or starts with `file.` or `formula.`.
- **Deferred item visibility and sorting**: [bases/query-task-source.ts:createBaseQuerySource](bases/query-task-source.ts) excludes entries where [bases/query-task-source.ts:isDeferredInFuture](bases/query-task-source.ts) is true (checking [bases/query-task-source.ts:REVIEW_DATE_KEYS](bases/query-task-source.ts)), treats deferred items whose review date is at or before evaluation time as `'pending'`, and sorts by numeric `routine-priority` ascending (default `0`) with input order tie-breaking unless `preserveInputOrder` is true.
- **Queue filter matching**: [bases/queue-filter.ts:filterQueueCandidates](bases/queue-filter.ts) resolves `phase.queryFilter`, then `focusProperty`/`focusValue` (for `'focus'`, `'select'`, and `'review'` phases) or `breakProperty`/`breakValue`, falling back to `'note.type'` and `'work'`/`'break'`, and matches case-insensitively.
- **Fallback ownership**: [bases/fallback-task-sources.ts:FallbackTaskSourceManager.retainIfUnprovided](bases/fallback-task-sources.ts) only registers a fallback snapshot when `registry.resolve(id)` is `undefined`, preventing fallback data from overriding a mounted view's live source.
- **Missing file guard**: [mutation/file-mutation-port.ts:resolveFile](mutation/file-mutation-port.ts) throws an `Error` if `vault.getFileByPath` returns `null`, so neither [mutation/file-mutation-port.ts:ObsidianFileMutationPort](mutation/file-mutation-port.ts) nor [mutation/frontmatter-reader.ts:ObsidianFrontmatterReader](mutation/frontmatter-reader.ts) operates on unresolved paths.

## Side Effects

- **Vault file writes**: [mutation/file-mutation-port.ts:ObsidianFileMutationPort](mutation/file-mutation-port.ts) mutates YAML frontmatter via `fileManager.processFrontMatter` (including `routine-priority` as epoch milliseconds or negated epoch milliseconds for `reorderQueueItem`, and configured status properties for `changeQueueItemStatus`) and appends text via `vault.append`.
- **Registry updates**: [bases/fallback-task-sources.ts:FallbackTaskSourceManager](bases/fallback-task-sources.ts) registers and unregisters fallback `TaskSource` instances under its private `fallbackScope` symbol in `MutableTaskSourceRegistry` in response to `handleFileChanged`, `handleFileDeleted`, `handleFileRenamed`, `clearForSource`, and `clearAll`.
- **In-app and OS notifications**: [notification/notification-port.ts:ObsidianNotificationPort](notification/notification-port.ts) displays Obsidian `Notice` toasts in `notifyInApp` and creates browser `Notification` instances (requesting `Notification.permission` asynchronously when not yet `'granted'` or `'denied'`) in `notifySystem`.
