import { expect } from 'bun:test'
import type { CdpClient } from '../cdp/client'
import { nativeTest } from '../fixtures/native-test'
import { blur, click, evaluateObsidian, fill, openSettings, pressKey, visible, waitFor } from '../helpers/native-walkthrough'

const test = nativeTest()
const addRow = { selector: '.setting-item', text: 'Add custom predicate' }

async function addRule(settings: CdpClient, name: string, condition: string): Promise<void> {
  if (name) {
    await fill(settings, { ...addRow, child: 'input[placeholder="Name"]' }, name)
  }
  await fill(settings, { ...addRow, child: 'input[placeholder="Condition"]' }, condition)
  await click(settings, { ...addRow, child: 'button' })
}

function rule(name: string) {
  return { selector: '.setting-item', text: name }
}

function hasRule(client: CdpClient, name: string): Promise<boolean> {
  return evaluateObsidian(client, (app, ruleName) =>
    app.plugins.plugins['routine-flow']?.settings.formulaPredicates.some(entry => entry.name === ruleName) ?? false, name)
}

test('editing the write-back property field persists the new value', async ({ client, port }) => {
  const settings = await openSettings(client, port, 'routine-flow', false)
  try {
    expect(settings.wsUrl).not.toBe(client.wsUrl)
    await fill(settings, { selector: '.setting-item', text: 'Write-back property', child: 'input[type="text"]' }, 'e2e-sessions')
    await blur(settings)
    await waitFor(async () => (await evaluateObsidian(client, app =>
      app.plugins.plugins['routine-flow']?.settings.writeBackProperty)) === 'e2e-sessions')
  }
  finally {
    await settings.close()
  }
})

test('adding a valid rule shows it in the list', async ({ client, port }) => {
  const settings = await openSettings(client, port, 'routine-flow', false)
  try {
    const name = 'e2e-valid-rule'
    await addRule(settings, name, 'true')
    await waitFor(() => visible(settings, rule(name)))
    await waitFor(() => hasRule(client, name))
  }
  finally {
    await settings.close()
  }
})

test('an empty rule name shows an inline error', async ({ client, port }) => {
  const settings = await openSettings(client, port, 'routine-flow', false)
  try {
    await addRule(settings, '', 'true')
    await waitFor(() => visible(settings, { selector: '.setting-item', text: 'Enter a predicate name.' }))
  }
  finally {
    await settings.close()
  }
})

test('a non-compiling formula does not add a rule', async ({ client, port }) => {
  const settings = await openSettings(client, port, 'routine-flow', false)
  try {
    const name = 'e2e-bad-rule'
    await addRule(settings, name, 'this is not a valid formula ((')
    expect(await visible(settings, rule(name))).toBe(false)
    expect(await hasRule(client, name)).toBe(false)
  }
  finally {
    await settings.close()
  }
})

test('deleting a rule with the keyboard removes it', async ({ client, port }) => {
  const settings = await openSettings(client, port, 'routine-flow', false)
  try {
    const name = 'e2e-delete-me'
    await addRule(settings, name, 'true')
    await click(settings, rule(name))
    await pressKey(settings, 'Delete', 46)
    await waitFor(async () => !await visible(settings, rule(name)))
    await waitFor(async () => !await hasRule(client, name))
  }
  finally {
    await settings.close()
  }
})
