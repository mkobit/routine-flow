import { z } from 'zod'
import type { App } from 'obsidian'
import { connectCdp, fetchCdpTargets, type CdpClient, type MouseButton } from '../cdp/client'
import type { WalkthroughConsoleEntry, WalkthroughPointerAction } from '../walkthrough-options'

export async function waitFor<T>(probe: () => Promise<T>, timeout = 10_000): Promise<NonNullable<T>> {
  const deadline = performance.now() + timeout
  do {
    const result = await probe()
    if (result) {
      return result
    }
    await Bun.sleep(100)
  } while (performance.now() < deadline)
  throw new Error('Timed out waiting for ' + probe.toString())
}

export async function evaluateObsidian<T, A = undefined>(
  client: CdpClient,
  callback: (app: App, args: A) => T | Promise<T>,
  args?: A,
): Promise<T> {
  return client.evaluate(`(${callback.toString()})(window.app, ${
    args === undefined ? 'undefined' : JSON.stringify(args)
  })`)
}

export async function setViewport(
  client: CdpClient,
  viewport: { readonly width: number, readonly height: number },
): Promise<void> {
  await client.send('Emulation.setDeviceMetricsOverride', { ...viewport, deviceScaleFactor: 1, mobile: false })
}

export async function enableMobileEmulation(
  client: CdpClient,
  viewport: { readonly width: number, readonly height: number },
): Promise<void> {
  await setViewport(client, viewport)
  await client.evaluate('localStorage.setItem(\'EmulateMobile\', \'1\')')
  await client.send('Page.reload')
  await waitFor(() => client.evaluate<boolean>(
    'Boolean(window.app?.isMobile && window.app?.workspace?.layoutReady && window.app?.plugins?.plugins?.[\'routine-flow\'])',
  ).catch(() => false), 30_000)
}

export async function closeMobileSidebars(client: CdpClient): Promise<void> {
  await evaluateObsidian(client, (app) => {
    app.workspace.leftSplit?.collapse()
    app.workspace.rightSplit?.collapse()
  })
}

export async function openSettings(client: CdpClient, port: number, pluginId: string, phone: boolean): Promise<CdpClient> {
  const existing = new Set((await fetchCdpTargets(port)).map(target => target.id))
  await evaluateObsidian(client, (app, id) => {
    app.setting.open()
    app.setting.openTabById(id)
  }, pluginId)
  if (phone) {
    await waitFor(() => visible(client, { selector: '.modal.mod-settings' }))
    const targets = (await fetchCdpTargets(port)).filter(target => target.type === 'page')
    if (targets.some(target => !existing.has(target.id))) {
      throw new Error('Mobile Settings opened a separate page')
    }
    return client
  }
  const target = await waitFor(async () =>
    (await fetchCdpTargets(port)).find(candidate => candidate.type === 'page' && !existing.has(candidate.id)))
  return connectCdp(target.webSocketDebuggerUrl)
}

export async function closeMobileSettings(page: CdpClient): Promise<void> {
  const closeButton = { selector: '.modal.mod-settings .modal-close-button' }
  if (await visible(page, closeButton)) {
    await click(page, closeButton)
  }
  else {
    await pressKey(page, 'Escape', 27)
  }
  await waitFor(async () => !await visible(page, { selector: '.modal.mod-settings' }))
}

export async function pressKey(client: CdpClient, key: string, windowsVirtualKeyCode: number): Promise<void> {
  await client.dispatchKeyEvent({ type: 'rawKeyDown', code: key, key, windowsVirtualKeyCode })
  await client.dispatchKeyEvent({ type: 'keyUp', code: key, key, windowsVirtualKeyCode })
}

export async function pointer(
  client: CdpClient,
  target: { readonly x: number, readonly y: number },
  action: WalkthroughPointerAction,
): Promise<void> {
  const modifiers = action.startsWith('mod-') ? (process.platform === 'darwin' ? 4 : 2) : 0
  const position = { ...target, modifiers }
  if (action === 'mod-hover') {
    const key = process.platform === 'darwin'
      ? { key: 'Meta', code: 'MetaLeft', windowsVirtualKeyCode: 91 }
      : { key: 'Control', code: 'ControlLeft', windowsVirtualKeyCode: 17 }
    await client.send('Input.dispatchKeyEvent', { ...key, type: 'rawKeyDown', modifiers })
    try {
      await client.dispatchMouseEvent({ ...position, type: 'mouseMoved' })
      await Bun.sleep(750)
    }
    finally {
      await client.send('Input.dispatchKeyEvent', { ...key, type: 'keyUp', modifiers: 0 })
    }
    return
  }
  await client.dispatchMouseEvent({ ...position, type: 'mouseMoved' })
  if (action === 'hover') {
    return
  }
  const button: MouseButton = action.endsWith('right-click') ? 'right' : action.endsWith('middle-click') ? 'middle' : 'left'
  const buttons = button === 'right' ? 2 : button === 'middle' ? 4 : 1
  const click = { ...position, button, clickCount: 1 }
  await client.dispatchMouseEvent({ ...click, type: 'mousePressed', buttons })
  await client.dispatchMouseEvent({ ...click, type: 'mouseReleased', buttons: 0 })
}

export interface ElementQuery {
  readonly selector: string
  readonly text?: string
  readonly child?: string
}

function queryExpression({ selector, text, child }: ElementQuery): string {
  return `Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find(
    node => node.checkVisibility() && ${text === undefined ? 'true' : `node.textContent?.trim().includes(${JSON.stringify(text)})`})${child ? `?.querySelector(${JSON.stringify(child)})` : ''}`
}

export async function visible(client: CdpClient, query: ElementQuery): Promise<boolean> {
  return client.evaluate(`Boolean((${queryExpression(query)})?.checkVisibility())`)
}

export async function click(client: CdpClient, query: ElementQuery, action?: WalkthroughPointerAction): Promise<void> {
  const target = await waitFor(() => client.evaluate<{ x: number, y: number } | null>(`(async () => {
    const node = ${queryExpression(query)};
    if (!node?.checkVisibility()) return null;
    node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await new Promise(resolve => requestAnimationFrame(resolve));
    const previous = node.getBoundingClientRect();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const rect = node.getBoundingClientRect();
    if (previous.x !== rect.x || previous.y !== rect.y ||
        previous.width !== rect.width || previous.height !== rect.height) return null;
    const left = Math.max(rect.left, 0), right = Math.min(rect.right, innerWidth);
    const top = Math.max(rect.top, 0), bottom = Math.min(rect.bottom, innerHeight);
    if (right <= left || bottom <= top) return null;
    const x = (left + right) / 2, y = (top + bottom) / 2;
    return node.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  })()`)).catch((error: unknown) => {
    throw new Error(`Cannot click ${query.selector}${query.text ? ' ' + query.text : ''}`, { cause: error })
  })
  if (action === undefined) {
    await pointer(client, target, 'click')
    return
  }
  const eventType = action.endsWith('hover') ? 'mousemove' : 'mouseup'
  await client.evaluate(`(() => {
    const node = ${queryExpression(query)};
    document.documentElement.removeAttribute('data-review-pointer');
    document.addEventListener(${JSON.stringify(eventType)}, event => {
      if (!node.contains(event.target)) return;
      document.documentElement.setAttribute('data-review-pointer', JSON.stringify({
        button: event.button, ctrl: event.ctrlKey, meta: event.metaKey, trusted: event.isTrusted
      }));
    }, { once: true, capture: true });
  })()`)
  await pointer(client, target, action)
  const modified = action.startsWith('mod-')
  const expected = JSON.stringify({
    button: action.endsWith('middle-click') ? 1 : action.endsWith('right-click') ? 2 : 0,
    ctrl: modified && process.platform !== 'darwin',
    meta: modified && process.platform === 'darwin',
    trusted: true,
  })
  await waitFor(async () => await client.evaluate(
    `document.documentElement.getAttribute('data-review-pointer')`,
  ) === expected)
  await client.evaluate(`document.documentElement.removeAttribute('data-review-pointer')`)
}

export async function fill(client: CdpClient, query: ElementQuery, value: string): Promise<void> {
  await waitFor(() => client.evaluate<boolean>(`(() => {
    const field = ${queryExpression(query)};
    if (!field?.checkVisibility() || field.disabled) return false;
    field.focus();
    field.select();
    return true;
  })()`))
  await client.send('Input.insertText', { text: value })
}

export async function blur(client: CdpClient): Promise<void> {
  await client.evaluate('document.activeElement?.blur()')
}

export async function expectText(client: CdpClient, selector: string, pattern: RegExp): Promise<void> {
  await waitFor(async () => pattern.test(await client.evaluate<string>(
    `document.querySelector(${JSON.stringify(selector)})?.textContent?.trim() ?? ''`,
  )))
}

export async function capture(client: CdpClient, query: ElementQuery, png: string, snapshot: string, clip = false): Promise<void> {
  await waitFor(() => visible(client, query))
  const bounds = clip
    ? await client.evaluate<{ x: number, y: number, width: number, height: number }>(
        `(${queryExpression(query)}).getBoundingClientRect().toJSON()`,
      )
    : undefined
  await Bun.write(png, await client.captureScreenshot(bounds ? { clip: { ...bounds, scale: 1 } } : undefined))
  const { result } = await client.send<{ result: { objectId: string } }>('Runtime.evaluate', {
    expression: queryExpression(query),
  })
  try {
    const { nodes } = await client.send<{ nodes: readonly {
      ignored: boolean
      nodeId: string
      parentId?: string
      role?: { value: string }
      name?: { value: string }
      value?: { value: unknown }
      properties?: readonly { name: string, value: { value: unknown } }[]
    }[] }>('Accessibility.queryAXTree', { objectId: result.objectId })
    const depths = new Map<string, number>()
    const lines = nodes.flatMap((node) => {
      const depth = (node.parentId ? depths.get(node.parentId) : undefined) ?? 0
      // eslint-disable-next-line functional/immutable-data -- Cache ancestor depths for this traversal.
      depths.set(node.nodeId, depth + Number(!node.ignored))
      if (node.ignored) {
        return []
      }
      const name = node.name?.value
      const state = node.properties?.flatMap(({ name: property, value: { value } }) => {
        if (!['checked', 'disabled', 'expanded', 'level', 'pressed', 'selected'].includes(property)) {
          return []
        }
        if (value === true || value === 'true') {
          return [` [${property}]`]
        }
        if (typeof value === 'number' || value === 'mixed' || (property === 'expanded' && value === false)) {
          return [` [${property}=${value}]`]
        }
        return []
      }).join('') ?? ''
      const content = typeof node.value?.value === 'string' && node.value.value !== ''
        ? `: ${JSON.stringify(node.value.value)}`
        : ''
      return [`${'  '.repeat(depth)}- ${node.role?.value ?? 'generic'}${name ? ' ' + JSON.stringify(name) : ''}${state}${content}`]
    })
    await Bun.write(snapshot, lines.join('\n') + '\n')
  }
  finally {
    await client.send('Runtime.releaseObject', { objectId: result.objectId })
  }
}

const consoleEvent = z.object({
  type: z.enum(['error', 'warning']),
  args: z.array(z.object({ value: z.unknown(), description: z.string().optional() })),
  stackTrace: z.object({ callFrames: z.array(z.object({ url: z.string() })) }).optional(),
})

const exceptionEvent = z.object({
  exceptionDetails: z.object({
    text: z.string(),
    url: z.string().optional(),
    exception: z.object({ description: z.string().optional() }).optional(),
  }),
})

export async function collectConsole(
  client: CdpClient,
  onEntry: (entry: WalkthroughConsoleEntry) => void,
): Promise<void> {
  client.addEventListener((method, params) => {
    if (method === 'Runtime.consoleAPICalled') {
      const event = consoleEvent.safeParse(params)
      if (event.success) {
        const { type, args, stackTrace } = event.data
        const text = args.map(arg => typeof arg.value === 'string'
          ? arg.value
          : arg.description ?? JSON.stringify(arg.value) ?? '').join(' ')
        onEntry({ source: 'console', level: type, text, location: stackTrace?.callFrames[0]?.url ?? '' })
      }
    }
    if (method === 'Runtime.exceptionThrown') {
      const event = exceptionEvent.safeParse(params)
      if (event.success) {
        const details = event.data.exceptionDetails
        onEntry({
          source: 'pageerror',
          level: 'error',
          text: details.exception?.description ?? details.text,
          location: details.url ?? '',
        })
      }
    }
  })
  await client.send('Runtime.enable')
}
