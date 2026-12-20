import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import * as fs from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import * as zlib from 'node:zlib'
import {
  normalizeErrorMessage,
  parseThreshold,
  parseWalkCompareArgs,
  runWalkCompare,
} from '../../scripts/walk-compare'
import type { WalkthroughCaptureRecord, WalkthroughConsoleEntry, WalkthroughManifest } from '../../e2e/walkthrough-options'

const WORKTREE_ROOT = path.resolve(import.meta.dirname, '../..')
const WALK_COMPARE_SCRIPT = path.join(WORKTREE_ROOT, 'scripts/walk-compare.ts')

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function crc32(buf: Buffer): number {
  let crc = 0xff_ff_ff_ff
  for (const byte of buf) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xed_b8_83_20 : crc >>> 1
    }
  }
  return (crc ^ 0xff_ff_ff_ff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function encodePng(
  width: number,
  height: number,
  channels: 3 | 4,
  pixelAt: (x: number, y: number) => readonly number[],
): Buffer {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.writeUInt8(8, 8)
  ihdr.writeUInt8(channels === 4 ? 6 : 2, 9)
  ihdr.writeUInt8(0, 10)
  ihdr.writeUInt8(0, 11)
  ihdr.writeUInt8(0, 12)

  const rows = Array.from({ length: height }, (_, y) => {
    const pixelBytes = Array.from({ length: width }, (_, x) => {
      const px = pixelAt(x, y)
      return Array.from({ length: channels }, (_, c) => px[c] ?? 0)
    }).flat()
    return Buffer.from([0, ...pixelBytes])
  })

  const idat = zlib.deflateSync(Buffer.concat(rows))
  return Buffer.concat([
    PNG_SIG,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

interface FixtureStepInput {
  readonly stepId: WalkthroughCaptureRecord['stepId']
  readonly title: string
  readonly theme: 'dark' | 'light'
  readonly viewport: 'desktop' | 'mobile-phone'
  readonly status: 'captured' | 'skipped' | 'error'
  readonly reason?: string
  readonly errorMessage?: string
  readonly png?: Buffer
  readonly dom?: string
  readonly consoleEntries?: readonly WalkthroughConsoleEntry[]
}

async function createCaptureDir(
  dir: string,
  steps: readonly FixtureStepInput[],
  action?: WalkthroughManifest['action'],
): Promise<void> {
  await fs.mkdir(dir, { recursive: true })
  const records = await Promise.all(steps.map(async (step): Promise<WalkthroughCaptureRecord> => {
    const viewportSize = step.viewport === 'desktop'
      ? { width: 1280, height: 800 }
      : { width: 390, height: 844 }
    const targetLabel = `${step.theme}-${step.viewport}`
    const relDir = path.posix.join('steps', step.stepId, targetLabel)
    const stepDir = path.join(dir, 'steps', step.stepId, targetLabel)

    if (step.status === 'skipped') {
      return {
        stepId: step.stepId,
        title: step.title,
        theme: step.theme,
        viewport: step.viewport,
        viewportSize,
        status: 'skipped',
        reason: step.reason ?? `${step.stepId} is not supported on ${step.viewport}`,
        consoleErrorCount: 0,
      }
    }

    await fs.mkdir(stepDir, { recursive: true })
    const relPng = path.posix.join(relDir, 'capture.png')
    const relDom = path.posix.join(relDir, 'capture.dom.txt')
    const relConsole = path.posix.join(relDir, 'capture.console.json')

    if (step.png !== undefined) {
      await fs.writeFile(path.join(stepDir, 'capture.png'), step.png)
    }
    if (step.dom !== undefined) {
      await fs.writeFile(path.join(stepDir, 'capture.dom.txt'), step.dom, 'utf8')
    }
    const consoleEntries = step.consoleEntries ?? []
    await fs.writeFile(path.join(stepDir, 'capture.console.json'), JSON.stringify(consoleEntries, null, 2), 'utf8')

    return {
      stepId: step.stepId,
      title: step.title,
      theme: step.theme,
      viewport: step.viewport,
      viewportSize,
      status: step.status,
      ...(step.errorMessage !== undefined ? { errorMessage: step.errorMessage } : {}),
      paths: {
        png: relPng,
        dom: relDom,
        console: relConsole,
      },
      consoleErrorCount: consoleEntries.filter(e => e.level === 'error').length,
    }
  }))

  const manifest: WalkthroughManifest = {
    schemaVersion: '1.0.0',
    pluginDir: '/tmp/plugin',
    outDir: dir,
    seed: 424_242,
    ...(action === undefined ? {} : { action }),
    targets: [{ theme: 'dark', viewport: 'desktop', label: 'dark-desktop' }],
    records,
  }
  await fs.writeFile(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8')
}

async function withTempDir(prefix: string, fn: (dir: string) => Promise<void>): Promise<void> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix))
  try {
    await fn(dir)
  }
  finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}

async function expectFileExists(filePath: string): Promise<void> {
  const stat = await fs.stat(filePath)
  expect(stat.isFile()).toBe(true)
}

describe('walk-compare CLI argument parsing', () => {
  test('parses required and optional flags and resolves paths', () => {
    const cwd = '/workspace/project'
    const parsed = parseWalkCompareArgs(
      [
        '--before',
        './before-dir',
        '--after',
        './after-dir',
        '--out',
        './out-dir',
        '--threshold',
        '4',
        '--before-label',
        'main',
        '--after-label',
        'pr-12',
      ],
      cwd,
    )

    expect(parsed.beforeDir).toBe(path.resolve(cwd, './before-dir'))
    expect(parsed.afterDir).toBe(path.resolve(cwd, './after-dir'))
    expect(parsed.outDir).toBe(path.resolve(cwd, './out-dir'))
    expect(parsed.threshold).toBe(4)
    expect(parsed.beforeLabel).toBe('main')
    expect(parsed.afterLabel).toBe('pr-12')
  })

  test('rejects missing required flags and invalid thresholds', () => {
    expect(() => parseWalkCompareArgs(['--before', '/a', '--after', '/b'])).toThrow()
    expect(() => parseThreshold('-1')).toThrow(/Invalid --threshold/)
    expect(() => parseThreshold('256')).toThrow(/Invalid --threshold/)
    expect(() => parseThreshold('1.5')).toThrow(/Invalid --threshold/)
    expect(() => parseThreshold('abc')).toThrow(/Invalid --threshold/)
  })
})

describe('walk-compare error normalization', () => {
  test('normalizes whitespace, localhost ports, and app:// hashes', () => {
    const a = normalizeErrorMessage({
      source: 'console',
      level: 'error',
      text: '  Failed   fetch http://127.0.0.1:41234/data from app://deadbeef1234/main.js  ',
      location: '',
    })
    const b = normalizeErrorMessage({
      source: 'console',
      level: 'error',
      text: 'Failed fetch http://127.0.0.1:59999/data from app://cafebabe9999/main.js',
      location: '',
    })

    expect(a).toBe(b)
    expect(a).toBe('[console] Failed fetch http://<host>:<port>/data from app://<id>/main.js')
  })
})

describe('walk-compare classification, sorting, and report generation', () => {
  test('rejects a different pointer action before writing a report', async () => {
    await withTempDir('walk-compare-action-', async (root) => {
      const beforeDir = path.join(root, 'before')
      const afterDir = path.join(root, 'after')
      const outDir = path.join(root, 'out')
      await createCaptureDir(beforeDir, [], 'right-click')
      await createCaptureDir(afterDir, [], 'mod-click')

      const options = parseWalkCompareArgs(['--before', beforeDir, '--after', afterDir, '--out', outDir])
      const error: unknown = await runWalkCompare(options).catch((reason: unknown) => reason)
      expect(error).toMatchObject({ message: 'The two captures must use the same pointer action' })
      const written = await fs.stat(outDir).then(() => true, () => false)
      expect(written).toBe(false)
    })
  })

  test('classifies identical, changed, dimension_mismatch, skipped, and error cases and sorts report.md', async () => {
    await withTempDir('walk-compare-test-', async (root) => {
      const beforeDir = path.join(root, 'before')
      const afterDir = path.join(root, 'after')
      const outDir = path.join(root, 'out')

      const solidBlack4x4 = encodePng(4, 4, 4, () => [10, 20, 30, 255])
      const slightDiff4x4 = encodePng(4, 4, 4, (x, y) => (x === 0 && y === 0 ? [15, 20, 30, 255] : [10, 20, 30, 255]))
      const largeDiff4x4 = encodePng(4, 4, 4, x => (x < 2 ? [200, 20, 30, 255] : [10, 20, 30, 255]))
      const rgb2x2 = encodePng(2, 2, 3, () => [10, 20, 30])

      const sharedWarning: WalkthroughConsoleEntry = {
        source: 'console',
        level: 'warning',
        text: 'Non-fatal warning',
        location: '',
      }
      const existingError: WalkthroughConsoleEntry = {
        source: 'console',
        level: 'error',
        text: 'Pre-existing error on 127.0.0.1:41000',
        location: '',
      }
      const sameNormalizedError: WalkthroughConsoleEntry = {
        source: 'console',
        level: 'error',
        text: 'Pre-existing   error on 127.0.0.1:49999',
        location: '',
      }
      const brandNewError: WalkthroughConsoleEntry = {
        source: 'pageerror',
        level: 'error',
        text: 'Uncaught TypeError: <script> boom',
        location: '',
      }

      await createCaptureDir(beforeDir, [
        {
          stepId: '01-timer-idle',
          title: 'Bases timer view (idle)',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: solidBlack4x4,
          dom: '- heading "Focus 25:00 (stopped)"\n- button "Start"\n',
          consoleEntries: [sharedWarning],
        },
        {
          stepId: '02-timer-running',
          title: 'Bases timer view (running)',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: solidBlack4x4,
          dom: '- heading "Focus 25:00 (running)"\n- button "Pause"\n',
          consoleEntries: [existingError],
        },
        {
          stepId: '03-side-panel',
          title: 'Routine side panel',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: solidBlack4x4,
          dom: '- list\n',
          consoleEntries: [],
        },
        {
          stepId: '04-status-bar',
          title: 'Status bar item',
          theme: 'dark',
          viewport: 'mobile-phone',
          status: 'skipped',
          reason: '04-status-bar is not supported on mobile-phone',
        },
        {
          stepId: '05-settings-tab',
          title: 'Plugin settings tab',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: solidBlack4x4,
          dom: '- heading "Settings"\n',
          consoleEntries: [],
        },
        {
          stepId: '06-write-back-modal',
          title: 'Write-back confirmation modal',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: solidBlack4x4,
          dom: '- dialog "Confirm"\n',
          consoleEntries: [],
        },
      ])

      await createCaptureDir(afterDir, [
        {
          stepId: '01-timer-idle',
          title: 'Bases timer view (idle)',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: solidBlack4x4,
          dom: '- heading "Focus 25:00 (stopped)"\n- button "Start"\n',
          consoleEntries: [sharedWarning],
        },
        {
          stepId: '02-timer-running',
          title: 'Bases timer view (running)',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: slightDiff4x4,
          dom: '- heading "Focus 24:59 (running)"\n- button "Pause"\n',
          // 1 existing normalized error (not new) + 1 brand new error (duplicated twice)
          consoleEntries: [sameNormalizedError, brandNewError, brandNewError],
        },
        {
          stepId: '03-side-panel',
          title: 'Routine side panel',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: largeDiff4x4,
          dom: '- list\n',
          consoleEntries: [],
        },
        {
          stepId: '04-status-bar',
          title: 'Status bar item',
          theme: 'dark',
          viewport: 'mobile-phone',
          status: 'skipped',
          reason: '04-status-bar is not supported on mobile-phone',
        },
        {
          stepId: '05-settings-tab',
          title: 'Plugin settings tab',
          theme: 'dark',
          viewport: 'desktop',
          status: 'captured',
          png: rgb2x2,
          dom: '- heading "Settings"\n',
          consoleEntries: [],
        },
        {
          stepId: '06-write-back-modal',
          title: 'Write-back confirmation modal',
          theme: 'dark',
          viewport: 'desktop',
          status: 'error',
          errorMessage: 'Timed out waiting for modal',
          consoleEntries: [],
        },
      ])

      const result = await runWalkCompare({
        beforeDir,
        afterDir,
        outDir,
        threshold: 0,
        beforeLabel: 'baseline',
        afterLabel: 'candidate',
        repo: 'mkobit/routine-flow',
        pluginId: 'routine-flow',
        obsidianVersion: '1.15.1',
        installerVersion: '1.15.1',
      })

      expect(result.manifest.schemaVersion).toBe('1.0.0')
      expect(result.manifest.summary).toEqual({
        totalCases: 6,
        identical: 1,
        changed: 2,
        dimensionMismatches: 1,
        errors: 1,
        skipped: 1,
        newErrorMessages: 1,
      })

      const byStep = new Map(result.manifest.cases.map(c => [c.stepId, c]))

      const c1 = byStep.get('01-timer-idle')!
      expect(c1.status).toBe('identical')
      expect(c1.metrics.diffPixels).toBe(0)
      expect(c1.metrics.diffPercent).toBe(0)

      const c2 = byStep.get('02-timer-running')!
      expect(c2.status).toBe('changed')
      expect(c2.metrics.totalPixels).toBe(16)
      expect(c2.metrics.diffPixels).toBe(1)
      expect(c2.metrics.maxDelta).toBe(5)
      expect(c2.metrics.diffPercent).toBeCloseTo(6.25, 4)
      expect(c2.metrics.beforeErrors).toBe(1)
      expect(c2.metrics.afterErrors).toBe(3)
      expect(c2.metrics.newErrorMessagesCount).toBe(1)

      const c3 = byStep.get('03-side-panel')!
      expect(c3.status).toBe('changed')
      expect(c3.metrics.diffPixels).toBe(8)
      expect(c3.metrics.diffPercent).toBeCloseTo(50, 4)

      const c4 = byStep.get('04-status-bar')!
      expect(c4.status).toBe('skipped')
      expect(c4.metrics.diffPixels).toBeNull()
      expect(c4.metrics.diffPercent).toBeNull()
      expect(c4.metrics.maxDelta).toBeNull()

      const c5 = byStep.get('05-settings-tab')!
      expect(c5.status).toBe('dimension_mismatch')
      expect(c5.metrics.beforeWidth).toBe(4)
      expect(c5.metrics.beforeHeight).toBe(4)
      expect(c5.metrics.afterWidth).toBe(2)
      expect(c5.metrics.afterHeight).toBe(2)
      expect(c5.metrics.diffPixels).toBeNull()
      expect(c5.metrics.diffPercent).toBeNull()
      expect(c5.metrics.maxDelta).toBeNull()

      const c6 = byStep.get('06-write-back-modal')!
      expect(c6.status).toBe('error')
      expect(c6.errorMessage).toContain('Timed out waiting for modal')
      expect(c6.metrics.diffPixels).toBeNull()

      // Verify copied artifacts exist in outDir
      await expectFileExists(path.join(outDir, 'steps/02-timer-running/dark-desktop/before.png'))
      await expectFileExists(path.join(outDir, 'steps/02-timer-running/dark-desktop/after.png'))
      await expectFileExists(path.join(outDir, 'manifest.json'))
      await expectFileExists(path.join(outDir, 'report.md'))
      await expectFileExists(path.join(outDir, 'report.html'))

      // Verify report.md sorting: 02-timer-running (newErrorMessagesCount=1) appears BEFORE 03-side-panel (diffPercent=50, newErrorMessagesCount=0)
      const idx02 = result.reportMarkdown.indexOf('## 02-timer-running (dark-desktop)')
      const idx03 = result.reportMarkdown.indexOf('## 03-side-panel (dark-desktop)')
      expect(idx02).toBeGreaterThan(-1)
      expect(idx03).toBeGreaterThan(idx02)
      expect(result.reportMarkdown).toContain('- **Obsidian**: `1.15.1`')
      expect(result.reportMarkdown).toContain('- **VAULT_SEED**: `424242`')
      expect(result.reportMarkdown).toContain('--- before.dom.txt')
      expect(result.reportMarkdown).toContain('+++ after.dom.txt')
      expect(result.reportMarkdown).toContain('[pageerror] Uncaught TypeError: <script> boom')
      expect(result.reportMarkdown).toContain('steps/02-timer-running/dark-desktop/before.png')

      // Verify report.html is compact (<100 lines) and escapes HTML
      const htmlLines = result.reportHtml.split('\n')
      expect(htmlLines.length).toBeLessThan(100)
      expect(result.reportHtml).toContain('&lt;script&gt; boom')
      expect(result.reportHtml).toContain('src="steps/02-timer-running/dark-desktop/after.png"')
    })
  })

  test('respects --threshold tolerance when classifying identical vs changed', async () => {
    await withTempDir('walk-compare-thresh-', async (root) => {
      const beforeDir = path.join(root, 'before')
      const afterDir = path.join(root, 'after')
      const outDir = path.join(root, 'out')

      const imgA = encodePng(2, 2, 4, () => [100, 100, 100, 255])
      const imgB = encodePng(2, 2, 4, () => [103, 100, 100, 255])

      await createCaptureDir(beforeDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: imgA,
        dom: '- text "ok"\n',
      }])
      await createCaptureDir(afterDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: imgB,
        dom: '- text "ok"\n',
      }])

      const result = await runWalkCompare({
        beforeDir,
        afterDir,
        outDir,
        threshold: 3,
        beforeLabel: 'before',
        afterLabel: 'after',
        repo: 'mkobit/routine-flow',
        pluginId: 'routine-flow',
        obsidianVersion: '1.15.1',
        installerVersion: '1.15.1',
      })

      expect(result.manifest.cases[0]?.status).toBe('identical')
      expect(result.manifest.cases[0]?.metrics.diffPixels).toBe(0)
      expect(result.manifest.cases[0]?.metrics.maxDelta).toBe(3)
    })
  })
})

describe('walk-compare CLI exit-code behavior', () => {
  test('exits 0 when changed > 0', async () => {
    await withTempDir('walk-compare-cli-changed-', async (root) => {
      const beforeDir = path.join(root, 'before')
      const afterDir = path.join(root, 'after')
      const outDir = path.join(root, 'out')

      await createCaptureDir(beforeDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: encodePng(2, 2, 4, () => [0, 0, 0, 255]),
        dom: 'a\n',
      }])
      await createCaptureDir(afterDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: encodePng(2, 2, 4, () => [255, 0, 0, 255]),
        dom: 'b\n',
      }])

      const proc = spawnSync('bun', [
        WALK_COMPARE_SCRIPT,
        '--before',
        beforeDir,
        '--after',
        afterDir,
        '--out',
        outDir,
      ], { encoding: 'utf8' })

      expect(proc.status).toBe(0)
    })
  })

  test('exits non-zero on invalid CLI arguments', () => {
    const proc = spawnSync('bun', [WALK_COMPARE_SCRIPT, '--before', '/tmp/a'], { encoding: 'utf8' })
    expect(proc.status).not.toBe(0)
  })

  test('exits non-zero on missing or corrupt artifacts', async () => {
    await withTempDir('walk-compare-cli-corrupt-', async (root) => {
      const beforeDir = path.join(root, 'before')
      const afterDir = path.join(root, 'after')
      const outDir = path.join(root, 'out')

      await createCaptureDir(beforeDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: Buffer.from('not-a-png'),
        dom: 'a\n',
      }])
      await createCaptureDir(afterDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: encodePng(2, 2, 4, () => [0, 0, 0, 255]),
        dom: 'a\n',
      }])

      const proc = spawnSync('bun', [
        WALK_COMPARE_SCRIPT,
        '--before',
        beforeDir,
        '--after',
        afterDir,
        '--out',
        outDir,
      ], { encoding: 'utf8' })

      expect(proc.status).not.toBe(0)
      expect(proc.stderr).toContain('not a PNG')
    })
  })

  test('exits non-zero on capture failures while still writing report artifacts', async () => {
    await withTempDir('walk-compare-cli-error-', async (root) => {
      const beforeDir = path.join(root, 'before')
      const afterDir = path.join(root, 'after')
      const outDir = path.join(root, 'out')

      await createCaptureDir(beforeDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'captured',
        png: encodePng(2, 2, 4, () => [0, 0, 0, 255]),
        dom: 'a\n',
      }])
      await createCaptureDir(afterDir, [{
        stepId: '01-timer-idle',
        title: 'Bases timer view (idle)',
        theme: 'dark',
        viewport: 'desktop',
        status: 'error',
        errorMessage: 'Obsidian crashed',
      }])

      const proc = spawnSync('bun', [
        WALK_COMPARE_SCRIPT,
        '--before',
        beforeDir,
        '--after',
        afterDir,
        '--out',
        outDir,
      ], { encoding: 'utf8' })

      expect(proc.status).not.toBe(0)
      expect(proc.stderr).toContain('capture error')
      await expectFileExists(path.join(outDir, 'manifest.json'))
      await expectFileExists(path.join(outDir, 'report.md'))
      await expectFileExists(path.join(outDir, 'report.html'))
    })
  })
})
