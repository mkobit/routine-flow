#!/usr/bin/env bun
// Usage: bun scripts/release/run-release-please.ts
// Runs Release Please with the CalVer versioning strategy. This writes to GitHub.

import * as fs from 'node:fs/promises'
import { GitHub, Manifest, registerVersioningStrategy } from 'release-please'
import { createCalverVersioningStrategy } from './calver-versioning-strategy'

const TARGET_BRANCH = 'main'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

async function main(): Promise<void> {
  const [owner, repo] = requireEnv('GITHUB_REPOSITORY').split('/')
  if (!owner || !repo) {
    throw new Error('GITHUB_REPOSITORY must have the form owner/repo')
  }
  const token = requireEnv('RELEASE_PLEASE_TOKEN')
  const outputPath = requireEnv('GITHUB_OUTPUT')

  registerVersioningStrategy('calver', ({ prerelease }) => createCalverVersioningStrategy({ prerelease }))

  const github = await GitHub.create({ owner, repo, token, defaultBranch: TARGET_BRANCH })
  const manifest = await Manifest.fromManifest(github, TARGET_BRANCH)

  const releases = await manifest.createReleases()
  const release = releases.find(candidate => candidate !== undefined)
  await manifest.createPullRequests()

  await fs.appendFile(
    outputPath,
    `release_created=${release !== undefined}\ntag_name=${release?.tagName ?? ''}\n`,
    'utf8',
  )
}

if (import.meta.main) {
  void main()
}
