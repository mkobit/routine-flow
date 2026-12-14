#!/usr/bin/env bun
import { spawn } from 'node:child_process'
import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { DEFAULT_VAULT_SEED } from '../e2e/vault/seed'
import {
  parseWalkthroughArgs,
  serializeWalkthroughOptionsToEnv,
} from '../e2e/walkthrough-options'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')

async function assertPluginDir(pluginDir: string): Promise<void> {
  const required = ['main.js', 'manifest.json']
  for (const filename of required) {
    const filePath = path.join(pluginDir, filename)
    try {
      await fs.access(filePath)
    }
    catch {
      throw new Error(`Plugin directory "${pluginDir}" is missing required file "${filename}"`)
    }
  }
}

async function main(): Promise<void> {
  const options = parseWalkthroughArgs(process.argv.slice(2), process.cwd(), false)
  await assertPluginDir(options.pluginDir)

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    ...serializeWalkthroughOptionsToEnv(options),
    VAULT_SEED: process.env.VAULT_SEED ?? String(DEFAULT_VAULT_SEED),
  }

  const exitCode = await new Promise<number>((resolve, reject) => {
    const proc = spawn(
      'bun',
      ['x', 'playwright', 'test', '--config=e2e/walkthrough.playwright.config.ts'],
      { cwd: ROOT_DIR, env, stdio: 'inherit' },
    )
    proc.on('error', reject)
    proc.on('close', code => resolve(code ?? 1))
  })

  if (exitCode !== 0) {
    process.exitCode = exitCode
  }
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err)
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
})
