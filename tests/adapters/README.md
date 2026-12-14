# Adapter tests

Unit tests for Obsidian Bases adapters, vault/frontmatter mutation ports, settings list adapters, onboarding/template importers, and timer view decomposition.

## Interface

- Bases query and queue filtering:
  - `[base-query-task-source.test.ts](base-query-task-source.test.ts)` tests `[base-query-task-source.test.ts:createBaseQuerySource](base-query-task-source.test.ts)`, `[base-query-task-source.test.ts:resolveFrontmatterKey](base-query-task-source.test.ts)`, and `[base-query-task-source.test.ts:BaseQueryEntry](base-query-task-source.test.ts)`.
  - `[queue-filter.test.ts](queue-filter.test.ts)` tests `[queue-filter.test.ts:filterQueueCandidates](queue-filter.test.ts)`, `[queue-filter.test.ts:QueueFilterCandidate](queue-filter.test.ts)`, `[queue-filter.test.ts:QueueFilterConfigSource](queue-filter.test.ts)`, `[queue-filter.test.ts:PhaseQueryFilterSchema](queue-filter.test.ts)`, and `[queue-filter.test.ts:SELECTOR_PHASE_KIND](queue-filter.test.ts)`.
  - `[inline-bases-view-options.test.ts](inline-bases-view-options.test.ts)` tests inline Bases view option fallbacks with `[inline-bases-view-options.test.ts:filterQueueCandidates](inline-bases-view-options.test.ts)`, `[inline-bases-view-options.test.ts:FOCUS_PHASE_KIND](inline-bases-view-options.test.ts)`, and `[inline-bases-view-options.test.ts:BREAK_PHASE_KIND](inline-bases-view-options.test.ts)`.
- Vault and frontmatter ports:
  - `[obsidian-file-mutation-port.test.ts](obsidian-file-mutation-port.test.ts)` tests `[obsidian-file-mutation-port.test.ts:ObsidianFileMutationPort](obsidian-file-mutation-port.test.ts)`, `[obsidian-file-mutation-port.test.ts:ObsidianFileMutationPortDeps](obsidian-file-mutation-port.test.ts)`, and `[obsidian-file-mutation-port.test.ts:VaultFile](obsidian-file-mutation-port.test.ts)`.
  - `[obsidian-frontmatter-reader.test.ts](obsidian-frontmatter-reader.test.ts)` tests `[obsidian-frontmatter-reader.test.ts:ObsidianFrontmatterReader](obsidian-frontmatter-reader.test.ts)` and `[obsidian-frontmatter-reader.test.ts:ObsidianFrontmatterReaderDeps](obsidian-frontmatter-reader.test.ts)`.
- Settings, onboarding, and templates:
  - `[settings-predicate-list.test.ts](settings-predicate-list.test.ts)` tests `[settings-predicate-list.test.ts:formulaPredicatesToListItems](settings-predicate-list.test.ts)` and `[settings-predicate-list.test.ts:PredicateNameSchema](settings-predicate-list.test.ts)`.
  - `[settings-script-hook-list.test.ts](settings-script-hook-list.test.ts)` tests `[settings-script-hook-list.test.ts:scriptHookBindingsToListItems](settings-script-hook-list.test.ts)` and `[settings-script-hook-list.test.ts:HookNameSchema](settings-script-hook-list.test.ts)`.
  - `[scaffold-example.test.ts](scaffold-example.test.ts)` tests `[scaffold-example.test.ts:scaffoldExampleRoutine](scaffold-example.test.ts)` and `[scaffold-example.test.ts:ScaffoldVaultPort](scaffold-example.test.ts)` against `[scaffold-example.test.ts:EXAMPLE_FOLDER_PATH](scaffold-example.test.ts)`, `[scaffold-example.test.ts:POMODORO_ROUTINE_PATH](scaffold-example.test.ts)`, and `[scaffold-example.test.ts:SAMPLE_BASE_PATH](scaffold-example.test.ts)`.
  - `[routine-templates.test.ts](routine-templates.test.ts)` tests `[routine-templates.test.ts:ROUTINE_CATEGORIES](routine-templates.test.ts)`, `[routine-templates.test.ts:ROUTINE_TEMPLATES](routine-templates.test.ts)`, `[routine-templates.test.ts:importRoutineTemplate](routine-templates.test.ts)`, and `[routine-templates.test.ts:TemplateVaultPort](routine-templates.test.ts)`.
- Views and UI components:
  - `[star-jar-meter.test.ts](star-jar-meter.test.ts)` tests `[star-jar-meter.test.ts:renderStarJarMeter](star-jar-meter.test.ts)` using `[star-jar-meter.test.ts:MockDomElement](star-jar-meter.test.ts)`.
  - `[timer-view-decomposition.test.ts](timer-view-decomposition.test.ts)` tests `[timer-view-decomposition.test.ts:RoutineTimerView](timer-view-decomposition.test.ts)`, `[timer-view-decomposition.test.ts:RoutineSidePanelView](timer-view-decomposition.test.ts)`, `[timer-view-decomposition.test.ts:handleSelectorWinner](timer-view-decomposition.test.ts)`, `[timer-view-decomposition.test.ts:renderStageProgress](timer-view-decomposition.test.ts)`, `[timer-view-decomposition.test.ts:renderGuidanceChecklist](timer-view-decomposition.test.ts)`, and `[timer-view-decomposition.test.ts:QueuePanelOptions](timer-view-decomposition.test.ts)`.

## Invariants

- All adapter tests interact with Obsidian abstractions exclusively through injected port interfaces (`[obsidian-file-mutation-port.test.ts:ObsidianFileMutationPortDeps](obsidian-file-mutation-port.test.ts)`, `[obsidian-frontmatter-reader.test.ts:ObsidianFrontmatterReaderDeps](obsidian-frontmatter-reader.test.ts)`, `[scaffold-example.test.ts:ScaffoldVaultPort](scaffold-example.test.ts)`, `[routine-templates.test.ts:TemplateVaultPort](routine-templates.test.ts)`) or in-memory DOM/config stubs.
- `[routine-templates.test.ts:ROUTINE_TEMPLATES](routine-templates.test.ts)` and `[scaffold-example.test.ts:scaffoldExampleRoutine](scaffold-example.test.ts)` validate every generated routine note with `[routine-templates.test.ts:parseRoutineFile](routine-templates.test.ts)` and `[scaffold-example.test.ts:parseRoutineFile](scaffold-example.test.ts)`.
- `[queue-filter.test.ts:filterQueueCandidates](queue-filter.test.ts)` and `[inline-bases-view-options.test.ts:filterQueueCandidates](inline-bases-view-options.test.ts)` verify deterministic candidate filtering when Bases view config returns `undefined`.

## Side Effects

- `[star-jar-meter.test.ts:MockDomElement](star-jar-meter.test.ts)` and `[timer-view-decomposition.test.ts:RoutineTimerView](timer-view-decomposition.test.ts)` call `mock.module('obsidian', ...)` before importing view modules.
- All vault, frontmatter, and DOM operations in this directory run against in-memory fakes (`[scaffold-example.test.ts:FakeVault](scaffold-example.test.ts)`, `[star-jar-meter.test.ts:MockDomElement](star-jar-meter.test.ts)`, `bun:test` `mock()` stubs) with no disk or live Obsidian mutations.
