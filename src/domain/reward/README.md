# Domain rewards

Pure helpers for deriving star-jar progress from tracker frontmatter and identifying reward phases/trackers on a phase graph.

## Interface

- [star-jar.ts:StarJarState](star-jar.ts), [star-jar.ts:deriveStarJarState](star-jar.ts): Derives `{ current, target, progressFraction, isFull }` from frontmatter (`stars`/`points`/`current`/`balance` and `target`/`threshold`/`goal`/`max`, defaulting `fallbackTarget` to `15`).
- [star-jar.ts:resolveGraphTrackerFilePath](star-jar.ts): Resolves the tracker file path from `graph.trackerFilePath` or custom transition guard `params.trackerFilePath` / `params.trackerFile`.
- [star-jar.ts:hasAssociatedTracker](star-jar.ts): Boolean check backed by [star-jar.ts:resolveGraphTrackerFilePath](star-jar.ts).
- [star-jar.ts:isRewardPhase](star-jar.ts): Detects reward/celebration phases via `'resetReward'` preset handlers or `'prize'`/`'reward'` in `id`, `label`, or `name`.

## Invariants

- [star-jar.ts:deriveStarJarState](star-jar.ts) floors `current` and clamps it to `>= 0` (defaulting non-numeric/non-finite values to `0`), requires `target > 0` (falling back to `fallbackTarget`), and clamps `progressFraction` to `[0, 1]`.
- [star-jar.ts:resolveGraphTrackerFilePath](star-jar.ts) prioritizes `graph.trackerFilePath` over transition guard parameters.

## Side Effects

- None; all functions in [star-jar.ts](star-jar.ts) are pure.
