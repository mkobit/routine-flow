async function run(args: readonly string[]): Promise<number> {
  return Bun.spawn(['bun', ...args], { stdout: 'inherit', stderr: 'inherit' }).exited
}

async function main(): Promise<number> {
  const args = process.argv.slice(2)
  const legacyStatus = await run(['x', 'playwright', 'test', ...args])
  if (legacyStatus !== 0 || args.length > 0) {
    return legacyStatus
  }
  return run(['test', 'e2e/native'])
}

void main().then(code => process.exit(code), (error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
