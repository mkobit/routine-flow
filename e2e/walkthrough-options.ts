import { Command } from 'commander'
import * as path from 'node:path'
import type { ViewMode } from '../scripts/appearance'
import { MOBILE_VIEWPORTS } from './helpers/mobile'

export type WalkthroughTheme = ViewMode
export type WalkthroughViewport = 'desktop' | 'mobile-phone'

export type WalkthroughStepId =
  | '01-timer-idle'
  | '02-timer-running'
  | '03-side-panel'
  | '04-status-bar'
  | '05-settings-tab'
  | '06-write-back-modal'
  | '07-routine-replace-modal'
  | '08-timer-input'

const pointerActions = [
  'hover',
  'click',
  'right-click',
  'middle-click',
  'mod-hover',
  'mod-click',
  'mod-right-click',
  'mod-middle-click',
] as const

export type WalkthroughPointerAction = typeof pointerActions[number]

export const WALKTHROUGH_POINTER_STEP: WalkthroughStepDef = {
  id: '08-timer-input',
  title: 'Timer Start button input',
  supportedViewports: ['desktop'],
}

function parsePointerAction(value: string): WalkthroughPointerAction {
  const action = pointerActions.find(candidate => candidate === value)
  if (action === undefined) {
    throw new Error(`Invalid action "${value}". Expected one of: ${pointerActions.join(', ')}`)
  }
  return action
}

export type WalkthroughStepDef = {
  readonly id: WalkthroughStepId
  readonly title: string
  readonly supportedViewports: readonly WalkthroughViewport[]
}

export type WalkthroughMatrixTarget = {
  readonly theme: WalkthroughTheme
  readonly viewport: WalkthroughViewport
  readonly label: string
}

export type WalkthroughCliOptions = {
  readonly pluginDir: string
  readonly outDir: string
  readonly themes?: readonly WalkthroughTheme[]
  readonly viewports?: readonly WalkthroughViewport[]
  readonly steps?: readonly WalkthroughStepId[]
  readonly action?: WalkthroughPointerAction
}

export type WalkthroughConsoleEntry = {
  readonly source: 'console' | 'pageerror'
  readonly level: string
  readonly text: string
  readonly location: string
}

export type WalkthroughOutputPaths = {
  readonly stepDir: string
  readonly pngPath: string
  readonly domPath: string
  readonly consolePath: string
  readonly relativePngPath: string
  readonly relativeDomPath: string
  readonly relativeConsolePath: string
}

export type WalkthroughCaptureRecord = {
  readonly stepId: WalkthroughStepId
  readonly title: string
  readonly theme: WalkthroughTheme
  readonly viewport: WalkthroughViewport
  readonly viewportSize: { readonly width: number, readonly height: number }
  readonly status: 'captured' | 'skipped' | 'error'
  readonly reason?: string
  readonly errorMessage?: string
  readonly paths?: {
    readonly png: string
    readonly dom: string
    readonly console: string
  }
  readonly consoleErrorCount: number
}

export type WalkthroughManifest = {
  readonly schemaVersion: '1.0.0'
  readonly snapshotFormat?: 'cdp-ax-v1'
  readonly pluginDir: string
  readonly outDir: string
  readonly seed: number
  readonly action?: WalkthroughPointerAction
  readonly targets: readonly WalkthroughMatrixTarget[]
  readonly records: readonly WalkthroughCaptureRecord[]
}

export const WALKTHROUGH_THEMES = ['dark', 'light'] as const satisfies readonly WalkthroughTheme[]
export const WALKTHROUGH_VIEWPORTS = ['desktop', 'mobile-phone'] as const satisfies readonly WalkthroughViewport[]

export const DESKTOP_VIEWPORT_SIZE = { width: 1280, height: 800 } as const
export const MOBILE_PHONE_VIEWPORT_SIZE = MOBILE_VIEWPORTS.phone

export const WALKTHROUGH_STEPS: readonly WalkthroughStepDef[] = [
  {
    id: '01-timer-idle',
    title: 'Bases timer view (idle)',
    supportedViewports: ['desktop', 'mobile-phone'],
  },
  {
    id: '02-timer-running',
    title: 'Bases timer view (running)',
    supportedViewports: ['desktop', 'mobile-phone'],
  },
  {
    id: '03-side-panel',
    title: 'Routine side panel',
    supportedViewports: ['desktop', 'mobile-phone'],
  },
  {
    id: '04-status-bar',
    title: 'Status bar item',
    supportedViewports: ['desktop'],
  },
  {
    id: '05-settings-tab',
    title: 'Plugin settings tab',
    supportedViewports: ['desktop', 'mobile-phone'],
  },
  {
    id: '06-write-back-modal',
    title: 'Write-back confirmation modal',
    supportedViewports: ['desktop', 'mobile-phone'],
  },
  {
    id: '07-routine-replace-modal',
    title: 'Routine replace confirmation modal',
    supportedViewports: ['desktop', 'mobile-phone'],
  },
] as const

export const DEFAULT_WALKTHROUGH_TARGETS: readonly WalkthroughMatrixTarget[] = [
  { theme: 'dark', viewport: 'desktop', label: 'dark-desktop' },
  { theme: 'light', viewport: 'desktop', label: 'light-desktop' },
  { theme: 'dark', viewport: 'mobile-phone', label: 'dark-mobile-phone' },
] as const

export const WALKTHROUGH_ENV_KEYS = {
  pluginDir: 'WALKTHROUGH_PLUGIN_DIR',
  outDir: 'WALKTHROUGH_OUT_DIR',
  themes: 'WALKTHROUGH_THEMES',
  viewports: 'WALKTHROUGH_VIEWPORTS',
  steps: 'WALKTHROUGH_STEPS',
  action: 'WALKTHROUGH_ACTION',
} as const

function isWalkthroughTheme(value: string): value is WalkthroughTheme {
  return value === 'dark' || value === 'light'
}

function isWalkthroughViewport(value: string): value is WalkthroughViewport {
  return value === 'desktop' || value === 'mobile-phone'
}

function findStepId(value: string): WalkthroughStepId | undefined {
  return WALKTHROUGH_STEPS.find(step => step.id === value)?.id
}

export function parseCommaSeparatedList(raw: string): readonly string[] {
  return raw
    .split(',')
    .map(item => item.trim())
    .filter(item => item.length > 0)
}

export function parseThemes(raw: string): readonly WalkthroughTheme[] {
  const items = parseCommaSeparatedList(raw)
  if (items.length === 0) {
    throw new Error('--themes must specify at least one theme (dark, light)')
  }
  return items.map((item) => {
    if (!isWalkthroughTheme(item)) {
      throw new Error(`Invalid theme "${item}". Expected one of: ${WALKTHROUGH_THEMES.join(', ')}`)
    }
    return item
  })
}

export function parseViewports(raw: string): readonly WalkthroughViewport[] {
  const items = parseCommaSeparatedList(raw)
  if (items.length === 0) {
    throw new Error('--viewports must specify at least one viewport (desktop, mobile-phone)')
  }
  return items.map((item) => {
    if (!isWalkthroughViewport(item)) {
      throw new Error(`Invalid viewport "${item}". Expected one of: ${WALKTHROUGH_VIEWPORTS.join(', ')}`)
    }
    return item
  })
}

export function parseSteps(raw: string): readonly WalkthroughStepId[] {
  const items = parseCommaSeparatedList(raw)
  if (items.length === 0) {
    throw new Error('--steps must specify at least one step id')
  }
  const validIds = WALKTHROUGH_STEPS.map(step => step.id).join(', ')
  return items.map((item) => {
    const matched = findStepId(item)
    if (!matched) {
      throw new Error(`Invalid step "${item}". Expected one of: ${validIds}`)
    }
    return matched
  })
}

export function parseWalkthroughArgs(
  argv: readonly string[],
  cwd: string = process.cwd(),
  silent: boolean = true,
): WalkthroughCliOptions {
  const program = new Command()
    .name('walkthrough')
    .exitOverride()
    .configureOutput(silent
      ? {
          writeOut: () => {},
          writeErr: () => {},
        }
      : {})
    .requiredOption('--plugin-dir <dir>', 'Path to built plugin directory (containing main.js, manifest.json, styles.css)')
    .requiredOption('--out <dir>', 'Output directory for captured walkthrough artifacts')
    .option('--themes <list>', 'Comma-separated themes (dark,light)')
    .option('--viewports <list>', 'Comma-separated viewports (desktop,mobile-phone)')
    .option('--steps <list>', 'Comma-separated step IDs')
    .option('--action <action>', `Capture a desktop timer input: ${pointerActions.join(', ')}`)

  program.parse([...argv], { from: 'user' })
  const opts = program.opts<{
    pluginDir: string
    out: string
    themes?: string
    viewports?: string
    steps?: string
    action?: string
  }>()

  return {
    pluginDir: path.resolve(cwd, opts.pluginDir),
    outDir: path.resolve(cwd, opts.out),
    themes: opts.themes !== undefined ? parseThemes(opts.themes) : undefined,
    viewports: opts.viewports !== undefined ? parseViewports(opts.viewports) : undefined,
    steps: opts.steps !== undefined ? parseSteps(opts.steps) : undefined,
    ...(opts.action === undefined ? {} : { action: parsePointerAction(opts.action) }),
  }
}

export function buildWalkthroughTargets(
  themes?: readonly WalkthroughTheme[],
  viewports?: readonly WalkthroughViewport[],
): readonly WalkthroughMatrixTarget[] {
  if (themes !== undefined && viewports !== undefined) {
    const dedupedThemes = [...new Set(themes)]
    const dedupedViewports = [...new Set(viewports)]
    return dedupedThemes.flatMap(theme =>
      dedupedViewports.map(viewport => ({
        theme,
        viewport,
        label: `${theme}-${viewport}`,
      })))
  }

  return DEFAULT_WALKTHROUGH_TARGETS.filter((target) => {
    const themeOk = themes === undefined || themes.includes(target.theme)
    const viewportOk = viewports === undefined || viewports.includes(target.viewport)
    return themeOk && viewportOk
  })
}

export function filterWalkthroughSteps(
  steps?: readonly WalkthroughStepId[],
): readonly WalkthroughStepDef[] {
  if (steps === undefined) {
    return WALKTHROUGH_STEPS
  }
  const requested = new Set(steps)
  return WALKTHROUGH_STEPS.filter(step => requested.has(step.id))
}

export function isStepSupportedOnViewport(
  step: WalkthroughStepDef,
  viewport: WalkthroughViewport,
): boolean {
  return step.supportedViewports.includes(viewport)
}

export function getViewportSize(
  viewport: WalkthroughViewport,
): { readonly width: number, readonly height: number } {
  return viewport === 'desktop' ? DESKTOP_VIEWPORT_SIZE : MOBILE_PHONE_VIEWPORT_SIZE
}

export function getWalkthroughOutputPaths(
  outDir: string,
  stepId: WalkthroughStepId,
  theme: WalkthroughTheme,
  viewport: WalkthroughViewport,
): WalkthroughOutputPaths {
  const targetLabel = `${theme}-${viewport}`
  const relativeDir = path.posix.join('steps', stepId, targetLabel)
  const stepDir = path.join(outDir, 'steps', stepId, targetLabel)

  return {
    stepDir,
    pngPath: path.join(stepDir, 'capture.png'),
    domPath: path.join(stepDir, 'capture.dom.txt'),
    consolePath: path.join(stepDir, 'capture.console.json'),
    relativePngPath: path.posix.join(relativeDir, 'capture.png'),
    relativeDomPath: path.posix.join(relativeDir, 'capture.dom.txt'),
    relativeConsolePath: path.posix.join(relativeDir, 'capture.console.json'),
  }
}

export function serializeWalkthroughOptionsToEnv(
  options: WalkthroughCliOptions,
): Readonly<Record<string, string>> {
  const entries: ReadonlyArray<readonly [string, string]> = [
    [WALKTHROUGH_ENV_KEYS.pluginDir, options.pluginDir],
    [WALKTHROUGH_ENV_KEYS.outDir, options.outDir],
    ...(options.themes !== undefined
      ? [[WALKTHROUGH_ENV_KEYS.themes, options.themes.join(',')] as const]
      : []),
    ...(options.viewports !== undefined
      ? [[WALKTHROUGH_ENV_KEYS.viewports, options.viewports.join(',')] as const]
      : []),
    ...(options.steps !== undefined
      ? [[WALKTHROUGH_ENV_KEYS.steps, options.steps.join(',')] as const]
      : []),
    ...(options.action === undefined
      ? []
      : [[WALKTHROUGH_ENV_KEYS.action, options.action] as const]),
  ]

  return Object.fromEntries(entries)
}

export function readWalkthroughOptionsFromEnv(
  env: Readonly<Record<string, string | undefined>> = process.env,
  fallbackPluginDir?: string,
  fallbackOutDir?: string,
): WalkthroughCliOptions {
  const rawPluginDir = env[WALKTHROUGH_ENV_KEYS.pluginDir] ?? fallbackPluginDir
  const rawOutDir = env[WALKTHROUGH_ENV_KEYS.outDir] ?? fallbackOutDir
  if (!rawPluginDir) {
    throw new Error(`Missing ${WALKTHROUGH_ENV_KEYS.pluginDir} (pass --plugin-dir <dir>)`)
  }
  if (!rawOutDir) {
    throw new Error(`Missing ${WALKTHROUGH_ENV_KEYS.outDir} (pass --out <dir>)`)
  }

  const rawThemes = env[WALKTHROUGH_ENV_KEYS.themes]
  const rawViewports = env[WALKTHROUGH_ENV_KEYS.viewports]
  const rawSteps = env[WALKTHROUGH_ENV_KEYS.steps]
  const rawAction = env[WALKTHROUGH_ENV_KEYS.action]

  return {
    pluginDir: path.resolve(rawPluginDir),
    outDir: path.resolve(rawOutDir),
    themes: rawThemes !== undefined && rawThemes.length > 0 ? parseThemes(rawThemes) : undefined,
    viewports: rawViewports !== undefined && rawViewports.length > 0 ? parseViewports(rawViewports) : undefined,
    steps: rawSteps !== undefined && rawSteps.length > 0 ? parseSteps(rawSteps) : undefined,
    ...(rawAction === undefined ? {} : { action: parsePointerAction(rawAction) }),
  }
}
