import { MOBILE_VIEWPORTS } from '../helpers/mobile'
import { expect } from 'bun:test'
import { fetchCdpTargets, type CdpClient } from '../cdp/client'
import { nativeTest } from '../fixtures/native-test'
import {
  click,
  closeMobileSidebars,
  enableMobileEmulation,
  evaluateObsidian,
  expectText,
  fill,
  setViewport,
  visible,
  waitFor,
} from '../helpers/native-walkthrough'
import { createNote, writeNoteToVault } from '../vault'
import type { EngineAction } from '../../src/timer/reducer'

const test = nativeTest()
const { phone, tablet } = MOBILE_VIEWPORTS
const timer = '.workspace-leaf-content[data-type="bases"] .routine-timer-view'
const panel = `${timer} .routine-timer-panel`
const heading = `${panel} h2`
const taskPath = 'mobile-write-back-task.md'
const focusRunning = /^Focus \d{2}:\d{2} \(running\)$/
const workoutRunning = /^Warm-up \d{2}:\d{2} \(running\)$/
const writeBack = { selector: '.modal', text: 'Confirm write-back' }
const replace = { selector: '.modal', text: 'Replace running routine?' }

function timerButton(text: string) {
  return { selector: `${timer} .routine-controls button`, text }
}

async function openTasks(client: CdpClient, viewName = 'Default'): Promise<void> {
  await evaluateObsidian(client, async (app, name) => {
    const leaf = app.workspace.getLeavesOfType('bases')[0] ?? app.workspace.getLeaf('tab')
    await leaf.setViewState({ type: 'bases', state: { file: 'Tasks.base', viewName: name }, active: true })
    await app.workspace.revealLeaf(leaf)
  }, viewName)
  await closeMobileSidebars(client)
  await waitFor(() => evaluateObsidian(client, app =>
    app.vault.getMarkdownFiles().every(file => app.metadataCache.getFileCache(file) !== null)), 30_000)
  const graph = viewName === 'Workout' ? 'workout' : 'default'
  await waitFor(() => visible(client, { selector: `${timer}[data-view-graph-id="${graph}"]` }))
}

function dispatch(client: CdpClient, action: EngineAction): Promise<unknown> {
  return evaluateObsidian(client, (app, command) => app.plugins.plugins['routine-flow']!.store.dispatch(command), action)
}

async function start(client: CdpClient, expected: RegExp): Promise<void> {
  await click(client, timerButton('Start'))
  await closeMobileSidebars(client)
  await expectText(client, heading, expected)
}

function sessions(client: CdpClient): Promise<unknown> {
  return evaluateObsidian(client, (app, path) => {
    const file = app.vault.getFileByPath(path)
    const value: unknown = file ? app.metadataCache.getFileCache(file)?.frontmatter?.sessions : undefined
    return value
  }, taskPath)
}

async function expectSinglePage(port: number): Promise<void> {
  expect((await fetchCdpTargets(port)).filter(target => target.type === 'page')).toHaveLength(1)
}

async function showWriteBack(client: CdpClient, vaultPath: string, port: number): Promise<void> {
  await enableMobileEmulation(client, phone)
  const error = await writeNoteToVault(vaultPath, createNote(taskPath, { type: 'work', sessions: 3 }))
  expect(error).toBeUndefined()
  await waitFor(async () => (await sessions(client)) === 3)
  await dispatch(client, { type: 'start', filePath: taskPath })
  await evaluateObsidian(client, (app) => {
    const plugin = app.plugins.plugins['routine-flow']!
    plugin.ticker.stop()
    const remaining = plugin.store.getState().remaining
    if (remaining !== null) {
      void plugin.store.dispatch({ type: 'tick', elapsed: remaining })
    }
  })
  await waitFor(() => visible(client, writeBack))
  await expectSinglePage(port)
}

async function showReplacement(client: CdpClient, port: number): Promise<void> {
  await enableMobileEmulation(client, phone)
  await openTasks(client)
  await start(client, focusRunning)
  await openTasks(client, 'Workout')
  await click(client, timerButton('Switch routine'))
  await waitFor(() => visible(client, replace))
  await expectSinglePage(port)
}

test('renders the timer view and queue on a phone', async ({ client }) => {
  await enableMobileEmulation(client, phone)
  await openTasks(client)
  await expectText(client, heading, /^Focus \d{2}:\d{2} \(stopped\)$/)
  await expectText(client, `${panel} .routine-next-phase`, /^Next: Short break$/)
  await expectText(client, `${timer} .routine-queue h3`, /^Work queue$/)
})

test('toggles inline configuration on a tablet', async ({ client }) => {
  await enableMobileEmulation(client, phone)
  await setViewport(client, tablet)
  await waitFor(() => client.evaluate<boolean>('document.body.classList.contains(\'is-tablet\')'))
  await openTasks(client)
  const toggle = { selector: `${timer} .routine-config-toggle-btn` }
  const active = { selector: `${toggle.selector}.is-active` }
  const config = { selector: `${timer} .routine-config-panel` }
  expect(await visible(client, config)).toBe(false)
  await click(client, toggle)
  await waitFor(() => visible(client, config))
  expect(await visible(client, active)).toBe(true)
  await click(client, toggle)
  await waitFor(async () => !await visible(client, config))
  expect(await visible(client, active)).toBe(false)
})

test('starts, pauses, and advances phases on a phone', async ({ client }) => {
  await enableMobileEmulation(client, phone)
  await openTasks(client)
  await start(client, focusRunning)
  await click(client, timerButton('Pause'))
  await expectText(client, heading, /^Focus \d{2}:\d{2} \(paused\)$/)
  await dispatch(client, { type: 'advance-phase' })
  await expectText(client, heading, /^Short break \d{2}:\d{2} \(stopped\)$/)
  await start(client, /^Short break \d{2}:\d{2} \(running\)$/)
})

test('completes a duration-less phase with Done on a phone', async ({ client }) => {
  await enableMobileEmulation(client, phone)
  await openTasks(client, 'Workout')
  await start(client, workoutRunning)
  await dispatch(client, { type: 'advance-phase' })
  await expectText(client, heading, /^Set \(stopped\)$/)
  await start(client, /^Set \(running\)$/)
  await click(client, timerButton('Done'))
  await expectText(client, heading, /^Rest \d{2}:\d{2} \(stopped\)$/)
})

test('submits an edited write-back value on a phone', async ({ client, vaultPath, port }) => {
  await showWriteBack(client, vaultPath, port)
  await fill(client, { ...writeBack, child: 'input[aria-label="Value"]' }, '42')
  await click(client, { selector: '.modal button', text: 'Submit' })
  await waitFor(async () => (await sessions(client)) === 42)
  await waitFor(async () => !await visible(client, writeBack))
})

test('cancels write-back on a phone and preserves the note value', async ({ client, vaultPath, port }) => {
  await showWriteBack(client, vaultPath, port)
  await click(client, { selector: '.modal button', text: 'Cancel' })
  await waitFor(async () => !await visible(client, writeBack))
  expect(await sessions(client)).toBe(3)
})

test('cancels replacement on a phone and preserves the running routine', async ({ client, port }) => {
  await showReplacement(client, port)
  await click(client, { selector: '.modal button', text: 'Cancel' })
  await waitFor(async () => !await visible(client, replace))
  await expectText(client, `${panel} .routine-inert`, /^"Default routine" is currently active instead of this view's routine \("Workout"\)\.$/)
})

test('confirms replacement on a phone and switches the running routine', async ({ client, port }) => {
  await showReplacement(client, port)
  await click(client, { selector: '.modal button', text: 'Replace' })
  await waitFor(async () => !await visible(client, replace))
  await closeMobileSidebars(client)
  await expectText(client, heading, workoutRunning)
})
