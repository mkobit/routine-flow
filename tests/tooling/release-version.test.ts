import { spawnSync } from 'node:child_process'
import * as path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { GitHub } from 'release-please'
import { parseConventionalCommits } from 'release-please/build/src/commit'
import { Simple } from 'release-please/build/src/strategies/simple'
import { TagName } from 'release-please/build/src/util/tag-name'
import { Version } from 'release-please/build/src/version'
import { Temporal } from 'temporal-polyfill'
import { createCalverVersioningStrategy } from '../../scripts/release/calver-versioning-strategy'

const VALIDATE_SCRIPT = path.resolve(import.meta.dir, '../../scripts/release/validate-calver.sh')

interface ReleaseCase {
  readonly current: string
  readonly now: string
  readonly prerelease: boolean
}

function nextVersion({ current, now, prerelease }: ReleaseCase): string {
  const strategy = createCalverVersioningStrategy({ prerelease, now: Temporal.Instant.from(now) })
  return strategy.bump(Version.parse(current), []).toString()
}

/** Builds a release PR through Release Please, without network requests. */
async function releasePullRequestVersion(message: string): Promise<string | undefined> {
  const github = await GitHub.create({ owner: 'owner', repo: 'repo', defaultBranch: 'main' })
  const strategy = new Simple({
    github,
    targetBranch: 'main',
    versioningStrategy: createCalverVersioningStrategy({
      prerelease: true,
      now: Temporal.Instant.from('2026-12-29T12:00:00Z'),
    }),
  })
  const pullRequest = await strategy.buildReleasePullRequest(
    parseConventionalCommits([{ sha: 'abc1234', message }]),
    { tag: new TagName(Version.parse('0.1.0')), sha: 'def5678', notes: '' },
  )
  return pullRequest?.version?.toString()
}

describe('CalVer release versions', () => {
  it.each([
    ['changes from SemVer to CalVer', '0.1.0', '2026-12-29T12:00:00Z', '2026.12.29-beta.1'],
    ['does not pad the month or day', '2026.12.29-beta.3', '2027-01-05T12:00:00Z', '2027.1.5-beta.1'],
    ['increments a second release on one day', '2026.12.29-beta.1', '2026-12-29T18:00:00Z', '2026.12.29-beta.2'],
    ['increments past one digit', '2026.12.29-beta.9', '2026-12-29T18:00:00Z', '2026.12.29-beta.10'],
    ['stays on the UTC day until midnight', '2026.12.31-beta.1', '2026-12-31T23:59:59Z', '2026.12.31-beta.2'],
    ['starts a new UTC day at midnight', '2026.12.31-beta.1', '2027-01-01T00:00:00Z', '2027.1.1-beta.1'],
    ['uses the UTC date, not the local date', '2026.12.29-beta.1', '2026-12-29T19:00:00-06:00', '2026.12.30-beta.1'],
  ])('%s in prerelease mode', (_name, current, now, expected) => {
    expect(nextVersion({ current, now, prerelease: true })).toBe(expected)
  })

  it.each([
    ['after a beta on an earlier day', '2026.12.29-beta.3', '2027-01-05T12:00:00Z', '2027.1.5'],
    ['after a beta on the same day', '2027.1.5-beta.1', '2027-01-05T12:00:00Z', '2027.1.5'],
  ])('has no suffix in stable mode %s', (_name, current, now, expected) => {
    expect(nextVersion({ current, now, prerelease: false })).toBe(expected)
  })

  it('calculates the release PR version without a Release-As trailer', async () => {
    expect(await releasePullRequestVersion('feat: add a timer')).toBe('2026.12.29-beta.1')
  })

  it('uses a Release-As trailer as an override', async () => {
    expect(await releasePullRequestVersion('feat: add a timer\n\nRelease-As: 2027.1.5')).toBe('2027.1.5')
  })
})

describe('validate-calver.sh', () => {
  function isAccepted(version: string): boolean {
    return spawnSync('bash', [VALIDATE_SCRIPT, version]).status === 0
  }

  it.each(['2026.12.29', '2027.1.5', '2028.2.29', '2026.12.29-beta.1', '2027.1.5-beta.10'])('accepts %s', (version) => {
    expect(isAccepted(version)).toBe(true)
  })

  it.each([
    '0.1.0',
    '1.2.3-beta.1',
    'v2026.12.29',
    '2026.01.5',
    '2026.1.05-beta.1',
    '2026.2.29',
    '2026.13.1-beta.1',
    '2026.12.29-beta',
    '2026.12.29-beta.0',
    '2026.12.29-beta.01',
    '2026.12.29-rc.1',
    '2026.12.29-beta.1.2',
  ])('rejects %s', (version) => {
    expect(isAccepted(version)).toBe(false)
  })
})
