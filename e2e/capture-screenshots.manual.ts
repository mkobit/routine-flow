import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { getWalkthroughOutputPaths, type WalkthroughStepId } from './walkthrough-options'

const root = path.resolve(import.meta.dirname, '..')
const screenshots = [
  ['01-timer-idle', 'timer-idle.png'],
  ['02-timer-running', 'timer-running.png'],
  ['03-side-panel', 'side-panel.png'],
  ['04-status-bar', 'status-bar.png'],
  ['05-settings-tab', 'settings-tab.png'],
  ['06-write-back-modal', 'write-back-modal.png'],
  ['07-routine-replace-modal', 'routine-replace-modal.png'],
] as const satisfies readonly (readonly [WalkthroughStepId, string])[]

async function main(): Promise<void> {
  const destination = path.resolve(root, process.argv[2] ?? 'docs/static/img/screenshots')
  const scratch = path.join(root, '.scratch')
  await fs.mkdir(scratch, { recursive: true })
  const capture = await fs.mkdtemp(path.join(scratch, 'docs-screenshots-'))
  const proc = Bun.spawn([
    'bun',
    'scripts/walkthrough.ts',
    '--plugin-dir',
    root,
    '--out',
    capture,
    '--themes',
    'light',
    '--viewports',
    'desktop',
  ], { cwd: root, stdout: 'inherit', stderr: 'inherit' })
  if (await proc.exited !== 0) {
    throw new Error(`Screenshot capture failed. Artifacts are in ${capture}`)
  }
  await fs.mkdir(destination, { recursive: true })
  await Promise.all(screenshots.map(async ([step, filename]) => {
    const source = getWalkthroughOutputPaths(capture, step, 'light', 'desktop').pngPath
    await fs.copyFile(source, path.join(destination, filename))
  }))
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
