import * as fs from 'node:fs/promises'
import * as path from 'node:path'
import { describe, expect, it } from 'bun:test'
import { z } from 'zod'

const REPO_ROOT = path.resolve(import.meta.dir, '..', '..')
const SBX_DIR = path.join(REPO_ROOT, '.sbx')
const KIT_DIR = path.join(SBX_DIR, 'kit')

const SbxEnvSchema = z.object({
  schemaVersion: z.string(),
  args: z.object({
    agent: z.object({ default: z.string() }),
    kitsDir: z.object({ required: z.literal(true), description: z.string() }),
  }),
  agent: z.string(),
  workspace: z.object({
    path: z.string(),
    clone: z.boolean(),
  }),
  kits: z.array(z.string()),
})

const KitSpecSchema = z.object({
  schemaVersion: z.string(),
  kind: z.string(),
  dockerfile: z.string(),
  sandbox: z.unknown().optional(),
  capabilities: z.array(z.object({
    type: z.string(),
    config: z.record(z.string(), z.unknown()),
  })),
})

describe('SBX 3-layer v3 mixin composition', () => {
  it('composes personal-base, xvfb-electron, beads, and local project mixin in sbxenv.yaml', async () => {
    const raw = await fs.readFile(path.join(SBX_DIR, 'sbxenv.yaml'), 'utf8')
    expect(raw).not.toContain('docker.io/')
    expect(raw).not.toContain('.pem')
    expect(raw).not.toContain('additionalWorkspaces')

    const env = SbxEnvSchema.parse(Bun.YAML.parse(raw))

    expect(env.schemaVersion).toBe('1')
    expect(env.args.agent.default).toBe('codex')
    expect(env.agent).toBe('${{ env.args.agent }}')
    expect(env.workspace).toEqual({ path: '..', clone: false })
    expect(env.kits).toEqual([
      '${{ env.args.kitsDir }}/personal-base',
      '${{ env.args.kitsDir }}/xvfb-electron',
      '${{ env.args.kitsDir }}/beads',
      './kit',
    ])
  })

  it('defines a thin v3 project mixin with scratch Dockerfile and pinned Bun', async () => {
    const [specText, dockerfileText, installText, miseText] = await Promise.all([
      fs.readFile(path.join(KIT_DIR, 'spec.yaml'), 'utf8'),
      fs.readFile(path.join(KIT_DIR, 'Dockerfile'), 'utf8'),
      fs.readFile(path.join(KIT_DIR, 'install.sh'), 'utf8'),
      fs.readFile(path.join(REPO_ROOT, '.mise', 'config.toml'), 'utf8'),
    ])

    expect(specText).not.toContain('.pem')
    expect(dockerfileText).not.toContain('.pem')
    expect(dockerfileText).not.toContain('docker.io/')
    expect(installText).not.toContain('.pem')

    const spec = KitSpecSchema.parse(Bun.YAML.parse(specText))

    expect(spec.schemaVersion).toBe('3')
    expect(spec.kind).toBe('mixin')
    expect(spec.dockerfile).toBe('Dockerfile')
    expect(spec.sandbox).toBeUndefined()

    const capTypes = spec.capabilities.map(cap => cap.type)
    expect(capTypes).toContain('com.docker.sandbox/network-policy@1')
    expect(capTypes).toContain('com.docker.sandbox/lifecycle@1')
    expect(capTypes).not.toContain('com.docker.sandbox/sbx@1')

    const fromLines = dockerfileText
      .split('\n')
      .map(line => line.trim())
      .filter(line => line.startsWith('FROM '))
    expect(fromLines.at(-1)).toBe('FROM scratch')
    expect(/^(?:ENTRYPOINT|CMD|USER|WORKDIR)\b/m.test(dockerfileText)).toBe(false)
    expect(dockerfileText).toContain('sha256sum -c -')

    const miseBunMatch = /^bun\s*=\s*"([^"]+)"/m.exec(miseText)
    expect(miseBunMatch).not.toBeNull()
    expect(dockerfileText).toContain(`ARG BUN_VERSION=${miseBunMatch?.[1] ?? ''}`)

    const syntaxCheck = Bun.spawnSync(['sh', '-n', path.join(KIT_DIR, 'install.sh')])
    expect(syntaxCheck.exitCode).toBe(0)
  })

  it('keeps OpenShell e2e configuration present as an equal citizen', async () => {
    const openshellFiles = await fs.readdir(path.join(REPO_ROOT, 'e2e', 'openshell'))
    expect(openshellFiles).toContain('Dockerfile')
    expect(openshellFiles).toContain('policy.yaml')
  })
})
