# Domain log-target resolution

Port and registry contracts for resolving a phase's `'callback'` log target into a vault file path.

## Interface

- [log-target-resolver.ts:LogTargetResolver](log-target-resolver.ts): Function type `(phase: Phase) => string | null`.
- [log-target-resolver.ts:LogTargetResolverRegistry](log-target-resolver.ts): Registry interface `{ readonly resolve: (name: LogTargetResolverName) => LogTargetResolver | undefined }`.

## Invariants

- [log-target-resolver.ts:LogTargetResolver](log-target-resolver.ts) returns `null` when no target file exists for the phase.
- [log-target-resolver.ts:LogTargetResolverRegistry](log-target-resolver.ts) looks up resolvers by branded `LogTargetResolverName` rather than evaluating strings from settings or frontmatter.

## Side Effects

- None; [log-target-resolver.ts:LogTargetResolverRegistry](log-target-resolver.ts) defines pure port types.
