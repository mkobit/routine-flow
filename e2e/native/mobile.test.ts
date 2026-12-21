import { MOBILE_VIEWPORTS } from '../helpers/mobile'
import { expect } from 'bun:test'
import { fetchCdpTargets, type CdpClient } from '../cdp/client'
import { nativeTest } from '../fixtures/native-test'
import {
  closeMobileSettings,
  enableMobileEmulation,
  evaluateObsidian,
  openSettings,
  setViewport,
  visible,
  waitFor,
} from '../helpers/native-walkthrough'

const test = nativeTest()
const { phone, tablet } = MOBILE_VIEWPORTS

function dimensions(client: CdpClient): Promise<{ width: number, height: number }> {
  return client.evaluate('({ width: innerWidth, height: innerHeight })')
}

function bodyClasses(client: CdpClient): Promise<readonly string[]> {
  return client.evaluate('Array.from(document.body.classList)')
}

test('boots in phone emulation mode', async ({ client }) => {
  await enableMobileEmulation(client, phone)
  expect(await evaluateObsidian(client, app => app.isMobile)).toBe(true)
  const classes = await bodyClasses(client)
  expect(classes).toContain('is-mobile')
  expect(classes).toContain('emulate-mobile')
  expect(classes).toContain('is-phone')
  expect(classes).not.toContain('is-tablet')
  expect(await dimensions(client)).toEqual(phone)
})

test('switches from phone to tablet when the viewport changes', async ({ client }) => {
  await enableMobileEmulation(client, phone)
  await setViewport(client, tablet)
  await waitFor(async () => {
    const classes = await bodyClasses(client)
    return classes.includes('is-tablet') && !classes.includes('is-phone')
  })
  expect(await dimensions(client)).toEqual(tablet)
})

test('opens and closes Settings inside the phone renderer', async ({ client, port }) => {
  await enableMobileEmulation(client, phone)
  expect(await openSettings(client, port, 'routine-flow', true)).toBe(client)
  expect((await fetchCdpTargets(port)).filter(target => target.type === 'page')).toHaveLength(1)
  await waitFor(() => visible(client, { selector: '.modal.mod-settings .routine-setting-tab' }))
  await waitFor(() => visible(client, { selector: '.modal.mod-settings .setting-item', text: 'Write-back property' }))
  await closeMobileSettings(client)
  expect(await visible(client, { selector: '.modal.mod-settings' })).toBe(false)
})

test('converts the desktop workspace to tablet emulation', async ({ client }) => {
  expect(await evaluateObsidian(client, app => app.isMobile)).toBeFalsy()
  await enableMobileEmulation(client, tablet)
  expect(await evaluateObsidian(client, app => app.isMobile)).toBe(true)
  const classes = await bodyClasses(client)
  expect(classes).toContain('is-mobile')
  expect(classes).toContain('is-tablet')
  expect(classes).not.toContain('is-phone')
  expect(await dimensions(client)).toEqual(tablet)
})
