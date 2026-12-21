import { afterAll, beforeAll, test } from 'bun:test'
import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { evaluateObsidian, waitFor } from '../helpers/native-walkthrough'
import { rebuildGeneratedVault, stripGitignoredVaultState } from '../vault'
import { launchNativeObsidian, type NativeObsidian } from './native-obsidian'

export function nativeTest() {
  let templateVault: string | undefined

  beforeAll(async () => {
    templateVault = await fs.mkdtemp(path.join(tmpdir(), 'routine-flow-native-e2e-'))
    await fs.cp(path.resolve(import.meta.dirname, '../../routine-flow-example-vault'), templateVault, { recursive: true })
    await stripGitignoredVaultState(templateVault)
    const errors = await rebuildGeneratedVault(templateVault)
    if (errors.length > 0) {
      throw new AggregateError(errors, 'Failed to prepare the test vault')
    }
  }, 60_000)

  afterAll(async () => {
    if (templateVault !== undefined) {
      await fs.rm(templateVault, { recursive: true, force: true })
    }
  })

  return (name: string, run: (session: NativeObsidian) => Promise<void>) => {
    test(name, async () => {
      if (templateVault === undefined) {
        throw new Error('The native test vault is not ready')
      }
      const session = await launchNativeObsidian(templateVault)
      try {
        await waitFor(() => evaluateObsidian(session.client, app =>
          app.vault.getMarkdownFiles().every(file => app.metadataCache.getFileCache(file) !== null)), 30_000)
        await run(session)
      }
      finally {
        await session.close()
      }
    }, 60_000)
  }
}
