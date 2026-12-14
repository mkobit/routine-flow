# Domain routines and cadence selection

Markdown routine-file parsing into validated phase graphs and rule-based cadence selection.

## Interface

- [routine-file.ts:RoutineParseError](routine-file.ts), [routine-file.ts:RoutineParseIssue](routine-file.ts), [routine-file.ts:RoutineParseResult](routine-file.ts), [routine-file.ts:parseRoutineFile](routine-file.ts): Parses a markdown note containing a single fenced `json` code block into a `PhaseGraph` or a structured `RoutineParseError`.
- [cadence-selection.ts:DayOfWeekSchema](cadence-selection.ts), [cadence-selection.ts:CadenceRuleSchema](cadence-selection.ts), [cadence-selection.ts:CadenceRule](cadence-selection.ts), [cadence-selection.ts:CadenceRulesetSchema](cadence-selection.ts), [cadence-selection.ts:CadenceRuleset](cadence-selection.ts), [cadence-selection.ts:CadenceContext](cadence-selection.ts): Schemas and context types for scheduled routine rules (`daysOfWeek` `1..7`, `startTime`/`endTime` `HH:mm[:ss]`, `tags`).
- [cadence-selection.ts:resolveCadenceRoutine](cadence-selection.ts): Evaluates `rules` against `CadenceContext` (`now`, optional `timeZone` defaulting to `'UTC'`, optional `tags`) and returns the first matching `CadenceRule` or `null`.

## Invariants

- [routine-file.ts:parseRoutineFile](routine-file.ts) never throws; it requires exactly one ```` ```json ```` block, converts ISO 8601 duration strings via `Temporal.Duration.from` (on phase `duration`, `completionPolicy.after` when `kind === 'futureDate'`, and `deferDuration` action `after`), validates against [../phase/phase-graph.ts:PhaseGraphSchema](../phase/phase-graph.ts), and runs [../phase/phase-graph.ts:checkPhaseGraphIntegrity](../phase/phase-graph.ts).
- [cadence-selection.ts:resolveCadenceRoutine](cadence-selection.ts) evaluates rules in array order (first match wins); omitted or empty `daysOfWeek`/`tags` match any day/tag, while non-empty `tags` require at least one overlapping tag in `context.tags`.

## Side Effects

- None; [routine-file.ts:parseRoutineFile](routine-file.ts) and [cadence-selection.ts:resolveCadenceRoutine](cadence-selection.ts) are pure transformations.
