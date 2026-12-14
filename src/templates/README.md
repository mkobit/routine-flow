# Templates

Built-in routine template catalog and vault importer.

## Interface

- **Template catalog**: [routine-templates.ts:RoutineTemplate](routine-templates.ts), [routine-templates.ts:ROUTINE_CATEGORIES](routine-templates.ts), [routine-templates.ts:ROUTINE_TEMPLATES](routine-templates.ts).
- **Template importer**: [template-importer.ts:importRoutineTemplate](template-importer.ts), [template-importer.ts:TemplateVaultPort](template-importer.ts), [template-importer.ts:ImportTemplateOptions](template-importer.ts), [template-importer.ts:ImportTemplateResult](template-importer.ts), [template-importer.ts:DEFAULT_ROUTINES_FOLDER](template-importer.ts).

## Invariants

- **Default destination and overwrite guard**: [template-importer.ts:importRoutineTemplate](template-importer.ts) defaults `destinationFolder` to [template-importer.ts:DEFAULT_ROUTINES_FOLDER](template-importer.ts) (`'Routines'`), normalizes leading/trailing slashes, defaults `fileName` to `template.suggestedFileName`, and refuses to overwrite an existing file (`success: false`) unless `options.overwrite` is true.
- **Error-returning contract**: [template-importer.ts:importRoutineTemplate](template-importer.ts) catches folder and file creation errors and returns `{ success: false, path, error }` instead of throwing.

## Side Effects

- **Vault folder and note creation**: [template-importer.ts:importRoutineTemplate](template-importer.ts) recursively creates missing folder segments via `vault.createFolder` and writes `template.markdownContent` via `vault.create`.
