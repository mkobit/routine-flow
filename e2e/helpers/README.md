# End-to-end test helpers

Shared Playwright helpers for evaluating code in Obsidian's renderer, selecting Bases sub-views, and driving mobile emulation.

## Interface

- [mobile.ts](mobile.ts) defines the phone and tablet sizes. [native-walkthrough.ts](native-walkthrough.ts) sets the viewport and drives Obsidian Settings over CDP.
- [evaluate.ts:evaluateObsidian](evaluate.ts) runs a serialized callback inside the Obsidian renderer, passing `window.app` and optional JSON-serializable `args`.
- [bases.ts:selectBasesSubView](bases.ts) opens the Bases toolbar views menu and selects a named sub-view.

## Invariants

- [evaluate.ts:evaluateObsidian](evaluate.ts) reads `window.app` rather than `activeWindow` and throws if `window.app` is undefined.
- [bases.ts:selectBasesSubView](bases.ts) polls the `.workspace-leaf-content[data-type="bases"] .bases-toolbar-views-menu .text-icon-button` menu until `.menu .bases-toolbar-menu-item-name` becomes visible (15s timeout).

## Side Effects
