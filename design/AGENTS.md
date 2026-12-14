# UI design and Stitch guidelines

Use Stitch MCP for UI-facing design work: mocking a new screen or restyling an existing surface before writing any CSS. Skip it for logic, state, or non-visual changes.

## Design sources

- `design/DESIGN.md`: shared visual language using Obsidian CSS custom properties (no resolved hex/px, no raster imagery).
- `design/ui-surface-inventory/design.md` and `surface-model.md`: per-surface briefs (#1–#12). Build every Stitch prompt from the surface brief plus `DESIGN.md` vocabulary.

## Per-surface workflow

Read close reasons of precedent beads `flow-gu1.19.8`–`.13` via `bd show <id>` before starting a new surface.

1. Reuse the existing Stitch project (id `11876825961275539533`, bootstrapped in `flow-gu1.19.7`) — do not create a new one. Inspect it with `list_projects` / `list_screens` / `get_screen`.
2. Reuse the two existing design systems: `Routine Flow — Light` and `Routine Flow — Dark`.
3. Generate screens in both light and dark with `generate_screen_from_text`, pulling resolved CSS variable values from a running `vault:dev` / `vault:dev:headless` instance at generation time. Iterate with `edit_screens` / `generate_variants`; re-apply a design system with `apply_design_system`.
4. Review each mockup against real Obsidian chrome and resolved values, then get Mike's visual sign-off before implementing CSS.
5. Implement the CSS pass in a separate bead (e.g. `flow-gu1.19.18` followed `flow-gu1.19.10`).

## Known caveats

- Disregard Stitch-invented chrome not present in the single-panel model — internal tab bars (Focus/Queue/Stats/Settings), bottom transport bars, and "Add task to queue" buttons (the queue is a live Bases query in `src/adapters/obsidian/bases/query-task-source.ts`, not manually editable).
- Spell out native Obsidian button and destructive-button styling explicitly in prompts instead of referencing "Obsidian's own styling".
- Redesign any raster-style graphic Stitch invents as inline SVG or CSS during implementation.
- Design-system color/font seeds (e.g. `#7C3AED`, `INTER`) are Stitch approximations, not real Obsidian values.
- Treat an initial "incompatible auth server" error on the first Stitch call in a session as transient and retry once before escalating.
