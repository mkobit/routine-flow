import * as fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import * as path from 'node:path'
import { rebuildGeneratedVault, resolveVaultSeed, stripGitignoredVaultState } from './vault'

const ROOT_DIR = path.resolve(import.meta.dirname, '..')
const VAULT_PATH = path.join(ROOT_DIR, 'routine-flow-example-vault')

/** Prepares a deterministic temporary vault for walkthrough capture without rebuilding ROOT_DIR. */
export default async function walkthroughGlobalSetup(): Promise<() => Promise<void>> {
  const seed = resolveVaultSeed()
  const vaultPath = await fs.mkdtemp(path.join(tmpdir(), 'routine-flow-walkthrough-'))
  const cleanup = () => fs.rm(vaultPath, { recursive: true, force: true })

  try {
    await fs.cp(VAULT_PATH, vaultPath, { recursive: true })
    await stripGitignoredVaultState(vaultPath)
    const errors = await rebuildGeneratedVault(vaultPath, seed)
    if (errors.length > 0) {
      throw new AggregateError(errors, `Failed to write ${errors.length} generated vault note(s)`)
    }
    // eslint-disable-next-line functional/immutable-data -- Playwright passes setup environment variables to workers.
    process.env.ROUTINE_FLOW_E2E_VAULT = vaultPath
    process.stdout.write(`Prepared walkthrough vault in ${vaultPath} (seed=${seed})\n`)
    return cleanup
  }
  catch (error) {
    await cleanup()
    throw error
  }
}
