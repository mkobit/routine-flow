export type ComparisonStatus =
  | 'identical'
  | 'changed'
  | 'dimension_mismatch'
  | 'error'
  | 'skipped'

export interface ComparisonCasePaths {
  readonly beforePng: string | null
  readonly afterPng: string | null
  readonly beforeDom: string | null
  readonly afterDom: string | null
  readonly beforeConsole: string | null
  readonly afterConsole: string | null
}

export interface ComparisonCaseMetrics {
  readonly beforeWidth: number | null
  readonly beforeHeight: number | null
  readonly afterWidth: number | null
  readonly afterHeight: number | null
  readonly threshold: number
  readonly totalPixels: number | null
  readonly diffPixels: number | null
  readonly diffPercent: number | null
  readonly maxDelta: number | null
  readonly beforeErrors: number
  readonly afterErrors: number
  readonly newErrorMessagesCount: number
}

export interface ComparisonCase {
  readonly stepId: string
  readonly title: string
  readonly theme: string
  readonly viewport: string
  readonly viewportSize: { readonly width: number, readonly height: number }
  readonly status: ComparisonStatus
  readonly reason?: string
  readonly errorMessage?: string
  readonly paths: ComparisonCasePaths
  readonly metrics: ComparisonCaseMetrics
}

export interface ComparisonSummary {
  readonly totalCases: number
  readonly identical: number
  readonly changed: number
  readonly dimensionMismatches: number
  readonly errors: number
  readonly skipped: number
  readonly newErrorMessages: number
}

export interface ComparisonManifest {
  readonly schemaVersion: '1.0.0'
  readonly runId: string
  readonly repo: string
  readonly pluginId: string
  readonly obsidian: {
    readonly appVersion: string
    readonly installerVersion: string
  }
  readonly baseline: {
    readonly label: string
    readonly sourcePath: string
  }
  readonly candidate: {
    readonly label: string
    readonly sourcePath: string
  }
  readonly environment: {
    readonly seed: number
    readonly compositor: string
    readonly screen: string
    readonly sandboxImage: string
    readonly startedAt: string
    readonly finishedAt: string
  }
  readonly summary: ComparisonSummary
  readonly cases: ReadonlyArray<ComparisonCase>
}

export interface CaseReportDetail {
  readonly caseEntry: ComparisonCase
  readonly newErrorMessages: ReadonlyArray<string>
  readonly domDiff: string
}
