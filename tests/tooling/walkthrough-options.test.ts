import { describe, expect, test } from 'bun:test'
import * as path from 'node:path'
import {
  buildWalkthroughTargets,
  DESKTOP_VIEWPORT_SIZE,
  filterWalkthroughSteps,
  getViewportSize,
  getWalkthroughOutputPaths,
  isStepSupportedOnViewport,
  MOBILE_PHONE_VIEWPORT_SIZE,
  parseSteps,
  parseThemes,
  parseViewports,
  parseWalkthroughArgs,
  readWalkthroughOptionsFromEnv,
  serializeWalkthroughOptionsToEnv,
  WALKTHROUGH_STEPS,
} from '../../e2e/walkthrough-options'

describe('walkthrough CLI argument parsing', () => {
  test('parses required --plugin-dir and --out and resolves relative paths', () => {
    const cwd = '/workspace/project'
    const parsed = parseWalkthroughArgs(['--plugin-dir', './dist', '--out', './artifacts'], cwd)

    expect(parsed).toEqual({
      pluginDir: path.resolve(cwd, './dist'),
      outDir: path.resolve(cwd, './artifacts'),
      themes: undefined,
      viewports: undefined,
      steps: undefined,
    })
  })

  test('parses optional --themes, --viewports, and --steps filters', () => {
    const parsed = parseWalkthroughArgs([
      '--plugin-dir',
      '/tmp/plugin',
      '--out',
      '/tmp/out',
      '--themes',
      'light, dark',
      '--viewports',
      'mobile-phone',
      '--steps',
      '01-timer-idle,05-settings-tab',
    ])

    expect(parsed).toEqual({
      pluginDir: '/tmp/plugin',
      outDir: '/tmp/out',
      themes: ['light', 'dark'],
      viewports: ['mobile-phone'],
      steps: ['01-timer-idle', '05-settings-tab'],
    })
  })

  test.each([
    'hover',
    'click',
    'right-click',
    'middle-click',
    'mod-hover',
    'mod-click',
    'mod-right-click',
    'mod-middle-click',
  ])('preserves the %s action for the Playwright worker', (action) => {
    const parsed = parseWalkthroughArgs(['--plugin-dir', '/tmp/plugin', '--out', '/tmp/out', '--action', action])
    const env = serializeWalkthroughOptionsToEnv(parsed)

    expect(env.WALKTHROUGH_ACTION).toBe(action)
    expect(readWalkthroughOptionsFromEnv(env).action).toBe(action)
  })

  test('rejects an unsupported pointer action', () => {
    expect(() => parseWalkthroughArgs(['--plugin-dir', '/tmp/plugin', '--out', '/tmp/out', '--action', 'double-click']))
      .toThrow(/Invalid action "double-click"/)
  })

  test('throws when required --plugin-dir or --out is missing', () => {
    expect(() => parseWalkthroughArgs(['--plugin-dir', '/tmp/plugin'])).toThrow()
    expect(() => parseWalkthroughArgs(['--out', '/tmp/out'])).toThrow()
  })

  test('rejects invalid or empty themes, viewports, and steps', () => {
    expect(() => parseThemes('sepia')).toThrow(/Invalid theme/)
    expect(() => parseThemes(' , ')).toThrow(/at least one theme/)
    expect(() => parseViewports('tablet')).toThrow(/Invalid viewport/)
    expect(() => parseViewports('')).toThrow(/at least one viewport/)
    expect(() => parseSteps('99-unknown')).toThrow(/Invalid step/)
    expect(() => parseSteps('')).toThrow(/at least one step/)
  })
})

describe('walkthrough matrix and step filtering', () => {
  test('builds default v1 matrix when no filters are provided', () => {
    const targets = buildWalkthroughTargets()
    expect(targets).toEqual([
      { theme: 'dark', viewport: 'desktop', label: 'dark-desktop' },
      { theme: 'light', viewport: 'desktop', label: 'light-desktop' },
      { theme: 'dark', viewport: 'mobile-phone', label: 'dark-mobile-phone' },
    ])
  })

  test('filters default matrix when only one axis is specified', () => {
    expect(buildWalkthroughTargets(['light'], undefined)).toEqual([
      { theme: 'light', viewport: 'desktop', label: 'light-desktop' },
    ])

    expect(buildWalkthroughTargets(undefined, ['mobile-phone'])).toEqual([
      { theme: 'dark', viewport: 'mobile-phone', label: 'dark-mobile-phone' },
    ])
  })

  test('computes deduplicated Cartesian product when both themes and viewports are specified', () => {
    const targets = buildWalkthroughTargets(['light', 'dark', 'light'], ['desktop', 'mobile-phone'])
    expect(targets).toEqual([
      { theme: 'light', viewport: 'desktop', label: 'light-desktop' },
      { theme: 'light', viewport: 'mobile-phone', label: 'light-mobile-phone' },
      { theme: 'dark', viewport: 'desktop', label: 'dark-desktop' },
      { theme: 'dark', viewport: 'mobile-phone', label: 'dark-mobile-phone' },
    ])
  })

  test('filters steps in canonical order and marks status-bar desktop-only', () => {
    const allSteps = filterWalkthroughSteps()
    expect(allSteps).toHaveLength(WALKTHROUGH_STEPS.length)

    const filtered = filterWalkthroughSteps(['05-settings-tab', '01-timer-idle', '04-status-bar'])
    expect(filtered.map(s => s.id)).toEqual(['01-timer-idle', '04-status-bar', '05-settings-tab'])

    const statusBarStep = WALKTHROUGH_STEPS.find(s => s.id === '04-status-bar')!
    expect(isStepSupportedOnViewport(statusBarStep, 'desktop')).toBe(true)
    expect(isStepSupportedOnViewport(statusBarStep, 'mobile-phone')).toBe(false)
  })
})

describe('walkthrough output paths and env serialization', () => {
  test('computes deterministic step output paths and viewport sizes', () => {
    const paths = getWalkthroughOutputPaths('/tmp/walk-out', '05-settings-tab', 'dark', 'mobile-phone')
    expect(paths).toEqual({
      stepDir: path.join('/tmp/walk-out', 'steps', '05-settings-tab', 'dark-mobile-phone'),
      pngPath: path.join('/tmp/walk-out', 'steps', '05-settings-tab', 'dark-mobile-phone', 'capture.png'),
      domPath: path.join('/tmp/walk-out', 'steps', '05-settings-tab', 'dark-mobile-phone', 'capture.dom.txt'),
      consolePath: path.join('/tmp/walk-out', 'steps', '05-settings-tab', 'dark-mobile-phone', 'capture.console.json'),
      relativePngPath: 'steps/05-settings-tab/dark-mobile-phone/capture.png',
      relativeDomPath: 'steps/05-settings-tab/dark-mobile-phone/capture.dom.txt',
      relativeConsolePath: 'steps/05-settings-tab/dark-mobile-phone/capture.console.json',
    })

    expect(getViewportSize('desktop')).toEqual(DESKTOP_VIEWPORT_SIZE)
    expect(getViewportSize('mobile-phone')).toEqual(MOBILE_PHONE_VIEWPORT_SIZE)
  })

  test('round-trips CLI options through environment variables', () => {
    const original = {
      pluginDir: '/tmp/plugin',
      outDir: '/tmp/out',
      themes: ['dark', 'light'] as const,
      viewports: ['desktop'] as const,
      steps: ['01-timer-idle', '04-status-bar'] as const,
    }

    const env = serializeWalkthroughOptionsToEnv(original)
    const restored = readWalkthroughOptionsFromEnv(env)

    expect(restored).toEqual(original)
  })

  test('uses fallback dirs when env vars are unset', () => {
    const restored = readWalkthroughOptionsFromEnv({}, '/fallback/plugin', '/fallback/out')
    expect(restored).toEqual({
      pluginDir: '/fallback/plugin',
      outDir: '/fallback/out',
      themes: undefined,
      viewports: undefined,
      steps: undefined,
    })
  })
})
