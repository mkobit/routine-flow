# Styles

Modular CSS stylesheets bundled into the root `styles.css` plugin artifact.

## Interface

- [index.css](index.css): Entrypoint importing [base.css](base.css), [timer.css](timer.css), [queue.css](queue.css), [side-panel.css](side-panel.css), [modals.css](modals.css), and [settings.css](settings.css).
- [base.css](base.css): Defines plugin-scoped custom properties on `.routine-timer-view` and `.routine-side-panel` ([base.css:--routine-flow-countdown-size](base.css), [base.css:--routine-flow-accent-paused](base.css), [base.css:--routine-flow-ring-size](base.css), [base.css:--routine-flow-ring-stroke](base.css), [base.css:--routine-flow-tick-count](base.css), [base.css:--routine-flow-tick-mark-fraction](base.css)) and shared state classes ([base.css:.routine-controls](base.css), [base.css:.routine-inert](base.css), [base.css:.routine-loading](base.css), [base.css:.routine-error](base.css), [base.css:.routine-state-icon](base.css)).
- [timer.css](timer.css): Styles [timer.css:.routine-timer-panel](timer.css), inline configuration ([timer.css:.routine-config-panel](timer.css)), countdown dial and progress meters ([timer.css:.routine-countdown-dial](timer.css), [timer.css:.routine-progress-style-fill-bar](timer.css), [timer.css:.routine-progress-style-battery-drain](timer.css), [timer.css:.routine-progress-style-tick-marks](timer.css)), stage stepper and guidance ([timer.css:.routine-stage-progress](timer.css), [timer.css:.routine-guidance-checklist](timer.css)), star jar widget ([timer.css:.routine-star-jar-meter](timer.css)), status bar ([timer.css:.routine-status-bar-item](timer.css)), and compact layout ([timer.css:.routine-timer-view.is-compact](timer.css)).
- [queue.css](queue.css): Styles [queue.css:.routine-queue](queue.css), item rows and badges ([queue.css:.routine-queue-item-row](queue.css), [queue.css:.routine-queue-badge](queue.css)), active/roulette states ([queue.css:.is-active-task](queue.css), [queue.css:.is-roulette-highlight](queue.css), [queue.css:.is-roulette-winner](queue.css)), empty/exhausted states ([queue.css:.routine-queue-empty](queue.css), [queue.css:.routine-blitz-celebration](queue.css)), and screen-reader announcements ([queue.css:.routine-queue-announcer.sr-only](queue.css)).
- [side-panel.css](side-panel.css): Documents that [side-panel.css:.routine-side-panel](side-panel.css) layout and shared controls are provided by [base.css](base.css), [timer.css](timer.css), and [queue.css](queue.css).
- [modals.css](modals.css): Styles write-back inputs ([modals.css:.routine-write-back-chip](modals.css)), replace warning ([modals.css:.routine-replace-warning](modals.css)), confirm modals ([modals.css:.routine-reset-confirm-modal](modals.css), [modals.css:.routine-script-hook-confirm-modal](modals.css)), and template gallery ([modals.css:.routine-gallery-modal](modals.css)).
- [settings.css](settings.css): Styles plugin settings tab ([settings.css:.routine-setting-tab](settings.css), [settings.css:.routine-setting-add-row](settings.css)).

## Invariants

- [base.css](base.css) through [settings.css](settings.css) resolve colors, typography, radii, and spacing through Obsidian theme CSS variables or plugin-scoped custom properties so user CSS snippets can override any surface.
- [timer.css](timer.css) drives progress indicators from [timer.css:--routine-flow-progress](timer.css) (`[0, 1]`) and switches visual states via class toggles ([timer.css:.is-running](timer.css), [timer.css:.is-paused](timer.css), [timer.css:.routine-progress-style-fill-bar](timer.css), [timer.css:.routine-progress-style-battery-drain](timer.css), [timer.css:.routine-progress-style-tick-marks](timer.css), [timer.css:.is-compact](timer.css)).
- [queue.css](queue.css) disables transition and keyframe animations (`routine-flow-roulette-pulse`, `routine-flow-celebrate-pulse`) under `@media (prefers-reduced-motion: reduce)`.

## Side Effects

- [index.css](index.css) is purely declarative CSS and has no runtime filesystem or network side effects.
- [timer.css:.routine-progress-indicator](timer.css), [timer.css:.routine-progress-fill-bar-indicator](timer.css), [timer.css:.routine-progress-battery-drain-indicator](timer.css), and [timer.css:.routine-progress-tick-marks-indicator](timer.css) animate GPU-composited properties (`stroke-dashoffset`, `transform`, `clip-path`) rather than layout geometry on per-second `--routine-flow-progress` updates.
