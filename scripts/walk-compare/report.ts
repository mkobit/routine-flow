import type { CaseReportDetail, ComparisonManifest } from './types'

export function sortReportDetails(details: ReadonlyArray<CaseReportDetail>): ReadonlyArray<CaseReportDetail> {
  return details.toSorted((a, b) => {
    const newErrDiff = b.caseEntry.metrics.newErrorMessagesCount - a.caseEntry.metrics.newErrorMessagesCount
    if (newErrDiff !== 0) {
      return newErrDiff
    }
    const afterErrDiff = b.caseEntry.metrics.afterErrors - a.caseEntry.metrics.afterErrors
    if (afterErrDiff !== 0) {
      return afterErrDiff
    }
    const diffPctDiff = (b.caseEntry.metrics.diffPercent ?? -1) - (a.caseEntry.metrics.diffPercent ?? -1)
    if (diffPctDiff !== 0) {
      return diffPctDiff
    }
    const stepCmp = a.caseEntry.stepId.localeCompare(b.caseEntry.stepId)
    if (stepCmp !== 0) {
      return stepCmp
    }
    const themeCmp = a.caseEntry.theme.localeCompare(b.caseEntry.theme)
    if (themeCmp !== 0) {
      return themeCmp
    }
    return a.caseEntry.viewport.localeCompare(b.caseEntry.viewport)
  })
}

function formatDiffPercent(value: number | null): string {
  return value === null ? 'n/a' : `${value.toFixed(4)}%`
}

function formatNumberOrNa(value: number | null): string {
  return value === null ? 'n/a' : String(value)
}

export function renderReportMarkdown(
  manifest: ComparisonManifest,
  details: ReadonlyArray<CaseReportDetail>,
): string {
  const sorted = sortReportDetails(details)
  const nonIdentical = sorted.filter(d => d.caseEntry.status !== 'identical')
  const actionable = sorted.filter(
    d => d.caseEntry.status === 'changed'
      || d.caseEntry.status === 'dimension_mismatch'
      || d.caseEntry.status === 'error',
  )

  const lines: string[] = [
    `# Walkthrough comparison report`,
    '',
    `- **Baseline**: \`${manifest.baseline.label}\` (\`${manifest.baseline.sourcePath}\`)`,
    `- **Candidate**: \`${manifest.candidate.label}\` (\`${manifest.candidate.sourcePath}\`)`,
    `- **Obsidian**: \`${manifest.obsidian.appVersion}\` (installer \`${manifest.obsidian.installerVersion}\`)`,
    `- **VAULT_SEED**: \`${manifest.environment.seed}\``,
    `- **Run ID**: \`${manifest.runId}\``,
    '',
    '## Summary',
    '',
    '| Metric | Count |',
    '| :--- | ---: |',
    `| totalCases | ${manifest.summary.totalCases} |`,
    `| identical | ${manifest.summary.identical} |`,
    `| changed | ${manifest.summary.changed} |`,
    `| dimensionMismatches | ${manifest.summary.dimensionMismatches} |`,
    `| errors | ${manifest.summary.errors} |`,
    `| skipped | ${manifest.summary.skipped} |`,
    `| newErrorMessages | ${manifest.summary.newErrorMessages} |`,
    '',
  ]

  if (nonIdentical.length === 0) {
    lines.push('All cases are identical.', '')
    return lines.join('\n')
  }

  lines.push(
    '## Priority table (non-identical cases)',
    '',
    '| Step | Target | Status | New errors | After errors | Diff % | Max delta |',
    '| :--- | :--- | :--- | ---: | ---: | ---: | ---: |',
  )

  for (const detail of nonIdentical) {
    const c = detail.caseEntry
    const target = `${c.theme}-${c.viewport}`
    lines.push(
      `| \`${c.stepId}\` | \`${target}\` | \`${c.status}\` | ${c.metrics.newErrorMessagesCount} | ${c.metrics.afterErrors} | ${formatDiffPercent(c.metrics.diffPercent)} | ${formatNumberOrNa(c.metrics.maxDelta)} |`,
    )
  }

  lines.push('')

  for (const detail of actionable) {
    const c = detail.caseEntry
    const target = `${c.theme}-${c.viewport}`
    lines.push(
      `## ${c.stepId} (${target}) — ${c.title}`,
      '',
      `- **Status**: \`${c.status}\``,
      `- **Diff**: ${formatDiffPercent(c.metrics.diffPercent)} (${formatNumberOrNa(c.metrics.diffPixels)} / ${formatNumberOrNa(c.metrics.totalPixels)} px, maxDelta=${formatNumberOrNa(c.metrics.maxDelta)})`,
      `- **Dimensions**: before=${formatNumberOrNa(c.metrics.beforeWidth)}x${formatNumberOrNa(c.metrics.beforeHeight)}, after=${formatNumberOrNa(c.metrics.afterWidth)}x${formatNumberOrNa(c.metrics.afterHeight)}`,
      `- **Console errors**: before=${c.metrics.beforeErrors}, after=${c.metrics.afterErrors}, new=${c.metrics.newErrorMessagesCount}`,
    )
    if (c.errorMessage) {
      lines.push(`- **Capture error**: ${c.errorMessage}`)
    }
    if (c.paths.beforePng || c.paths.afterPng) {
      lines.push(
        `- **Images**: before=${c.paths.beforePng ? `\`${c.paths.beforePng}\`` : 'none'}, after=${c.paths.afterPng ? `\`${c.paths.afterPng}\`` : 'none'}`,
      )
    }

    if (detail.newErrorMessages.length > 0) {
      lines.push('', '### New console/page errors', '', '```text', ...detail.newErrorMessages, '```')
    }

    if (detail.domDiff.length > 0) {
      lines.push('', '### DOM diff', '', '```diff', detail.domDiff, '```')
    }

    lines.push('')
  }

  return lines.join('\n')
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderHtmlCaseCard(detail: CaseReportDetail): string {
  const c = detail.caseEntry
  const target = `${c.theme}-${c.viewport}`
  const beforeImg = c.paths.beforePng
    ? `<figure><figcaption>Before</figcaption><img data-role="before" src="${escapeHtml(c.paths.beforePng)}" alt="Before ${escapeHtml(c.stepId)}"></figure>`
    : '<p>No before image</p>'
  const afterImg = c.paths.afterPng
    ? `<figure><figcaption>After</figcaption><img data-role="after" src="${escapeHtml(c.paths.afterPng)}" alt="After ${escapeHtml(c.stepId)}"></figure>`
    : '<p>No after image</p>'
  const toggleBtn = c.paths.beforePng && c.paths.afterPng
    ? '<button type="button" data-action="diff">Toggle pixel diff</button> <label>Overlay <input type="range" min="0" max="100" value="50" data-action="opacity"></label><canvas hidden></canvas>'
    : ''
  const errorsHtml = detail.newErrorMessages.length > 0
    ? `<pre class="err">${escapeHtml(detail.newErrorMessages.join('\n'))}</pre>`
    : ''
  const domHtml = detail.domDiff.length > 0
    ? `<details><summary>DOM diff</summary><pre>${escapeHtml(detail.domDiff)}</pre></details>`
    : ''
  const captureErr = c.errorMessage ? `<p class="err">${escapeHtml(c.errorMessage)}</p>` : ''

  return `<section class="case" data-status="${escapeHtml(c.status)}"><h3>${escapeHtml(c.stepId)} (${escapeHtml(target)}) — ${escapeHtml(c.title)}</h3><p>Status: <b>${escapeHtml(c.status)}</b> | diffPercent: <b>${escapeHtml(formatDiffPercent(c.metrics.diffPercent))}</b> | maxDelta: <b>${escapeHtml(formatNumberOrNa(c.metrics.maxDelta))}</b> | newErrors: <b>${c.metrics.newErrorMessagesCount}</b></p>${captureErr}${toggleBtn}<div class="imgs">${beforeImg}${afterImg}</div>${errorsHtml}${domHtml}</section>`
}

export function renderReportHtml(
  manifest: ComparisonManifest,
  details: ReadonlyArray<CaseReportDetail>,
): string {
  const sorted = sortReportDetails(details)
  const casesHtml = sorted.map(renderHtmlCaseCard).join('\n')

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>Walkthrough comparison — ${escapeHtml(manifest.baseline.label)} vs ${escapeHtml(manifest.candidate.label)}</title>`,
    '<style>',
    'body{font-family:system-ui,sans-serif;margin:1.5rem;background:#111;color:#eee}a{color:#7cf}',
    '.case{border:1px solid #333;border-radius:6px;padding:1rem;margin:1rem 0;background:#1a1a1a}',
    '.imgs{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1rem;margin-top:.5rem}',
    'figure{margin:0}img,canvas{max-width:100%;border:1px solid #333;background:#000}',
    'pre{overflow:auto;background:#0b0b0b;padding:.5rem;border-radius:4px}.err{color:#f88}',
    '</style>',
    '</head>',
    '<body>',
    `<h1>Walkthrough comparison: ${escapeHtml(manifest.baseline.label)} vs ${escapeHtml(manifest.candidate.label)}</h1>`,
    `<p>Total: ${manifest.summary.totalCases} | Identical: ${manifest.summary.identical} | Changed: ${manifest.summary.changed} | Dim mismatch: ${manifest.summary.dimensionMismatches} | Errors: ${manifest.summary.errors} | Skipped: ${manifest.summary.skipped} | New errors: ${manifest.summary.newErrorMessages}</p>`,
    casesHtml,
    '<script>',
    'document.querySelectorAll("[data-action=diff]").forEach(btn=>{btn.onclick=()=>{const s=btn.closest(".case"),b=s.querySelector("[data-role=before]"),a=s.querySelector("[data-role=after]"),c=s.querySelector("canvas");if(!c.hidden){c.hidden=true;return}c.width=a.naturalWidth;c.height=a.naturalHeight;const x=c.getContext("2d");x.drawImage(b,0,0);const d1=x.getImageData(0,0,c.width,c.height);x.drawImage(a,0,0);const d2=x.getImageData(0,0,c.width,c.height);for(let i=0;i<d1.data.length;i+=4){const d=Math.max(Math.abs(d1.data[i]-d2.data[i]),Math.abs(d1.data[i+1]-d2.data[i+1]),Math.abs(d1.data[i+2]-d2.data[i+2]));d2.data[i]=d>0?255:d2.data[i]/3;d2.data[i+1]=d>0?0:d2.data[i+1]/3;d2.data[i+2]=d>0?128:d2.data[i+2]/3;d2.data[i+3]=255}x.putImageData(d2,0,0);c.hidden=false}});',
    'document.querySelectorAll("[data-action=opacity]").forEach(inp=>{inp.oninput=()=>{const s=inp.closest(".case"),a=s.querySelector("[data-role=after]");if(a)a.style.opacity=String(Number(inp.value)/100)}});',
    '</script>',
    '</body>',
    '</html>',
  ].join('\n')
}
