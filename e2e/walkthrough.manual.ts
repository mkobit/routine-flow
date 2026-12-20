import type { BrowserContext, ConsoleMessage, Locator, Page } from '@playwright/test'
import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import {
  acquireObsidian,
  closeMobileSidebars,
  closeMobileSettings,
  enableMobileEmulation,
  expect,
  findFreePort,
  openMobileSettings,
  releaseObsidian,
  test,
} from './fixtures/obsidian'
import { selectBasesSubView } from './helpers/bases'
import { evaluateObsidian } from './helpers/evaluate'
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

function dispatchAction(page: Page, action: EngineAction): Promise<unknown> {
  return evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID, action: EngineAction }) =>
    app.plugins.plugins[args.pluginId]!.store.dispatch(args.action), { pluginId: PLUGIN_ID, action })
}

async function freezeTicker(page: Page): Promise<void> {
  await evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID }) => {
    app.plugins.plugins[args.pluginId]!.ticker.stop()
  }, { pluginId: PLUGIN_ID })
}

async function openDefaultBasesView(page: Page, viewport: WalkthroughViewport): Promise<void> {
  await evaluateObsidian(page, async (app) => {
    const file = app.vault.getFileByPath('Tasks.base')
    if (!file) {
      throw new Error('Tasks.base not found')
    }
    const leaf = app.workspace.getLeavesOfType('bases')[0] ?? app.workspace.getLeaf('tab')
    await leaf.openFile(file)
    await app.workspace.revealLeaf(leaf)
  })
  if (viewport === 'mobile-phone') {
    await closeMobileSidebars(page)
  }
  await selectBasesSubView(page, 'Default')
}

function attachConsoleCollectors(
  context: BrowserContext,
  onEntry: (entry: WalkthroughConsoleEntry) => void,
): void {
  const attachPage = (targetPage: Page) => {
    targetPage.on('console', (msg: ConsoleMessage) => {
      const level = msg.type()
      if (level === 'error' || level === 'warning') {
        onEntry({
          source: 'console',
          level,
          text: msg.text(),
          location: msg.location()?.url ?? '',
        })
      }
    })
    targetPage.on('pageerror', (err: Error) => {
      onEntry({
        source: 'pageerror',
        level: 'error',
        text: err.message,
        location: '',
      })
    })
  }

  for (const existingPage of context.pages()) {
    attachPage(existingPage)
  }
  context.on('page', attachPage)
}

async function recordTimerInteraction(page: Page, gifPath: string, interact: () => Promise<void>): Promise<void> {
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
          await page.screenshot({ path: path.join(framesDir, `frame-${index}.png`) })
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

    await page.screenshot({ path: path.join(framesDir, `frame-${frameCount}.png`) })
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

async function performPointerAction(target: Locator, action: WalkthroughPointerAction): Promise<void> {
  const modifiers: Array<'ControlOrMeta'> = action.startsWith('mod-') ? ['ControlOrMeta'] : []
  if (action === 'mod-hover') {
    const { keyboard } = target.page()
    await keyboard.down('ControlOrMeta')
    try {
      await target.hover()
      await delay(750)
    }
    finally {
      await keyboard.up('ControlOrMeta')
    }
    return
  }
  if (action === 'hover') {
    await target.hover()
    return
  }
  const button = action.endsWith('right-click') ? 'right' : action.endsWith('middle-click') ? 'middle' : 'left'
  await target.click({ button, modifiers })
}

async function executeStep(
  stepId: WalkthroughStepId,
  page: Page,
  vaultPath: string,
  viewport: WalkthroughViewport,
  pngPath: string,
  domPath: string,
  action?: WalkthroughPointerAction,
): Promise<void> {
  switch (stepId) {
    case '01-timer-idle': {
      await dispatchAction(page, { type: 'stop' })
      await openDefaultBasesView(page, viewport)
      const view = page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-view')
      await expect(view).toHaveAttribute('data-view-graph-id', 'default')
      await expect(page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-panel h2')).toHaveText(/^Focus \d{2}:\d{2} \(stopped\)$/)
      await page.screenshot({ path: pngPath })
      const snapshot = await view.ariaSnapshot()
      await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
      break
    }

    case '02-timer-running':
    case '08-timer-input': {
      await dispatchAction(page, { type: 'stop' })
      await openDefaultBasesView(page, viewport)
      const view = page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-view')
      await expect(view).toHaveAttribute('data-view-graph-id', 'default')
      const startButton = view.locator('.routine-controls').getByRole('button', { name: 'Start' })
      await expect(startButton).toBeVisible()
      const interact = async () => {
        if (action !== undefined) {
          await performPointerAction(startButton, action)
        }
        else {
          await startButton.click()
          await expect(view.locator('.routine-timer-panel h2')).toHaveText(/^Focus \d{2}:\d{2} \(running\)$/)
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
      await page.screenshot({ path: pngPath })
      const snapshot = await view.ariaSnapshot()
      await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
      break
    }

    case '03-side-panel': {
      await dispatchAction(page, { type: 'stop' })
      await openDefaultBasesView(page, viewport)
      await page.locator('.workspace-leaf-content[data-type="bases"] .routine-controls').getByRole('button', { name: 'Start' }).click()
      await expect(page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-panel h2')).toHaveText(/^Focus \d{2}:\d{2} \(running\)$/)
      await freezeTicker(page)

      if (viewport === 'desktop') {
        await page.locator('.side-dock-ribbon-action[aria-label="Open routine panel"]').click()
      }
      else {
        await evaluateObsidian(page, async (app, args: { pluginId: typeof PLUGIN_ID }) => {
          await app.plugins.plugins[args.pluginId]!.activateView()
        }, { pluginId: PLUGIN_ID })
      }

      const panel = page.locator('.routine-side-panel')
      await expect(panel.locator('h2')).toHaveText(/^Focus \d{2}:\d{2} \(running\)$/)
      await expect(panel.locator('.routine-queue li').first()).toBeVisible()
      await page.screenshot({ path: pngPath })
      const snapshot = await panel.ariaSnapshot()
      await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')

      if (viewport === 'mobile-phone') {
        await closeMobileSidebars(page)
      }
      break
    }

    case '04-status-bar': {
      await dispatchAction(page, { type: 'stop' })
      await openDefaultBasesView(page, viewport)
      await page.locator('.workspace-leaf-content[data-type="bases"] .routine-controls').getByRole('button', { name: 'Start' }).click()
      await expect(page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-panel h2')).toHaveText(/^Focus \d{2}:\d{2} \(running\)$/)
      await freezeTicker(page)

      const statusBarItem = page.locator('.routine-status-bar-item')
      await expect(statusBarItem).toBeVisible()
      const statusBar = page.locator('.status-bar')
      await statusBar.screenshot({ path: pngPath })
      const snapshot = await statusBar.ariaSnapshot()
      await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
      break
    }

    case '05-settings-tab': {
      if (viewport === 'desktop') {
        const settingsPagePromise = page.context().waitForEvent('page')
        await evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID }) => {
          app.setting.open()
          app.setting.openTabById(args.pluginId)
        }, { pluginId: PLUGIN_ID })
        const settingsPage = await settingsPagePromise
        await settingsPage.waitForLoadState('domcontentloaded')
        await expect(settingsPage.locator('.setting-item').first()).toBeVisible()
        await settingsPage.screenshot({ path: pngPath })
        const snapshot = await settingsPage.locator('body').ariaSnapshot()
        await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
        await settingsPage.close()
      }
      else {
        const modal = await openMobileSettings(page, PLUGIN_ID)
        await expect(modal.locator('.setting-item').first()).toBeVisible()
        await page.screenshot({ path: pngPath })
        const snapshot = await modal.ariaSnapshot()
        await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
        await closeMobileSettings(page)
      }
      break
    }

    case '06-write-back-modal': {
      await dispatchAction(page, { type: 'stop' })
      const note = createNote(WRITE_BACK_TASK_PATH, { type: 'work', sessions: 3 })
      const writeError = await writeNoteToVault(vaultPath, note)
      expect(writeError).toBeUndefined()

      await expect.poll(() =>
        evaluateObsidian(page, (app, args: { path: string }) => {
          const file = app.vault.getFileByPath(args.path)
          const value: unknown = file ? app.metadataCache.getFileCache(file)?.frontmatter?.sessions : undefined
          return value
        }, { path: WRITE_BACK_TASK_PATH })).toBe(3)

      await dispatchAction(page, { type: 'start', filePath: WRITE_BACK_TASK_PATH })
      await evaluateObsidian(page, (app, args: { pluginId: typeof PLUGIN_ID }) => {
        const plugin = app.plugins.plugins[args.pluginId]!
        plugin.ticker.stop()
        const remaining = plugin.store.getState().remaining
        if (remaining !== null) {
          void plugin.store.dispatch({ type: 'tick', elapsed: remaining })
        }
      }, { pluginId: PLUGIN_ID })

      const modal = page.locator('.modal').filter({ hasText: 'Confirm write-back' })
      await expect(modal).toBeVisible()
      await modal.locator('.modal-title').click()
      await expect(modal.locator('.suggestion-container')).toBeHidden()
      await page.screenshot({ path: pngPath })
      const snapshot = await modal.ariaSnapshot()
      await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
      await modal.getByRole('button', { name: 'Cancel' }).click()
      await expect(modal).toBeHidden()
      break
    }

    case '07-routine-replace-modal': {
      await dispatchAction(page, { type: 'stop' })
      await openDefaultBasesView(page, viewport)
      const view = page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-view')
      await expect(view).toHaveAttribute('data-view-graph-id', 'default')

      await page.locator('.workspace-leaf-content[data-type="bases"] .routine-controls').getByRole('button', { name: 'Start' }).click()
      await expect(page.locator('.workspace-leaf-content[data-type="bases"] .routine-timer-panel h2')).toHaveText(/^Focus \d{2}:\d{2} \(running\)$/)
      await freezeTicker(page)

      await selectBasesSubView(page, 'Workout')
      await expect(view).toHaveAttribute('data-view-graph-id', 'workout')

      await page.locator('.workspace-leaf-content[data-type="bases"] .routine-controls').getByRole('button', { name: 'Switch routine' }).click()
      const modal = page.locator('.modal').filter({ hasText: 'Replace running routine?' })
      await expect(modal).toBeVisible()
      await page.screenshot({ path: pngPath })
      const snapshot = await modal.ariaSnapshot()
      await fs.writeFile(domPath, `${snapshot}\n`, 'utf8')
      await modal.getByRole('button', { name: 'Cancel' }).click()
      await expect(modal).toBeHidden()
      break
    }
  }
}

test('capture walkthrough artifacts across themes and viewports', async () => {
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
    const port = await findFreePort()
    const pidFile = process.env.WALKTHROUGH_OBSIDIAN_PID_FILE
    const resources = await acquireObsidian(port, port, (proc) => {
      if (pidFile !== undefined && proc.pid !== undefined) {
        writeFileSync(pidFile, `${proc.pid}\n`)
      }
    }, target.theme, options.pluginDir)

    try {
      let consoleEntries: readonly WalkthroughConsoleEntry[] = []
      attachConsoleCollectors(resources.page.context(), (entry) => {
        consoleEntries = [...consoleEntries, entry]
      })

      if (target.viewport === 'desktop') {
        await resources.page.setViewportSize(viewportSize)
      }
      else {
        await enableMobileEmulation(resources.page, { device: 'phone' })
      }

      await expect.poll(() => evaluateObsidian(resources.page, app =>
        app.vault.getMarkdownFiles().every(file => app.metadataCache.getFileCache(file) !== null)), { timeout: 30_000 }).toBe(true)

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
            resources.page,
            resources.vaultPath,
            target.viewport,
            paths.pngPath,
            paths.domPath,
            options.action,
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
      await releaseObsidian(resources, port)
      if (pidFile !== undefined) {
        await fs.rm(pidFile, { force: true })
      }
    }
  }

  const manifest: WalkthroughManifest = {
    schemaVersion: '1.0.0',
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
})
