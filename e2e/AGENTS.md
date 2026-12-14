# End-to-end testing guidelines

## Playwright interactions

- Interact with the internal Obsidian API using `evaluateObsidian` (`e2e/helpers/evaluate.ts`, types in `e2e/obsidian-internal.d.ts`); avoid scraping DOM elements unless checking raw HTML rendering.
- Pass variables explicitly via `evaluateObsidian`'s `args` parameter — callbacks are serialized with `.toString()` and re-evaluated in the renderer, so closures are not preserved.

## Known gotchas

- **Build before testing**: `playwright test` runs Obsidian against root `main.js`; run `bun run build` before any e2e run so tests do not run against a stale bundle.
- **Headless and CDP**: Run via `bun run test:e2e:headless` or `xvfb-run --auto-servernum --server-args="-screen 0 2560x1440x24" bun x playwright test <file>` so no window opens on the real desktop. Do not call `playwright-core`'s `connectOverCDP` from raw `bun -e` (hangs at the websocket handshake).
- **WSL crash-dump growth**: Running Obsidian under `xvfb-run` in WSL can FATAL its GPU process and write ~1 GB crash dumps to `/mnt/c/Users/*/AppData/Local/Temp/wsl-crashes` per occurrence. Check `du -sh /mnt/c/Users/*/AppData/Local/Temp/wsl-crashes` before and after running the full local e2e suite and stop to report if it grows by more than a crash or two.
- **Bases leaf duplication**: reuse an existing leaf instead of always opening a new tab — `app.workspace.getLeavesOfType('bases')[0] ?? app.workspace.getLeaf('tab')`. A freshly opened leaf can transiently sit alongside a pre-existing one, and both may match `.mod-active` at once, causing flaky wrong-view clicks. Scope Playwright locators to `.workspace-leaf-content[data-type="bases"]` rather than `.mod-active` wherever only one such leaf is expected.
- **`.obsidian/workspace.json` is gitignored**: explicitly open and select the target sub-view in `beforeEach` rather than assuming a persisted leaf.
- **Sub-view tab switching doesn't reset state**: switching a Bases sub-view tab does not re-trigger `EngineStore` — click Start before asserting on the newly selected tab's routine content.
- **Skipping a timed phase**: dispatch `{ type: 'advance-phase' }` via `evaluateObsidian` rather than looping ticks or `waitForTimeout`; it lands at `stopped`, so click Start again to run the new phase.
- **Dotted frontmatter keys**: a Bases property id is `<source>.<name>`. A frontmatter key that itself contains a dot (e.g. a key literally named `note.type`) needs `note.<full-key>` (i.e. `note.note.type`) to resolve — the plain form parses as source=note/name=type and silently misses.
- **Regenerating the generated vault**: always use `rebuildGeneratedVault` (`e2e/vault/generator.ts`), never `generateVault` + `writeVault` (leaves stale notes when a routine's generated note count shrinks).
- **Desktop Settings window**: on desktop, `app.setting.open()` opens a separate Electron `BrowserWindow` without `window.app`. Start `context.waitForEvent('page')` before `app.setting.open()` and drive UI locators against that page (see `e2e/specs/modals/settings-tab.e2e.ts`), while keeping `evaluateObsidian` calls on `obsidianPage.page`.
- **Mobile emulation**: use `mobileObsidianPage` or `enableMobileEmulation`, `setMobileViewport` ($\le 550$ px phone, $> 550$ px tablet), and `openMobileSettings` / `closeMobileSettings` (mobile `app.setting.open()` opens an in-page modal, not a separate window).
