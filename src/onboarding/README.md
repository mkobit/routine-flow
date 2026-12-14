# Onboarding

Example vault scaffolding for first-time Routine Flow setup.

## Interface

- [scaffold-example.ts:scaffoldExampleRoutine](scaffold-example.ts) — Creates the example folder and sample files in the vault.
- [scaffold-example.ts:ScaffoldVaultPort](scaffold-example.ts) — Minimal vault port (`getAbstractFileByPath`, `createFolder`, `create`).
- [scaffold-example.ts:ScaffoldResult](scaffold-example.ts) — Result containing `createdPaths` and `skippedPaths`.
- Path and content constants: [scaffold-example.ts:EXAMPLE_FOLDER_PATH](scaffold-example.ts), [scaffold-example.ts:POMODORO_ROUTINE_PATH](scaffold-example.ts), [scaffold-example.ts:EXERCISE_ROUTINE_PATH](scaffold-example.ts), [scaffold-example.ts:MORNING_ROUTINE_PATH](scaffold-example.ts), [scaffold-example.ts:SAMPLE_TASK_PATH](scaffold-example.ts), [scaffold-example.ts:SAMPLE_BASE_PATH](scaffold-example.ts), [scaffold-example.ts:POMODORO_ROUTINE_CONTENT](scaffold-example.ts), [scaffold-example.ts:EXERCISE_ROUTINE_CONTENT](scaffold-example.ts), [scaffold-example.ts:MORNING_ROUTINE_CONTENT](scaffold-example.ts), [scaffold-example.ts:SAMPLE_TASK_CONTENT](scaffold-example.ts), [scaffold-example.ts:SAMPLE_BASE_CONTENT](scaffold-example.ts).

## Invariants

- **Idempotent non-destructive writes**: [scaffold-example.ts:scaffoldExampleRoutine](scaffold-example.ts) checks `getAbstractFileByPath` before creating [scaffold-example.ts:EXAMPLE_FOLDER_PATH](scaffold-example.ts) and each file, never overwriting existing files and recording them in `skippedPaths`.

## Side Effects

- **Vault folder and file creation**: [scaffold-example.ts:scaffoldExampleRoutine](scaffold-example.ts) creates `Routine Flow Examples` via `vault.createFolder` if absent and writes up to five starter files (`Pomodoro Routine.md`, `Exercise & Stretch Routine.md`, `Morning Checklist Routine.md`, `Sample Task.md`, `Tasks.base`) via `vault.create`.
