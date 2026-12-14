# Generated end-to-end vault

Deterministic Markdown note schema, frontmatter serializer, vault writer, and routine note generators used to populate the example and e2e test vaults.

## Interface

- [index.ts](index.ts) re-exports the public API from [schema.ts](schema.ts), [serializer.ts](serializer.ts), [note.ts](note.ts), [vault.ts](vault.ts), and [generator.ts](generator.ts).
- [schema.ts:NoteDefinitionSchema](schema.ts), [schema.ts:NoteDefinition](schema.ts), [schema.ts:FrontmatterValueSchema](schema.ts), [schema.ts:FrontmatterValue](schema.ts), and [schema.ts:PathSchema](schema.ts) define validated note structures supporting `string`, `number`, `boolean`, `readonly string[]`, and `Temporal` date/time values.
- [note.ts:createNote](note.ts) constructs a [schema.ts:NoteDefinition](schema.ts) from a relative path, frontmatter record, and optional body.
- [routine-note.ts:routineFileNote](routine-note.ts), [routine-note.ts:routineReadme](routine-note.ts), [routine-note.ts:indexedPath](routine-note.ts), and [routine-note.ts:slugify](routine-note.ts) build fenced-JSON routine notes (`is-routine: true`), in-vault README notes, and numbered task paths.
- [serializer.ts:serializeFrontmatter](serializer.ts) formats frontmatter records into YAML frontmatter blocks.
- [seed.ts:DEFAULT_VAULT_SEED](seed.ts) (`424_242`), [seed.ts:ANCHOR_DATE](seed.ts) (`2026-01-01`), and [seed.ts:resolveVaultSeed](seed.ts) provide deterministic seeding via `VAULT_SEED`.
- [vault.ts:VaultBuilder](vault.ts), [vault.ts:writeNoteToVault](vault.ts), [vault.ts:writeVault](vault.ts), and [vault.ts:stripGitignoredVaultState](vault.ts) accumulate notes, write Markdown files to disk, and remove `.gitignore`-listed paths from copied vaults.
- [generator.ts:generateVault](generator.ts), [generator.ts:rebuildGeneratedVault](generator.ts), and [generator.ts:GENERATED_VAULT_FOLDERS](generator.ts) aggregate and write notes from all 26 routine modules under `generators/` (such as [generators/pomodoro.ts:generatePomodoroNotes](generators/pomodoro.ts), [generators/leitner-box.ts:generateLeitnerBoxNotes](generators/leitner-box.ts), and [generators/star-jar-economy.ts:generateStarJarEconomyNotes](generators/star-jar-economy.ts)).

## Invariants

- [seed.ts:resolveVaultSeed](seed.ts) falls back to [seed.ts:DEFAULT_VAULT_SEED](seed.ts) when `VAULT_SEED` is unset and throws if `VAULT_SEED` is not a finite number.
- [seed.ts:ANCHOR_DATE](seed.ts) fixes all generated due and rest-day dates relative to `2026-01-01` so vault output does not vary with the system clock.
- [generator.ts:rebuildGeneratedVault](generator.ts) deletes every folder in [generator.ts:GENERATED_VAULT_FOLDERS](generator.ts) before calling [vault.ts:writeVault](vault.ts) so shrinking note sets leave no stale files.
- [vault.ts:writeNoteToVault](vault.ts) catches filesystem errors and returns `Error` values rather than throwing, which [vault.ts:writeVault](vault.ts) collects into `readonly Error[]`.

## Side Effects

- [vault.ts:writeNoteToVault](vault.ts) and [vault.ts:writeVault](vault.ts) create parent directories (`mkdir({ recursive: true })`) and write UTF-8 `.md` files under `baseDir`.
- [generator.ts:rebuildGeneratedVault](generator.ts) recursively removes directories listed in [generator.ts:GENERATED_VAULT_FOLDERS](generator.ts) under `baseDir` before writing regenerated notes.
- [vault.ts:stripGitignoredVaultState](vault.ts) reads `<vaultDir>/.gitignore` and recursively deletes matching paths from `vaultDir`.
