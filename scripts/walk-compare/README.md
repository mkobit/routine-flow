# Walk-compare helpers

Pure comparison, diffing, and report-rendering modules used by [../walk-compare.ts](../walk-compare.ts).

## Interface

- [types.ts](types.ts): Shared manifest and report types exporting [types.ts:ComparisonStatus](types.ts), [types.ts:ComparisonCasePaths](types.ts), [types.ts:ComparisonCaseMetrics](types.ts), [types.ts:ComparisonCase](types.ts), [types.ts:ComparisonSummary](types.ts), [types.ts:ComparisonManifest](types.ts), and [types.ts:CaseReportDetail](types.ts).
- [png.ts](png.ts): PNG decoding and pixel comparison exporting [png.ts:DecodedPng](png.ts), [png.ts:CompareResult](png.ts), [png.ts:decodePng](png.ts), and [png.ts:comparePixels](png.ts).
- [dom-diff.ts](dom-diff.ts): Unified text diff generator exporting [dom-diff.ts:createUnifiedDiff](dom-diff.ts).
- [report.ts](report.ts): Report sorting and formatters exporting [report.ts:sortReportDetails](report.ts), [report.ts:renderReportMarkdown](report.ts), and [report.ts:renderReportHtml](report.ts).

## Invariants

- [png.ts:decodePng](png.ts) validates the PNG signature, `IHDR`, `IDAT`, and `IEND` chunks, and rejects non-8-bit, interlaced, or non-truecolor (`colorType` other than 2 or 6) images.
- [png.ts:comparePixels](png.ts) requires identical dimensions between `a` and `b` and counts pixels whose maximum per-channel delta exceeds `threshold`.
- [dom-diff.ts:createUnifiedDiff](dom-diff.ts) normalizes CRLF line endings, returns an empty string when inputs match, and groups hunks with 3 lines of context.
- [report.ts:sortReportDetails](report.ts) sorts cases deterministically by `newErrorMessagesCount`, `afterErrors`, and `diffPercent` descending, then `stepId`, `theme`, and `viewport` ascending.

## Side Effects

- [png.ts:decodePng](png.ts) reads the target PNG file from disk via `fs.readFile`.
- [png.ts:comparePixels](png.ts), [dom-diff.ts:createUnifiedDiff](dom-diff.ts), [report.ts:sortReportDetails](report.ts), [report.ts:renderReportMarkdown](report.ts), and [report.ts:renderReportHtml](report.ts) are pure in-memory transformations with no filesystem or network side effects.
