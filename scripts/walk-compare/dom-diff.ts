interface DiffOp {
  readonly kind: 'equal' | 'delete' | 'insert'
  readonly line: string
  readonly beforeLine: number
  readonly afterLine: number
}

const CONTEXT_LINES = 3

function splitLines(text: string): ReadonlyArray<string> {
  if (text.length === 0) {
    return []
  }
  const normalized = text.replace(/\r\n/g, '\n')
  const trimmed = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized
  return trimmed.split('\n')
}

function reverseIndices(length: number): ReadonlyArray<number> {
  return Array.from({ length }, (_, idx) => length - 1 - idx)
}

function computeLcsOps(beforeLines: ReadonlyArray<string>, afterLines: ReadonlyArray<string>): ReadonlyArray<DiffOp> {
  const m = beforeLines.length
  const n = afterLines.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => 0))
  const iIndices = reverseIndices(m)
  const jIndices = reverseIndices(n)

  for (const i of iIndices) {
    for (const j of jIndices) {
      const row = dp[i]
      const nextRow = dp[i + 1]
      if (!row || !nextRow) {
        continue
      }
      if (beforeLines[i] === afterLines[j]) {
        row[j] = 1 + (nextRow[j + 1] ?? 0)
      }
      else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0)
      }
    }
  }

  const ops: DiffOp[] = []
  const cursor = { i: 0, j: 0 }
  while (cursor.i < m && cursor.j < n) {
    const bLine = beforeLines[cursor.i] ?? ''
    const aLine = afterLines[cursor.j] ?? ''
    if (bLine === aLine) {
      ops.push({ kind: 'equal', line: bLine, beforeLine: cursor.i + 1, afterLine: cursor.j + 1 })
      cursor.i += 1
      cursor.j += 1
    }
    else if ((dp[cursor.i + 1]?.[cursor.j] ?? 0) >= (dp[cursor.i]?.[cursor.j + 1] ?? 0)) {
      ops.push({ kind: 'delete', line: bLine, beforeLine: cursor.i + 1, afterLine: cursor.j + 1 })
      cursor.i += 1
    }
    else {
      ops.push({ kind: 'insert', line: aLine, beforeLine: cursor.i + 1, afterLine: cursor.j + 1 })
      cursor.j += 1
    }
  }
  while (cursor.i < m) {
    ops.push({
      kind: 'delete',
      line: beforeLines[cursor.i] ?? '',
      beforeLine: cursor.i + 1,
      afterLine: cursor.j + 1,
    })
    cursor.i += 1
  }
  while (cursor.j < n) {
    ops.push({
      kind: 'insert',
      line: afterLines[cursor.j] ?? '',
      beforeLine: cursor.i + 1,
      afterLine: cursor.j + 1,
    })
    cursor.j += 1
  }
  return ops
}

interface HunkRange {
  readonly start: number
  readonly end: number
}

function buildHunkRanges(ops: ReadonlyArray<DiffOp>): ReadonlyArray<HunkRange> {
  const changeIndices = ops
    .map((op, idx) => (op.kind === 'equal' ? -1 : idx))
    .filter(idx => idx >= 0)

  if (changeIndices.length === 0) {
    return []
  }

  const ranges: HunkRange[] = []
  for (const idx of changeIndices) {
    const start = Math.max(0, idx - CONTEXT_LINES)
    const end = Math.min(ops.length - 1, idx + CONTEXT_LINES)
    const prev = ranges.at(-1)
    if (prev && start <= prev.end + 1) {
      ranges[ranges.length - 1] = { start: prev.start, end: Math.max(prev.end, end) }
    }
    else {
      ranges.push({ start, end })
    }
  }
  return ranges
}

function formatHunk(ops: ReadonlyArray<DiffOp>, range: HunkRange): string {
  const slice = ops.slice(range.start, range.end + 1)
  const first = slice[0]
  if (!first) {
    return ''
  }
  const beforeCount = slice.filter(op => op.kind === 'equal' || op.kind === 'delete').length
  const afterCount = slice.filter(op => op.kind === 'equal' || op.kind === 'insert').length
  const header = `@@ -${first.beforeLine},${beforeCount} +${first.afterLine},${afterCount} @@`
  const body = slice.map((op) => {
    if (op.kind === 'delete') {
      return `-${op.line}`
    }
    if (op.kind === 'insert') {
      return `+${op.line}`
    }
    return ` ${op.line}`
  })
  return [header, ...body].join('\n')
}

export function createUnifiedDiff(
  beforeText: string,
  afterText: string,
  beforeLabel: string = 'before.dom.txt',
  afterLabel: string = 'after.dom.txt',
): string {
  if (beforeText === afterText) {
    return ''
  }
  const beforeLines = splitLines(beforeText)
  const afterLines = splitLines(afterText)
  const ops = computeLcsOps(beforeLines, afterLines)
  const ranges = buildHunkRanges(ops)
  if (ranges.length === 0) {
    return ''
  }

  const hunks = ranges.map(range => formatHunk(ops, range))
  return [`--- ${beforeLabel}`, `+++ ${afterLabel}`, ...hunks].join('\n')
}
