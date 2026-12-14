# Settings

Plugin settings schema, defaults, Obsidian `PluginSettingTab`, and pure list-item mappers.

## Interface

- **Schema and defaults**: [settings-types.ts:RoutineFlowSettingsSchema](settings-types.ts), [settings-types.ts:RoutineFlowSettings](settings-types.ts), [settings-types.ts:DEFAULT_SETTINGS](settings-types.ts), [settings-types.ts:FormulaPredicateSettingSchema](settings-types.ts), [settings-types.ts:ScriptHookBindingSettingSchema](settings-types.ts).
- **Settings UI**: [settings-tab.ts:RoutineFlowSettingTab](settings-tab.ts) (`getSettingDefinitions`).
- **Pure list-item mappers**: [predicate-list.ts:formulaPredicatesToListItems](predicate-list.ts), [script-hook-list.ts:scriptHookBindingsToListItems](script-hook-list.ts).

## Invariants

- **Validated settings shape**: [settings-types.ts:RoutineFlowSettingsSchema](settings-types.ts) enforces `clockSpeedMultiplier` bounds (`1` to `60`), `progressMeterStyle` enum values, `PredicateNameSchema` on custom predicates, and `HookNameSchema` on script hook bindings, matching [settings-types.ts:DEFAULT_SETTINGS](settings-types.ts).
- **Validation before persistence**: [settings-tab.ts:RoutineFlowSettingTab](settings-tab.ts) validates predicate names via `PredicateNameSchema` and formulas via `compileFormula` before adding to `formulaPredicates`, and validates hook names via `HookNameSchema`, `.js` extension, and direct membership in `settings.scriptsFolder` before adding to `scriptHookBindings`.
- **Bind-time script confirmation**: Adding or re-confirming a script hook binding in [settings-tab.ts:RoutineFlowSettingTab](settings-tab.ts) opens `ScriptHookConfirmModal` and stores the reviewed `scriptSource` snapshot only when confirmed.
- **Test-isolated pure mappers**: [predicate-list.ts:formulaPredicatesToListItems](predicate-list.ts) and [script-hook-list.ts:scriptHookBindingsToListItems](script-hook-list.ts) use only type-only `'obsidian'` imports so they execute without the Obsidian runtime.

## Side Effects

- **Settings persistence and live registry updates**: [settings-tab.ts:RoutineFlowSettingTab](settings-tab.ts) mutates `this.plugin.settings`, calls `this.plugin.saveSettings()`, updates `this.plugin.formulaPredicateRegistry.setFormulas` or `this.plugin.scriptHookRegistry.setBindings`, and re-renders via `this.update()`.
- **Vault reads and UI notices**: [settings-tab.ts:RoutineFlowSettingTab](settings-tab.ts) reads script files with `app.vault.cachedRead` and displays an Obsidian `Notice` if a re-confirmed script file is missing from `scriptsFolder`.
