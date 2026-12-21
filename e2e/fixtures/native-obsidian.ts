import * as fs from 'node:fs/promises'
import * as net from 'node:net'
import * as path from 'node:path'
import type { ChildProcess } from 'node:child_process'
import ObsidianLauncher from 'obsidian-launcher'
import { connectCdp, type CdpClient } from '../cdp/client'
import { terminateProcess } from './process-lifecycle'
import { applyViewMode, type ViewMode } from '../../scripts/appearance'
import version from '../obsidian-version.json' with { type: 'json' }

const root = path.resolve(import.meta.dirname, '../..')

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close((error) => {
        if (error) {
          reject(error)
        }
        else if (address && typeof address !== 'string') {
          resolve(address.port)
        }
        else {
          reject(new Error('No port available'))
        }
      })
    })
  })
}

export interface NativeObsidian {
  readonly client: CdpClient
  readonly port: number
  readonly vaultPath: string
  readonly close: () => Promise<void>
}

/** Launch an isolated copy of a prepared vault. Always call close after use. */
export async function launchNativeObsidian(
  templateVault: string,
  options: { readonly theme?: ViewMode, readonly pluginDir?: string, readonly pidFile?: string } = {},
): Promise<NativeObsidian> {
  const port = await freePort()
  const launcher = new ObsidianLauncher({ cacheDir: process.env.OBSIDIAN_CACHE_DIR || path.join(root, '.obsidian-cache') })
  const vaultPath = await launcher.setupVault({ vault: templateVault, copy: true })
  let proc: ChildProcess | undefined
  let configDir: string | undefined
  let client: CdpClient | undefined
  const close = async (): Promise<void> => {
    try {
      if (proc && proc.exitCode === null && proc.signalCode === null && client) {
        await Promise.race([
          client.send('Browser.close').catch(() => undefined),
          Bun.sleep(2000),
        ])
        if (proc.exitCode === null && proc.signalCode === null) {
          await new Promise<void>((resolve) => {
            const onExit = () => {
              clearTimeout(timer)
              resolve()
            }
            const timer = setTimeout(() => {
              proc?.off('exit', onExit)
              resolve()
            }, 2000)
            proc?.once('exit', onExit)
          })
        }
      }
      await client?.close()
    }
    finally {
      try {
        if (proc) {
          await terminateProcess(proc)
        }
      }
      finally {
        await Promise.all([fs.rm(vaultPath, { recursive: true, force: true }), ...(configDir ? [fs.rm(configDir, { recursive: true, force: true })] : [])])
      }
    }
  }
  try {
    if (options.theme) {
      await applyViewMode(vaultPath, options.theme)
    }
    const launched = await launcher.launch({
      appVersion: version.appVersion,
      installerVersion: version.installerVersion,
      vault: vaultPath,
      copy: false,
      plugins: [options.pluginDir ?? root],
      args: [`--remote-debugging-port=${port}`, '--disable-gpu', '--disable-gpu-compositing', '--disable-software-rasterizer', '--disable-gpu-sandbox'],
      spawnOptions: { stdio: 'pipe', detached: true },
    })
    proc = launched.proc
    configDir = launched.configDir
    if (options.pidFile && proc.pid) {
      await fs.writeFile(options.pidFile, String(proc.pid) + '\n')
    }
    proc.stdout?.resume()
    proc.stderr?.on('data', (data: Buffer) => process.stderr.write(`[obsidian] ${data.toString()}`))
    const deadline = performance.now() + 30_000
    while (!client) {
      if (proc.exitCode !== null || proc.signalCode !== null) {
        throw new Error('Obsidian exited before CDP was ready')
      }
      try {
        client = await connectCdp(port)
      }
      catch (error) {
        if (performance.now() >= deadline) {
          throw error
        }
        await Bun.sleep(250)
      }
    }
    while (!(await client.evaluate<boolean>('Boolean(window.app?.workspace?.layoutReady && window.app?.plugins?.plugins[\'routine-flow\'])'))) {
      if (performance.now() >= deadline) {
        throw new Error('Obsidian workspace or plugin did not become ready')
      }
      await Bun.sleep(250)
    }
    return { client, port, vaultPath, close }
  }
  catch (error) {
    await close()
    throw error
  }
}
