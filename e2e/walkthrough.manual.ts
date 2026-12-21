import { execFile } from 'node:child_process'
import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import type { CdpClient } from './cdp/client'
import { launchNativeObsidian } from './fixtures/native-obsidian'
import { capture, click, collectConsole, closeMobileSettings, closeMobileSidebars, enableMobileEmulation, setViewport, evaluateObsidian, expectText, openSettings, visible, waitFor } from './helpers/native-walkthrough'
import { rebuildGeneratedVault, stripGitignoredVaultState } from './vault'
import { createNote, writeNoteToVault } from './vault'
import { resolveVaultSeed } from './vault/seed'
import type { EngineAction } from '../src/timer/reducer'
import {
  buildWalkthroughTargets,
  filterWalkthroughSteps,
  getViewportSize,
  getWalkthroughOutputPaths,
  isStepSupportedOnViewport,
  readWalkthroughOptionsFromEnv,
  WALKTHROUGH_POINTER_STEP,
  type WalkthroughCaptureRecord,
  type WalkthroughConsoleEntry,
  type WalkthroughManifest,
  type WalkthroughPointerAction,
  type WalkthroughStepId,
  type WalkthroughViewport,
} from './walkthrough-options'

const PLUGIN_ID = 'routine-flow'
const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const WRITE_BACK_TASK_PATH = 'walkthrough-write-back-task.md'

function dispatchAction(page: CdpClient, action: EngineAction): Promise<unknown> {
  return evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID, action: EngineAction }) =>
    app.plugins.plugins[args.pluginId]!.store.dispatch(args.action), { pluginId: PLUGIN_ID, action })
}

async function freezeTicker(page: CdpClient): Promise<void> {
  await evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID }) => {
    app.plugins.plugins[args.pluginId]!.ticker.stop()
  }, { pluginId: PLUGIN_ID })
}

async function openBasesView(page: CdpClient, viewport: WalkthroughViewport, viewName = 'Default'): Promise<void> {
  await evaluateObsidian(page, async (app, name) => {
    const file = app.vault.getFileByPath('Tasks.base')
    if (!file) {
      throw new Error('Tasks.base not found')
    }
    const leaf = app.workspace.getLeavesOfType('bases')[0] ?? app.workspace.getLeaf('tab')
    await leaf.setViewState({
      type: 'bases',
      state: { file: file.path, viewName: name },
      active: true,
    })
    await app.workspace.revealLeaf(leaf)
  }, viewName)
  if (viewport === 'mobile-phone') {
    await closeMobileSidebars(page)
  }
}

const bases = '.workspace-leaf-content[data-type="bases"]'
const timer = `${bases} .routine-timer-view`
const heading = `${bases} .routine-timer-panel h2`
const startButton = { selector: `${timer} .routine-controls button`, text: 'Start' }
const running = /^Focus \d{2}:\d{2} \(running\)$/

async function expectGraph(page: CdpClient, graph: string): Promise<void> {
  await waitFor(() => visible(page, { selector: `${timer}[data-view-graph-id="${graph}"]` }))
}

async function recordTimerInteraction(page: CdpClient, gifPath: string, interact: () => Promise<void>): Promise<void> {
  const framesDir = await fs.mkdtemp(path.join(tmpdir(), 'routine-flow-gif-'))
  const framesPerSecond = 4
  const frameIntervalMs = 1000 / framesPerSecond
  const frameCount = 16

  try {
    const [recording, interaction] = await Promise.allSettled([
      (async () => {
        const start = performance.now()
        for (const index of Array.from({ length: frameCount }).keys()) {
          await delay(Math.max(0, start + index * frameIntervalMs - performance.now()))
          await Bun.write(path.join(framesDir, `frame-${index}.png`), await page.captureScreenshot())
        }
      })(),
      (async () => {
        await delay(500)
        await interact()
      })(),
    ])
    if (recording.status === 'rejected') {
      throw new Error('Could not capture timer GIF frames', { cause: recording.reason })
    }
    if (interaction.status === 'rejected') {
      throw new Error('Could not perform the timer input', { cause: interaction.reason })
    }

    await Bun.write(path.join(framesDir, `frame-${frameCount}.png`), await page.captureScreenshot())
    await promisify(execFile)('ffmpeg', [
      '-nostdin',
      '-loglevel',
      'error',
      '-filter_complex_threads',
      '1',
      '-framerate',
      String(framesPerSecond),
      '-i',
      path.join(framesDir, 'frame-%d.png'),
      '-filter_complex',
      'scale=960:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse',
      '-loop',
      '0',
      gifPath,
    ], { timeout: 30_000, killSignal: 'SIGKILL' })
  }
  finally {
    await fs.rm(framesDir, { recursive: true, force: true })
  }
}

async function executeStep(
  stepId: WalkthroughStepId,
  page: CdpClient,
  port: number,
  vaultPath: string,
  viewport: WalkthroughViewport,
  pngPath: string,
  domPath: string,
  action: WalkthroughPointerAction | undefined,
  onConsoleEntry: (entry: WalkthroughConsoleEntry) => void,
): Promise<void> {
  switch (stepId) {
    case '01-timer-idle': {
      await dispatchAction(page, { type: 'stop' })
      await openBasesView(page, viewport)
      await expectGraph(page, 'default')
      await expectText(page, heading, /^Focus \d{2}:\d{2} \(stopped\)$/)
      await capture(page, { selector: timer }, pngPath, domPath)
      break
    }

    case '02-timer-running':
    case '08-timer-input': {
      await dispatchAction(page, { type: 'stop' })
      await openBasesView(page, viewport)
      await expectGraph(page, 'default')
      const interact = async () => {
        await click(page, startButton, action)
        if (action === undefined) {
          await expectText(page, heading, running)
        }
        await freezeTicker(page)
      }
      if (action !== undefined || process.env.WALKTHROUGH_RECORD_GIF === '1') {
        const { dir, name } = path.parse(pngPath)
        await recordTimerInteraction(page, path.join(dir, `${name}.gif`), interact)
      }
      else {
        await interact()
      }
      await capture(page, { selector: timer }, pngPath, domPath)
      break
    }

    case '03-side-panel': {
      await dispatchAction(page, { type: 'stop' })
      await openBasesView(page, viewport)
      await click(page, startButton)
      await expectText(page, heading, running)
      await freezeTicker(page)
      if (viewport === 'desktop') {
        await click(page, { selector: '.side-dock-ribbon-action[aria-label="Open routine panel"]' })
      }
      else {
        await evaluateObsidian(page, app => app.plugins.plugins['routine-flow']!.activateView())
      }
      await expectText(page, '.routine-side-panel h2', /^Focus: \d{2}:\d{2} \(running\)$/)
      await waitFor(() => visible(page, { selector: '.routine-side-panel .routine-queue li' }))
      await capture(page, { selector: '.routine-side-panel' }, pngPath, domPath)
      if (viewport === 'mobile-phone') {
        await closeMobileSidebars(page)
      }
      break
    }

    case '04-status-bar': {
      await dispatchAction(page, { type: 'stop' })
      await openBasesView(page, viewport)
      await click(page, startButton)
      await expectText(page, heading, running)
      await freezeTicker(page)
      await waitFor(() => visible(page, { selector: '.routine-status-bar-item' }))
      await capture(page, { selector: '.status-bar' }, pngPath, domPath, true)
      break
    }

    case '05-settings-tab': {
      const settings = await openSettings(page, port, PLUGIN_ID, viewport === 'mobile-phone')
      try {
        if (settings !== page) {
          await collectConsole(settings, onConsoleEntry)
        }
        await waitFor(() => visible(settings, { selector: '.setting-item' }))
        await capture(settings, { selector: settings === page ? '.modal.mod-settings' : 'body' }, pngPath, domPath)
      }
      finally {
        if (settings === page) {
          await closeMobileSettings(page)
        }
        else {
          try {
            await settings.evaluate('window.close()')
          }
          finally {
            await settings.close()
          }
        }
      }
      break
    }

    case '06-write-back-modal': {
      await dispatchAction(page, { type: 'stop' })
      const note = createNote(WRITE_BACK_TASK_PATH, { type: 'work', sessions: 3 })
      const writeError = await writeNoteToVault(vaultPath, note)
      if (writeError) {
        throw writeError
      }

      await waitFor(async () =>
        (await evaluateObsidian(page, (app, args: { path: string }) => {
          const file = app.vault.getFileByPath(args.path)
          const value: unknown = file ? app.metadataCache.getFileCache(file)?.frontmatter?.sessions : undefined
          return value
        }, { path: WRITE_BACK_TASK_PATH })) === 3)

      await dispatchAction(page, { type: 'start', filePath: WRITE_BACK_TASK_PATH })
      await evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID }) => {
        const plugin = app.plugins.plugins[args.pluginId]!
        plugin.ticker.stop()
        const remaining = plugin.store.getState().remaining
        if (remaining !== null) {
          void plugin.store.dispatch({ type: 'tick', elapsed: remaining })
        }
      }, { pluginId: PLUGIN_ID })

      const modal = { selector: '.modal', text: 'Confirm write-back' }
      await waitFor(() => visible(page, modal))
      await click(page, { selector: '.modal .modal-title', text: 'Confirm write-back' })
      await waitFor(async () => !await visible(page, { selector: '.modal .suggestion-container' }))
      await capture(page, modal, pngPath, domPath)
      await click(page, { selector: '.modal button', text: 'Cancel' })
      await waitFor(async () => !await visible(page, modal))
      break
    }

    case '07-routine-replace-modal': {
      await dispatchAction(page, { type: 'stop' })
      await openBasesView(page, viewport)
      await expectGraph(page, 'default')
      await click(page, startButton)
      await expectText(page, heading, running)
      await freezeTicker(page)
      await openBasesView(page, viewport, 'Workout')
      await expectGraph(page, 'workout')
      await click(page, { selector: `${timer} .routine-controls button`, text: 'Switch routine' })
      const modal = { selector: '.modal', text: 'Replace running routine?' }
      await capture(page, modal, pngPath, domPath)
      await click(page, { selector: '.modal button', text: 'Cancel' })
      await waitFor(async () => !await visible(page, modal))
      break
    }
  }
}

async function main(templateVault: string): Promise<void> {
  const defaultOutDir = path.join(ROOT_DIR, '.test-output', 'walkthrough')
  const options = readWalkthroughOptionsFromEnv(process.env, ROOT_DIR, defaultOutDir)
  const targets = buildWalkthroughTargets(options.themes, options.action === undefined ? options.viewports : ['desktop'])
  const steps = options.action === undefined
    ? filterWalkthroughSteps(options.steps)
    : [...filterWalkthroughSteps(['01-timer-idle']), WALKTHROUGH_POINTER_STEP]
  const seed = resolveVaultSeed()

  await fs.mkdir(options.outDir, { recursive: true })

  let records: readonly WalkthroughCaptureRecord[] = []

  for (const target of targets) {
    const viewportSize = getViewportSize(target.viewport)
    const pidFile = process.env.WALKTHROUGH_OBSIDIAN_PID_FILE
    const resources = await launchNativeObsidian(templateVault, {
      theme: target.theme,
      pluginDir: options.pluginDir,
      pidFile,
    })

    try {
      let consoleEntries: readonly WalkthroughConsoleEntry[] = []
      const onConsoleEntry = (entry: WalkthroughConsoleEntry) => {
        consoleEntries = [...consoleEntries, entry]
      }
      await collectConsole(resources.client, onConsoleEntry)
      if (target.viewport === 'mobile-phone') {
        await enableMobileEmulation(resources.client, viewportSize)
      }
      else {
        await setViewport(resources.client, viewportSize)
      }
      await waitFor(() => evaluateObsidian(resources.client, app =>
        app.vault.getMarkdownFiles().every(file => app.metadataCache.getFileCache(file) !== null)), 30_000)

      for (const step of steps) {
        if (!isStepSupportedOnViewport(step, target.viewport)) {
          records = [
            ...records,
            {
              stepId: step.id,
              title: step.title,
              theme: target.theme,
              viewport: target.viewport,
              viewportSize,
              status: 'skipped',
              reason: `${step.id} is not supported on ${target.viewport}`,
              consoleErrorCount: 0,
            },
          ]
          continue
        }

        const paths = getWalkthroughOutputPaths(options.outDir, step.id, target.theme, target.viewport)
        await fs.mkdir(paths.stepDir, { recursive: true })
        const startIdx = consoleEntries.length

        try {
          await executeStep(
            step.id,
            resources.client,
            resources.port,
            resources.vaultPath,
            target.viewport,
            paths.pngPath,
            paths.domPath,
            options.action,
            onConsoleEntry,
          )
          const stepConsole = consoleEntries.slice(startIdx)
          await fs.writeFile(paths.consolePath, JSON.stringify(stepConsole, null, 2), 'utf8')
          const errorCount = stepConsole.filter(entry => entry.level === 'error').length
          records = [
            ...records,
            {
              stepId: step.id,
              title: step.title,
              theme: target.theme,
              viewport: target.viewport,
              viewportSize,
              status: 'captured',
              paths: {
                png: paths.relativePngPath,
                dom: paths.relativeDomPath,
                console: paths.relativeConsolePath,
              },
              consoleErrorCount: errorCount,
            },
          ]
        }
        catch (err) {
          const stepConsole = consoleEntries.slice(startIdx)
          await fs.writeFile(paths.consolePath, JSON.stringify(stepConsole, null, 2), 'utf8')
          const errorMessage = err instanceof Error ? err.message : String(err)
          records = [
            ...records,
            {
              stepId: step.id,
              title: step.title,
              theme: target.theme,
              viewport: target.viewport,
              viewportSize,
              status: 'error',
              errorMessage,
              paths: {
                png: paths.relativePngPath,
                dom: paths.relativeDomPath,
                console: paths.relativeConsolePath,
              },
              consoleErrorCount: stepConsole.filter(entry => entry.level === 'error').length,
            },
          ]
        }
      }
    }
    finally {
      await resources.close()
      if (pidFile !== undefined) {
        await fs.rm(pidFile, { force: true })
      }
    }
  }

  const manifest: WalkthroughManifest = {
    schemaVersion: '1.0.0',
    snapshotFormat: 'cdp-ax-v1',
    pluginDir: options.pluginDir,
    outDir: options.outDir,
    seed,
    ...(options.action === undefined ? {} : { action: options.action }),
    targets,
    records,
  }
  await fs.writeFile(path.join(options.outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')

  const errors = records.filter(record => record.status === 'error')
  if (errors.length > 0) {
    const summary = errors.map(e => `${e.stepId} (${e.theme}-${e.viewport}): ${e.errorMessage}`).join('; ')
    throw new Error(`Walkthrough capture failed for ${errors.length} step(s): ${summary}`)
  }
}

async function run(): Promise<void> {
  const templateVault = await fs.mkdtemp(path.join(tmpdir(), 'routine-flow-walkthrough-'))
  try {
    await fs.cp(path.join(ROOT_DIR, 'routine-flow-example-vault'), templateVault, { recursive: true })
    await stripGitignoredVaultState(templateVault)
    const errors = await rebuildGeneratedVault(templateVault)
    if (errors.length) {
      throw new AggregateError(errors, 'Failed to prepare walkthrough vault')
    }
    await main(templateVault)
  }
  finally {
    await fs.rm(templateVault, { recursive: true, force: true })
  }
}

run().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
