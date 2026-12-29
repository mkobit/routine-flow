import { Temporal } from 'temporal-polyfill'
import { Version } from 'release-please/build/src/version'
import type { VersioningStrategy, VersionUpdater } from 'release-please/build/src/versioning-strategy'

export interface CalverVersioningStrategyOptions {
  readonly prerelease?: boolean
  /** The time of the release. The default is the current time. */
  readonly now?: Temporal.Instant
}

function nextBetaNumber(preRelease: string | undefined): number {
  const match = /^beta\.(\d+)$/.exec(preRelease ?? '')
  return match === null ? 1 : Number(match[1]) + 1
}

/**
 * Creates a Release Please versioning strategy for UTC CalVer: `YYYY.M.D`, or `YYYY.M.D-beta.N` for prereleases.
 *
 * Release Please applies a `Release-As` trailer before it calls the strategy.
 */
export function createCalverVersioningStrategy(
  options: CalverVersioningStrategyOptions = {},
): VersioningStrategy {
  const bump = (current: Version): Version => {
    const { year, month, day } = (options.now ?? Temporal.Now.instant()).toZonedDateTimeISO('UTC')
    if (!options.prerelease) {
      return new Version(year, month, day)
    }
    const sameDay = current.major === year && current.minor === month && current.patch === day
    const beta = sameDay ? nextBetaNumber(current.preRelease) : 1
    return new Version(year, month, day, `beta.${beta}`)
  }

  return {
    bump,
    determineReleaseType: (): VersionUpdater => ({ bump }),
  }
}
