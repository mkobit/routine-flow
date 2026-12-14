export const ROUTINE_CONTROL_ATTR = 'data-routine-control'

export type RoutineControlKey = 'primary' | 'done' | 'clear' | 'reset' | 'speed' | 'config'

function isDescendantOf(node: Element, ancestor: HTMLElement): boolean {
  if (node === ancestor) {
    return true
  }
  const parent = node.parentElement
  return parent !== null && isDescendantOf(parent, ancestor)
}

function findControlKey(node: Element, root: HTMLElement): string | null {
  const key = node.getAttribute?.(ROUTINE_CONTROL_ATTR) ?? null
  if (key !== null) {
    return key
  }
  if (node === root) {
    return null
  }
  const parent = node.parentElement
  return parent !== null ? findControlKey(parent, root) : null
}

function findElementByControlKey(root: Element, key: string): Element | null {
  for (const child of Array.from(root.children)) {
    if (child.getAttribute?.(ROUTINE_CONTROL_ATTR) === key) {
      return child
    }
    const nested = findElementByControlKey(child, key)
    if (nested !== null) {
      return nested
    }
  }
  return null
}

/**
 * Returns the logical control key of the currently focused element inside `controls`,
 * or `null` if focus is outside `controls` or no element has focus.
 */
export function captureFocusedControlKey(controls: HTMLElement): string | null {
  const doc = controls.ownerDocument ?? (typeof activeDocument !== 'undefined' ? activeDocument : null)
  const activeEl = doc?.activeElement ?? null
  if (activeEl === null) {
    return null
  }
  const isInside = typeof controls.contains === 'function'
    ? controls.contains(activeEl)
    : isDescendantOf(activeEl, controls)
  if (!isInside) {
    return null
  }
  return findControlKey(activeEl, controls)
}

/**
 * Restores focus to the rebuilt control matching `controlKey` inside `controls`, if present.
 */
export function restoreFocusedControl(controls: HTMLElement, controlKey: string | null): void {
  if (controlKey === null) {
    return
  }
  const target = findElementByControlKey(controls, controlKey)
  if (target !== null && 'focus' in target && typeof target.focus === 'function') {
    target.focus({ preventScroll: true })
  }
}
