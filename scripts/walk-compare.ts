#!/usr/bin/env bun
import { Command } from 'commander'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { Temporal } from 'temporal-polyfill'
import { z } from 'zod'
import { createUnifiedDiff } from './walk-compare/dom-diff'
import { comparePixels, decodePng } from './walk-compare/png'
import { renderReportHtml, renderReportMarkdown } from './walk-compare/report'
import type {
  CaseReportDetail,
  ComparisonCase,
  ComparisonCaseMetrics,
  ComparisonCasePaths,
  ComparisonManifest,
  ComparisonSummary,
} from './walk-compare/types'

const WalkthroughConsoleEntrySchema = z.object({
  source: z.enum(['console', 'pageerror']),
  level: z.string(),
  text: z.string(),
  location: z.string(),
})

const WalkthroughCaptureRecordSchema = z.object({
  stepId: z.string(),
  title: z.string(),
  theme: z.string(),
  viewport: z.string(),
  viewportSize: z.object({
    width: z.number(),
    height: z.number(),
  }),
  status: z.enum(['captured', 'skipped', 'error']),
  reason: z.string().optional(),
  errorMessage: z.string().optional(),
  paths: z.object({
    png: z.string(),
    dom: z.string(),
    console: z.string(),
  }).optional(),
  consoleErrorCount: z.number(),
})

const WalkthroughManifestSchema = z.object({
  schemaVersion: z.literal('1.0.0'),
  snapshotFormat: z.literal('cdp-ax-v1').optional(),
  pluginDir: z.string(),
  outDir: z.string(),
  seed: z.number(),
  action: z.string().optional(),
  targets: z.array(z.object({
    theme: z.string(),
    viewport: z.string(),
    label: z.string(),
  })),
  records: z.array(WalkthroughCaptureRecordSchema),
})

type WalkthroughConsoleEntry = z.infer<typeof WalkthroughConsoleEntrySchema>
type WalkthroughCaptureRecord = z.infer<typeof WalkthroughCaptureRecordSchema>
type WalkthroughManifest = z.infer<typeof WalkthroughManifestSchema>

export interface WalkCompareCliOptions {
  readonly beforeDir: string
  readonly afterDir: string
  readonly outDir: string
  readonly threshold: number
  readonly beforeLabel: string
  readonly afterLabel: string
  readonly repo: string
  readonly pluginId: string
  readonly obsidianVersion: string
  readonly installerVersion: string
}

export interface WalkCompareResult {
  readonly manifest: ComparisonManifest
  readonly reportMarkdown: string
  readonly reportHtml: string
}

export function parseThreshold(raw: string): number {
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 255) {
    throw new Error(`Invalid --threshold "${raw}". Expected an integer between 0 and 255`)
  }
  return parsed
}

export function parseWalkCompareArgs(
  argv: readonly string[],
  cwd: string = process.cwd(),
  silent: boolean = true,
  env: Readonly<Record<string, string | undefined>> = process.env,
): WalkCompareCliOptions {
  const silentOutput = {
    writeOut: () => {},
    writeErr: () => {},
  }
  const program = new Command()
    .name('walk-compare')
    .exitOverride()
    .configureOutput(silent ? silentOutput : {})
    .requiredOption('--before <dir>', 'Baseline walkthrough capture directory')
    .requiredOption('--after <dir>', 'Candidate walkthrough capture directory')
    .requiredOption('--out <dir>', 'Output directory for comparison bundle')
    .option('--threshold <n>', 'Per-channel pixel delta threshold (0-255)', '0')
    .option('--before-label <label>', 'Display label for baseline', 'before')
    .option('--after-label <label>', 'Display label for candidate', 'after')
    .option('--repo <name>', 'Repository name', 'mkobit/routine-flow')
    .option('--plugin-id <id>', 'Plugin ID', 'routine-flow')
    .option('--obsidian-version <ver>', 'Obsidian app version', env.OBSIDIAN_VERSION ?? 'unknown')
    .option('--installer-version <ver>', 'Obsidian installer version', env.OBSIDIAN_INSTALLER_VERSION ?? 'unknown')

  program.parse([...argv], { from: 'user' })
  const opts = program.opts<{
    before: string
    after: string
    out: string
    threshold: string
    beforeLabel: string
    afterLabel: string
    repo: string
    pluginId: string
    obsidianVersion: string
    installerVersion: string
  }>()

  return {
    beforeDir: path.resolve(cwd, opts.before),
    afterDir: path.resolve(cwd, opts.after),
    outDir: path.resolve(cwd, opts.out),
    threshold: parseThreshold(opts.threshold),
    beforeLabel: opts.beforeLabel,
    afterLabel: opts.afterLabel,
    repo: opts.repo,
    pluginId: opts.pluginId,
    obsidianVersion: opts.obsidianVersion,
    installerVersion: opts.installerVersion,
  }
}

export function normalizeErrorMessage(entry: WalkthroughConsoleEntry): string {
  const collapsed = entry.text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(?:127\.0\.0\.1|localhost):\d+/g, '<host>:<port>')
    .replace(/\bapp:\/\/[0-9a-f]+\//gi, 'app://<id>/')
  return `[${entry.source}] ${collapsed}`
}

async function readJsonFile(filePath: string): Promise<unknown> {
  const raw = await fs.readFile(filePath, 'utf8')
  try {
    return JSON.parse(raw)
  }
  catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(`Invalid JSON in "${filePath}": ${message}`, { cause: err })
  }
}

async function readWalkthroughManifest(captureDir: string): Promise<WalkthroughManifest> {
  const stat = await fs.stat(captureDir).catch(() => null)
  if (!stat || !stat.isDirectory()) {
    throw new Error(`Capture directory does not exist: "${captureDir}"`)
  }
  const manifestPath = path.join(captureDir, 'manifest.json')
  const raw = await readJsonFile(manifestPath)
  const parsed = WalkthroughManifestSchema.safeParse(raw)
  if (!parsed.success) {
    throw new Error(`Invalid manifest schema in "${manifestPath}": ${parsed.error.message}`)
  }
  return parsed.data
}

async function readConsoleEntries(filePath: string): Promise<ReadonlyArray<WalkthroughConsoleEntry>> {
  const raw = await readJsonFile(filePath)
  const parsed = z.array(WalkthroughConsoleEntrySchema).safeParse(raw)
  if (!parsed.success) {
    throw new Error(`Invalid console log schema in "${filePath}": ${parsed.error.message}`)
  }
  return parsed.data
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath)
    return true
  }
  catch {
    return false
  }
}

async function copyOptionalArtifact(
  sourceDir: string,
  relativeSourcePath: string | undefined,
  destDir: string,
  destFilename: string,
  relativeDestDir: string,
  required: boolean,
): Promise<string | null> {
  if (!relativeSourcePath) {
    if (required) {
      throw new Error(`Missing required artifact path for "${destFilename}" in "${sourceDir}"`)
    }
    return null
  }
  const srcPath = path.join(sourceDir, relativeSourcePath)
  const exists = await fileExists(srcPath)
  if (!exists) {
    if (required) {
      throw new Error(`Missing required artifact "${srcPath}"`)
    }
    return null
  }
  await fs.mkdir(destDir, { recursive: true })
  await fs.copyFile(srcPath, path.join(destDir, destFilename))
  return path.posix.join(relativeDestDir, destFilename)
}

function caseKey(record: WalkthroughCaptureRecord): string {
  return `${record.stepId}::${record.theme}::${record.viewport}`
}

function computeConsoleDiff(
  beforeEntries: ReadonlyArray<WalkthroughConsoleEntry>,
  afterEntries: ReadonlyArray<WalkthroughConsoleEntry>,
): {
  readonly beforeErrors: number
  readonly afterErrors: number
  readonly newErrorMessages: ReadonlyArray<string>
} {
  const beforeErrorEntries = beforeEntries.filter(e => e.level === 'error' || e.source === 'pageerror')
  const afterErrorEntries = afterEntries.filter(e => e.level === 'error' || e.source === 'pageerror')
  const beforeNormalized = new Set(beforeErrorEntries.map(normalizeErrorMessage))
  const seenNew = new Set<string>()
  const newErrorMessages: string[] = []

  for (const entry of afterErrorEntries) {
    const normalized = normalizeErrorMessage(entry)
    if (!beforeNormalized.has(normalized) && !seenNew.has(normalized)) {
      seenNew.add(normalized)
      newErrorMessages.push(normalized)
    }
  }

  return {
    beforeErrors: beforeErrorEntries.length,
    afterErrors: afterErrorEntries.length,
    newErrorMessages,
  }
}

async function compareSingleCase(
  beforeRecord: WalkthroughCaptureRecord | undefined,
  afterRecord: WalkthroughCaptureRecord | undefined,
  options: WalkCompareCliOptions,
  sameSnapshotFormat: boolean,
): Promise<CaseReportDetail> {
  const ref = afterRecord ?? beforeRecord
  if (!ref) {
    throw new Error('Internal error: missing both before and after records')
  }

  const targetLabel = `${ref.theme}-${ref.viewport}`
  const relativeDestDir = path.posix.join('steps', ref.stepId, targetLabel)
  const destDir = path.join(options.outDir, 'steps', ref.stepId, targetLabel)

  const beforeRequired = beforeRecord?.status === 'captured'
  const afterRequired = afterRecord?.status === 'captured'

  const beforePng = await copyOptionalArtifact(
    options.beforeDir,
    beforeRecord?.paths?.png,
    destDir,
    'before.png',
    relativeDestDir,
    beforeRequired,
  )
  const afterPng = await copyOptionalArtifact(
    options.afterDir,
    afterRecord?.paths?.png,
    destDir,
    'after.png',
    relativeDestDir,
    afterRequired,
  )
  const beforeDom = await copyOptionalArtifact(
    options.beforeDir,
    beforeRecord?.paths?.dom,
    destDir,
    'before.dom.txt',
    relativeDestDir,
    beforeRequired,
  )
  const afterDom = await copyOptionalArtifact(
    options.afterDir,
    afterRecord?.paths?.dom,
    destDir,
    'after.dom.txt',
    relativeDestDir,
    afterRequired,
  )
  const beforeConsole = await copyOptionalArtifact(
    options.beforeDir,
    beforeRecord?.paths?.console,
    destDir,
    'before.console.json',
    relativeDestDir,
    beforeRequired,
  )
  const afterConsole = await copyOptionalArtifact(
    options.afterDir,
    afterRecord?.paths?.console,
    destDir,
    'after.console.json',
    relativeDestDir,
    afterRequired,
  )

  const paths: ComparisonCasePaths = {
    beforePng,
    afterPng,
    beforeDom,
    afterDom,
    beforeConsole,
    afterConsole,
  }

  const beforeConsoleEntries = beforeConsole
    ? await readConsoleEntries(path.join(options.outDir, beforeConsole))
    : []
  const afterConsoleEntries = afterConsole
    ? await readConsoleEntries(path.join(options.outDir, afterConsole))
    : []
  const consoleDiff = computeConsoleDiff(beforeConsoleEntries, afterConsoleEntries)

  const beforeDomText = beforeDom
    ? await fs.readFile(path.join(options.outDir, beforeDom), 'utf8')
    : ''
  const afterDomText = afterDom
    ? await fs.readFile(path.join(options.outDir, afterDom), 'utf8')
    : ''
  const domDiff = beforeDom && afterDom
    ? sameSnapshotFormat
      ? createUnifiedDiff(beforeDomText, afterDomText)
      : 'The accessibility snapshot formats differ. Capture both versions with the same walkthrough runner to compare them.'
    : ''

  if (!beforeRecord || !afterRecord || beforeRecord.status === 'error' || afterRecord.status === 'error') {
    const errorParts = [
      !beforeRecord ? 'Missing case in baseline manifest' : undefined,
      !afterRecord ? 'Missing case in candidate manifest' : undefined,
      beforeRecord?.status === 'error' ? `baseline: ${beforeRecord.errorMessage ?? 'capture error'}` : undefined,
      afterRecord?.status === 'error' ? `candidate: ${afterRecord.errorMessage ?? 'capture error'}` : undefined,
    ].filter((part): part is string => part !== undefined)

    const metrics: ComparisonCaseMetrics = {
      beforeWidth: null,
      beforeHeight: null,
      afterWidth: null,
      afterHeight: null,
      threshold: options.threshold,
      totalPixels: null,
      diffPixels: null,
      diffPercent: null,
      maxDelta: null,
      beforeErrors: consoleDiff.beforeErrors,
      afterErrors: consoleDiff.afterErrors,
      newErrorMessagesCount: consoleDiff.newErrorMessages.length,
    }

    return {
      caseEntry: {
        stepId: ref.stepId,
        title: ref.title,
        theme: ref.theme,
        viewport: ref.viewport,
        viewportSize: ref.viewportSize,
        status: 'error',
        errorMessage: errorParts.join('; '),
        paths,
        metrics,
      },
      newErrorMessages: consoleDiff.newErrorMessages,
      domDiff,
    }
  }

  if (beforeRecord.status === 'skipped' || afterRecord.status === 'skipped') {
    const reason = afterRecord.reason ?? beforeRecord.reason ?? 'Skipped'
    const metrics: ComparisonCaseMetrics = {
      beforeWidth: null,
      beforeHeight: null,
      afterWidth: null,
      afterHeight: null,
      threshold: options.threshold,
      totalPixels: null,
      diffPixels: null,
      diffPercent: null,
      maxDelta: null,
      beforeErrors: consoleDiff.beforeErrors,
      afterErrors: consoleDiff.afterErrors,
      newErrorMessagesCount: consoleDiff.newErrorMessages.length,
    }

    return {
      caseEntry: {
        stepId: ref.stepId,
        title: ref.title,
        theme: ref.theme,
        viewport: ref.viewport,
        viewportSize: ref.viewportSize,
        status: 'skipped',
        reason,
        paths,
        metrics,
      },
      newErrorMessages: consoleDiff.newErrorMessages,
      domDiff,
    }
  }

  const decodedBefore = await decodePng(path.join(options.outDir, beforePng!))
  const decodedAfter = await decodePng(path.join(options.outDir, afterPng!))

  if (decodedBefore.width !== decodedAfter.width || decodedBefore.height !== decodedAfter.height) {
    const metrics: ComparisonCaseMetrics = {
      beforeWidth: decodedBefore.width,
      beforeHeight: decodedBefore.height,
      afterWidth: decodedAfter.width,
      afterHeight: decodedAfter.height,
      threshold: options.threshold,
      totalPixels: null,
      diffPixels: null,
      diffPercent: null,
      maxDelta: null,
      beforeErrors: consoleDiff.beforeErrors,
      afterErrors: consoleDiff.afterErrors,
      newErrorMessagesCount: consoleDiff.newErrorMessages.length,
    }

    return {
      caseEntry: {
        stepId: ref.stepId,
        title: ref.title,
        theme: ref.theme,
        viewport: ref.viewport,
        viewportSize: ref.viewportSize,
        status: 'dimension_mismatch',
        paths,
        metrics,
      },
      newErrorMessages: consoleDiff.newErrorMessages,
      domDiff,
    }
  }

  const pixelDiff = comparePixels(decodedBefore, decodedAfter, options.threshold)
  const status = pixelDiff.diffPixels === 0 ? 'identical' : 'changed'
  const metrics: ComparisonCaseMetrics = {
    beforeWidth: decodedBefore.width,
    beforeHeight: decodedBefore.height,
    afterWidth: decodedAfter.width,
    afterHeight: decodedAfter.height,
    threshold: options.threshold,
    totalPixels: pixelDiff.totalPixels,
    diffPixels: pixelDiff.diffPixels,
    diffPercent: pixelDiff.diffPercent,
    maxDelta: pixelDiff.maxDelta,
    beforeErrors: consoleDiff.beforeErrors,
    afterErrors: consoleDiff.afterErrors,
    newErrorMessagesCount: consoleDiff.newErrorMessages.length,
  }

  return {
    caseEntry: {
      stepId: ref.stepId,
      title: ref.title,
      theme: ref.theme,
      viewport: ref.viewport,
      viewportSize: ref.viewportSize,
      status,
      paths,
      metrics,
    },
    newErrorMessages: consoleDiff.newErrorMessages,
    domDiff,
  }
}

function buildSummary(cases: ReadonlyArray<ComparisonCase>): ComparisonSummary {
  return {
    totalCases: cases.length,
    identical: cases.filter(c => c.status === 'identical').length,
    changed: cases.filter(c => c.status === 'changed').length,
    dimensionMismatches: cases.filter(c => c.status === 'dimension_mismatch').length,
    errors: cases.filter(c => c.status === 'error').length,
    skipped: cases.filter(c => c.status === 'skipped').length,
    newErrorMessages: cases.reduce((sum, c) => sum + c.metrics.newErrorMessagesCount, 0),
  }
}

export async function runWalkCompare(
  options: WalkCompareCliOptions,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<WalkCompareResult> {
  const startedAt = Temporal.Now.instant().toString()
  const beforeManifest = await readWalkthroughManifest(options.beforeDir)
  const afterManifest = await readWalkthroughManifest(options.afterDir)
  if (beforeManifest.action !== afterManifest.action) {
    throw new Error('The two captures must use the same pointer action')
  }

  const beforeMap = new Map(beforeManifest.records.map(r => [caseKey(r), r]))
  const afterMap = new Map(afterManifest.records.map(r => [caseKey(r), r]))

  const orderedKeys: string[] = []
  const seenKeys = new Set<string>()
  for (const r of afterManifest.records) {
    const key = caseKey(r)
    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      orderedKeys.push(key)
    }
  }
  for (const r of beforeManifest.records) {
    const key = caseKey(r)
    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      orderedKeys.push(key)
    }
  }

  await fs.mkdir(options.outDir, { recursive: true })

  const details: CaseReportDetail[] = []
  for (const key of orderedKeys) {
    const detail = await compareSingleCase(
      beforeMap.get(key),
      afterMap.get(key),
      options,
      beforeManifest.snapshotFormat === afterManifest.snapshotFormat,
    )
    details.push(detail)
  }

  const finishedAt = Temporal.Now.instant().toString()
  const cases = details.map(d => d.caseEntry)
  const runId = startedAt.replace(/[:.]/g, '-')

  const manifest: ComparisonManifest = {
    schemaVersion: '1.0.0',
    runId,
    repo: options.repo,
    pluginId: options.pluginId,
    obsidian: {
      appVersion: options.obsidianVersion,
      installerVersion: options.installerVersion,
    },
    baseline: {
      label: options.beforeLabel,
      sourcePath: options.beforeDir,
    },
    candidate: {
      label: options.afterLabel,
      sourcePath: options.afterDir,
    },
    environment: {
      seed: afterManifest.seed,
      compositor: env.WALKTHROUGH_COMPOSITOR ?? 'weston-headless-pixman',
      screen: env.WALKTHROUGH_SCREEN ?? '2560x1440',
      sandboxImage: env.WALKTHROUGH_SANDBOX_IMAGE ?? 'routine-flow-e2e:local',
      startedAt,
      finishedAt,
    },
    summary: buildSummary(cases),
    cases,
  }

  const reportMarkdown = renderReportMarkdown(manifest, details)
  const reportHtml = renderReportHtml(manifest, details)

  await fs.writeFile(path.join(options.outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  await fs.writeFile(path.join(options.outDir, 'report.md'), reportMarkdown, 'utf8')
  await fs.writeFile(path.join(options.outDir, 'report.html'), reportHtml, 'utf8')

  return { manifest, reportMarkdown, reportHtml }
}

async function main(): Promise<void> {
  const options = parseWalkCompareArgs(process.argv.slice(2), process.cwd(), false)
  const result = await runWalkCompare(options)
  if (result.manifest.summary.errors > 0) {
    process.stderr.write(`Comparison completed with ${result.manifest.summary.errors} capture error(s)\n`)
    process.exitCode = 1
  }
}

if (import.meta.main) {
  main().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err)
    process.stderr.write(`${message}\n`)
    process.exitCode = 1
  })
}
