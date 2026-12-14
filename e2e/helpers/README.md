# End-to-end test helpers

Shared Playwright helpers for evaluating code in Obsidian's renderer, selecting Bases sub-views, and driving mobile emulation.

## Interface

- [evaluate.ts:evaluateObsidian](evaluate.ts) runs a serialized callback inside the Obsidian renderer, passing `window.app` and optional JSON-serializable `args`.
- [bases.ts:selectBasesSubView](bases.ts) opens the Bases toolbar views menu and selects a named sub-view.
- [mobile.ts:MOBILE_VIEWPORTS](mobile.ts), [mobile.ts:MobileDevice](mobile.ts), and [mobile.ts:EnableMobileEmulationOptions](mobile.ts) define `phone` (`390x844`) and `tablet` (`768x1024`) viewport presets.
- [mobile.ts:enableMobileEmulation](mobile.ts), [mobile.ts:setMobileViewport](mobile.ts), [mobile.ts:openMobileSettings](mobile.ts), [mobile.ts:closeMobileSettings](mobile.ts), [mobile.ts:closeMobileSidebars](mobile.ts), [mobile.ts:getMobileSettingsModal](mobile.ts), and [mobile.ts:expectInPageSettingsModal](mobile.ts) control mobile mode, viewports, sidebars, and the in-page settings modal.

## Invariants

- [evaluate.ts:evaluateObsidian](evaluate.ts) reads `window.app` rather than `activeWindow` and throws if `window.app` is undefined.
- [bases.ts:selectBasesSubView](bases.ts) polls the `.workspace-leaf-content[data-type="bases"] .bases-toolbar-views-menu .text-icon-button` menu until `.menu .bases-toolbar-menu-item-name` becomes visible (15s timeout).
- [mobile.ts:setMobileViewport](mobile.ts) waits until `document.body.classList` includes `is-${device}` (`is-phone` or `is-tablet`).
- [mobile.ts:expectInPageSettingsModal](mobile.ts) asserts that `.modal-container.mod-dim .modal.mod-settings` is visible and that the browser context still has only one page.

## Side Effects

- [mobile.ts:enableMobileEmulation](mobile.ts) writes `localStorage.EmulateMobile = '1'`, sets the viewport size, and reloads the renderer page.
- [mobile.ts:openMobileSettings](mobile.ts), [mobile.ts:closeMobileSettings](mobile.ts), and [mobile.ts:closeMobileSidebars](mobile.ts) mutate Obsidian UI state (opening/closing the settings modal or collapsing workspace splits).
