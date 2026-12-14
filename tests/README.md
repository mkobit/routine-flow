# Tests

Bun unit and integration test suites for Routine Flow. Run all suites via `[../package.json:test](../package.json)` (`bun test ./tests`) or with LCOV coverage via `[../package.json:test:coverage](../package.json)`.

## Test suites

- [adapters/README.md](adapters/README.md) — Obsidian Bases query sources, vault/frontmatter ports, settings list adapters, onboarding/template importers, and timer view components.
- [domain/README.md](domain/README.md) — Pure domain schemas, routine parsing, session/phase-graph invariants, formula predicates, star-jar state, and random task selection.
- [engine/README.md](engine/README.md) — Timer reducer, store orchestration, phase transitions, hooks, script hooks, handlers, ticker, and write-back execution.
- [tooling/README.md](tooling/README.md) — Build/release scripts, vault dev/install CLIs, walkthrough option/comparison tooling, mobile/process helpers, and CSS class scoping.
- [vault/README.md](vault/README.md) — Example vault generation, serialized note validation, review cadences integration, and 0.1.0 programming model validation.

## Interface

- Root test runner scripts `[../package.json:test](../package.json)` and `[../package.json:test:coverage](../package.json)` execute all `*.test.ts` files under `tests/` with `bun:test`.
- Domain suites verify pure schemas and functions such as `[domain/domain.test.ts:PositiveDurationSchema](domain/domain.test.ts)` and `[domain/routine-file.test.ts:parseRoutineFile](domain/routine-file.test.ts)`.
- Engine suites verify stateful orchestration through `[engine/timer.test.ts:engineReducer](engine/timer.test.ts)` and `[engine/store.test.ts:EngineStore](engine/store.test.ts)`.
- Adapter suites verify Obsidian integration seams such as `[adapters/base-query-task-source.test.ts:BaseQuerySource](adapters/base-query-task-source.test.ts)` and `[adapters/timer-view-decomposition.test.ts:RoutineTimerView](adapters/timer-view-decomposition.test.ts)`.
- Tooling and vault suites verify repository scripts and generated vault fixtures via `[tooling/css-class-scoping.test.ts:progressMeterStyleClass](tooling/css-class-scoping.test.ts)` and `[vault/example-vault-validation.test.ts:generateVault](vault/example-vault-validation.test.ts)`.

## Invariants

- All suites run under `bun:test` without requiring a live Obsidian desktop process; Obsidian runtime APIs are replaced with in-memory fakes or `mock.module('obsidian', ...)` stubs (for example `[adapters/star-jar-meter.test.ts:MockDomElement](adapters/star-jar-meter.test.ts)` and `[engine/find-next-phase.test.ts:findNextPhase](engine/find-next-phase.test.ts)`).
- Domain, engine, and adapter tests assert deterministic behavior using fixed `Temporal.Instant` timestamps and seeded PRNGs rather than wall-clock time.
- Vault validation tests validate generated and committed example vault notes against `[vault/example-vault-validation.test.ts:NoteDefinitionSchema](vault/example-vault-validation.test.ts)` and `[vault/example-vault-validation.test.ts:parseRoutineFile](vault/example-vault-validation.test.ts)`.

## Side Effects

- Most suites are purely in-memory; `mock.module('obsidian', ...)` in `[adapters/star-jar-meter.test.ts:renderStarJarMeter](adapters/star-jar-meter.test.ts)`, `[adapters/timer-view-decomposition.test.ts:RoutineTimerView](adapters/timer-view-decomposition.test.ts)`, `[engine/find-next-phase.test.ts:findNextPhase](engine/find-next-phase.test.ts)`, `[engine/timer.test.ts:engineReducer](engine/timer.test.ts)`, and `[tooling/css-class-scoping.test.ts:progressMeterStyleClass](tooling/css-class-scoping.test.ts)` registers process-local module mocks.
- Filesystem-exercising tests in `[tooling/vault-install.test.ts:installToVault](tooling/vault-install.test.ts)`, `[tooling/vault-dev.test.ts:buildCleanupWatcherScript](tooling/vault-dev.test.ts)`, `[tooling/walk-compare.test.ts:runWalkCompare](tooling/walk-compare.test.ts)`, and `[vault/example-vault-validation.test.ts:rebuildGeneratedVault](vault/example-vault-validation.test.ts)` create and clean up isolated temporary directories under `os.tmpdir()`.
- Process-lifecycle and CLI tests in `[tooling/process-lifecycle.test.ts:terminateProcess](tooling/process-lifecycle.test.ts)` and `[tooling/walk-compare.test.ts:runWalkCompare](tooling/walk-compare.test.ts)` spawn short-lived child processes during execution.
