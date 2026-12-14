import { beforeAll, describe, expect, test, mock, spyOn } from 'bun:test'
import type { App as AppType, BasesEntry, BasesOptions, BasesPropertyId, BasesViewConfig, RenderContext, TFile as TFileType, Value, WorkspaceLeaf, QueryController } from 'obsidian'
import type RoutineFlowPlugin from '../../src/main'
import type { Phase, PhaseId, PhaseKind } from '../../src/domain/phase/phase'
import type { TaskQueueItem, TaskQueueItemId, TaskSourceId } from '../../src/domain/queue/task-source'
import type { QueuePanelOptions } from '../../src/views/timer/queue-panel'
import type { handleSelectorWinner, RoutineTimerView } from '../../src/views/timer-view'
import type { RoutineSidePanelView } from '../../src/views/side-panel-view'
import type { renderStageProgress, renderGuidanceChecklist } from '../../src/views/timer/stage-progress-panel'

class MockElement {
  className = ''
  children: MockElement[] = []
  dataset: Record<string, string> = {}
  private readonly styleProps: Record<string, string> = {}

  readonly style = {
    setProperty: (prop: string, val: string): void => {
      this.styleProps[prop] = val
    },
    getPropertyValue: (prop: string): string => this.styleProps[prop] ?? '',
  }

  childElementCount = 0
  tagName = ''

  addClass(cls: string): void {
    const current = this.className.split(' ').filter(Boolean)
    if (!current.includes(cls)) {
      current.push(cls)
    }
    this.className = current.join(' ')
  }

  removeClass(cls: string): void {
    const current = this.className.split(' ').filter(Boolean)
    this.className = current.filter(c => c !== cls).join(' ')
  }

  toggleClass(cls: string, value: boolean): void {
    if (value) {
      this.addClass(cls)
    }
    else {
      this.removeClass(cls)
    }
  }

  hasClass(cls: string): boolean {
    return this.className.split(' ').filter(Boolean).includes(cls)
  }

  getElementsByClassName(cls: string): MockElement[] {
    return this.children.filter(c => c.hasClass(cls))
  }

  parentElement: MockElement | null = null
  ownerDocument: { activeElement: MockElement | null, body: MockElement } | null = null

  contains(node: unknown): boolean {
    if (node === this) {
      return true
    }
    return this.children.some(child => child.contains(node))
  }

  focus(): void {
    if (this.ownerDocument !== null) {
      this.ownerDocument.activeElement = this
    }
  }

  remove(): void {
    if (this.ownerDocument !== null && this.ownerDocument.activeElement !== null && this.contains(this.ownerDocument.activeElement)) {
      this.ownerDocument.activeElement = this.ownerDocument.body
    }
    if (this.parentElement) {
      this.parentElement.children = this.parentElement.children.filter(c => c !== this)
      this.parentElement.childElementCount = this.parentElement.children.length
    }
  }

  empty(): void {
    if (this.ownerDocument !== null && this.ownerDocument.activeElement !== null && this.contains(this.ownerDocument.activeElement)) {
      this.ownerDocument.activeElement = this.ownerDocument.body
    }
    for (const c of this.children) {
      c.parentElement = null
    }
    this.children = []
    this.childElementCount = 0
  }

  private readonly attrs: Record<string, string> = {}
  private readonly listeners: Record<string, ((e: unknown) => void)[]> = {}
  text = ''

  setAttribute(name: string, val: string): void {
    this.attrs[name] = val
  }

  getAttribute(name: string): string | null {
    return this.attrs[name] ?? null
  }

  hasAttribute(name: string): boolean {
    return name in this.attrs
  }

  removeAttribute(name: string): void {
    delete this.attrs[name]
  }

  setText(txt: string): void {
    this.text = txt
  }

  getText(): string {
    return this.text
  }

  createEl(tag: string, o?: { text?: string, cls?: string, attr?: Record<string, string> }): MockElement {
    const child = new MockElement()
    child.tagName = tag.toUpperCase()
    if (o?.cls) {
      child.addClass(o.cls)
    }
    if (o?.text) {
      child.setText(o.text)
    }
    if (o?.attr) {
      for (const [k, v] of Object.entries(o.attr)) {
        child.setAttribute(k, v)
      }
    }
    child.parentElement = this
    child.ownerDocument = this.ownerDocument
    this.children.push(child)
    this.childElementCount = this.children.length
    return child
  }

  createDiv(o?: { text?: string, cls?: string, attr?: Record<string, string> }): MockElement {
    const child = new MockElement()
    child.tagName = 'DIV'
    if (o?.cls) {
      child.addClass(o.cls)
    }
    if (o?.text) {
      child.setText(o.text)
    }
    if (o?.attr) {
      for (const [k, v] of Object.entries(o.attr)) {
        child.setAttribute(k, v)
      }
    }
    child.parentElement = this
    child.ownerDocument = this.ownerDocument
    this.children.push(child)
    this.childElementCount = this.children.length
    return child
  }

  createSpan(o?: { text?: string, cls?: string, attr?: Record<string, string> }): MockElement {
    const child = new MockElement()
    child.tagName = 'SPAN'
    if (o?.cls) {
      child.addClass(o.cls)
    }
    if (o?.text) {
      child.setText(o.text)
    }
    if (o?.attr) {
      for (const [k, v] of Object.entries(o.attr)) {
        child.setAttribute(k, v)
      }
    }
    child.parentElement = this
    child.ownerDocument = this.ownerDocument
    this.children.push(child)
    this.childElementCount = this.children.length
    return child
  }

  createSvg(tag: string, o?: { cls?: string }): MockElement {
    const child = new MockElement()
    child.tagName = tag.toUpperCase()
    if (o?.cls) {
      child.addClass(o.cls)
    }
    child.parentElement = this
    child.ownerDocument = this.ownerDocument
    this.children.push(child)
    this.childElementCount = this.children.length
    return child
  }

  checked = false

  addEventListener(event: string, handler: (e: unknown) => void): void {
    const list = this.listeners[event] ?? []
    list.push(handler)
    this.listeners[event] = list
  }

  click(): void {
    if (this.tagName === 'INPUT' && (this.attrs.type === 'checkbox' || this.getAttribute('type') === 'checkbox')) {
      this.checked = !this.checked
    }
    const handlers = [...(this.listeners.click ?? []), ...(this.listeners.change ?? [])]
    for (const h of handlers) {
      h({
        stopPropagation: () => {},
        preventDefault: () => {},
      })
    }
  }
}

// eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element helper
const asElement = (el: MockElement): HTMLElement => el as unknown as HTMLElement

class MockTFile {
  constructor(readonly path: string = '') {}
}

class MockApp {
  constructor(readonly routinePaths: readonly string[] = []) {}

  readonly vault = {
    getFiles: () => [],
    getMarkdownFiles: () => [],
    getFileByPath: () => null,
  }

  readonly metadataCache = {
    getFileCache: (file: { readonly path: string }) => {
      return this.routinePaths.includes(file.path) ? { frontmatter: { 'is-routine': true } } : null
    },
  }
}

class MockNullValue {
  static readonly value = new MockNullValue()
  toString(): string {
    return ''
  }

  isTruthy(): boolean {
    return false
  }

  renderTo(_el: HTMLElement, _ctx: unknown): void {}
}

class MockListValue {
  constructor(private readonly items: readonly unknown[]) {}

  length(): number {
    return this.items.length
  }

  get(index: number): unknown {
    return this.items[index] ?? MockNullValue.value
  }

  toString(): string {
    return this.items.map(String).join(', ')
  }

  isTruthy(): boolean {
    return this.items.length > 0
  }

  renderTo(el: MockElement, _ctx: unknown): void {
    el.setText(this.toString())
  }
}

void mock.module('obsidian', () => {
  return {
    NullValue: MockNullValue,
    ListValue: MockListValue,
    BasesView: class {
      containerEl = new MockElement()
      constructor(_controller: unknown) {}
    },
    PluginSettingTab: class {
      containerEl = new MockElement()
    },
    Setting: class {
      settingEl = new MockElement()

      constructor(_container: MockElement) {}

      setClass(_cls: string): this {
        return this
      }

      setName(_name: string): this {
        return this
      }

      setDesc(_desc: string): this {
        return this
      }

      addButton(fn: (b: unknown) => void): this {
        const btn = {
          setButtonText: () => btn,
          setCta: () => btn,
          setWarning: () => btn,
          onClick: () => btn,
        }
        fn(btn)
        return this
      }

      addToggle(): this {
        return this
      }

      addDropdown(fn?: (d: unknown) => void): this {
        if (fn) {
          const dd = {
            addOption: () => dd,
            setValue: () => dd,
            onChange: () => dd,
          }
          fn(dd)
        }
        return this
      }

      addText(fn?: (t: unknown) => void): this {
        if (fn) {
          const txt = {
            setPlaceholder: () => txt,
            setValue: () => txt,
            onChange: () => txt,
          }
          fn(txt)
        }
        return this
      }
    },
    Notice: class {},
    Modal: class {
      containerEl = new MockElement()
      modalEl = new MockElement()
      contentEl = new MockElement()
      titleEl = new MockElement()

      setTitle(_t: string): void {}
      open(): void {}
      close(): void {}
      constructor(_app: unknown) {}
    },
    ItemView: class {
      containerEl = new MockElement()
      contentEl = new MockElement()
    },
    WorkspaceLeaf: class {
      containerEl = new MockElement()
    },
    AbstractInputSuggest: class {
      onSelect(): void {}
      close(): void {}
    },
    App: MockApp,
    Plugin: class {
      constructor(public app: unknown = {}, public manifest: unknown = {}) {}
    },
    TFile: MockTFile,
    setIcon: (el: MockElement, _name: string) => {
      el.createSpan()
    },
  }
})

let getViewOptionsFn: (app: AppType) => BasesOptions[]
let RoutineTimerViewClass: typeof RoutineTimerView
let RoutineSidePanelViewClass: typeof RoutineSidePanelView
let renderStateIconFn: (parent: HTMLElement, names: readonly string[]) => HTMLElement
let renderProgressMeterFn: (dial: HTMLElement, options: {
  style: 'radial' | 'fill-bar' | 'battery-drain' | 'tick-marks'
  isInert: boolean
  duration: Temporal.Duration | null
  remaining: Temporal.Duration | null
  isExhausted?: boolean
}) => void
let renderConfigBarFn: (parent: HTMLElement, options: { isConfigOpen: boolean, onToggle: () => void }) => HTMLElement
let renderConfigPanelFn: (parent: HTMLElement, options: {
  app: AppType
  config: undefined
  configuredRoutinePath: string | null
  onRoutineFileChange: () => void
  onFilterConfigChange: () => void
}) => HTMLElement
let renderOrderedEntryPropertiesFn: (
  containerEl: HTMLElement,
  entry: BasesEntry,
  config: BasesViewConfig,
  renderContext: RenderContext,
) => void
let renderQueuePanelFn: (queueEl: HTMLElement, options: QueuePanelOptions) => void
let renderStageProgressFn: typeof renderStageProgress
let renderGuidanceChecklistFn: typeof renderGuidanceChecklist
let handleSelectorWinnerFn: typeof handleSelectorWinner
let FOCUS_PHASE_KIND_VAL: PhaseKind
let BREAK_PHASE_KIND_VAL: PhaseKind
let SELECTOR_PHASE_KIND_VAL: PhaseKind
let PhaseKindSchemaParse: (val: string) => PhaseKind
let PhaseIdSchemaParse: (val: string) => PhaseId
let TaskSourceIdSchemaParse: (val: string) => TaskSourceId
let TaskQueueItemIdSchemaParse: (val: string) => TaskQueueItemId

describe('Timer view decomposition', () => {
  beforeAll(async () => {
    const viewOptionsMod = await import('../../src/views/timer/view-options')
    getViewOptionsFn = viewOptionsMod.getViewOptions

    const timerViewMod = await import('../../src/views/timer-view')
    RoutineTimerViewClass = timerViewMod.RoutineTimerView
    handleSelectorWinnerFn = timerViewMod.handleSelectorWinner

    const sidePanelMod = await import('../../src/views/side-panel-view')
    RoutineSidePanelViewClass = sidePanelMod.RoutineSidePanelView

    const stateIconMod = await import('../../src/views/timer/state-icon')
    renderStateIconFn = stateIconMod.renderStateIcon

    const progressMeterMod = await import('../../src/views/timer/progress-meter')
    renderProgressMeterFn = progressMeterMod.renderProgressMeter

    const configPanelMod = await import('../../src/views/timer/config-panel')
    renderConfigBarFn = configPanelMod.renderConfigBar
    renderConfigPanelFn = configPanelMod.renderConfigPanel

    const queueEntryPropsMod = await import('../../src/views/timer/queue-entry-properties')
    renderOrderedEntryPropertiesFn = queueEntryPropsMod.renderOrderedEntryProperties

    const queuePanelMod = await import('../../src/views/timer/queue-panel')
    renderQueuePanelFn = queuePanelMod.renderQueuePanel

    const stageProgressMod = await import('../../src/views/timer/stage-progress-panel')
    renderStageProgressFn = stageProgressMod.renderStageProgress
    renderGuidanceChecklistFn = stageProgressMod.renderGuidanceChecklist

    const phaseGraphMod = await import('../../src/timer/phase-graph-query')
    FOCUS_PHASE_KIND_VAL = phaseGraphMod.FOCUS_PHASE_KIND
    BREAK_PHASE_KIND_VAL = phaseGraphMod.BREAK_PHASE_KIND
    SELECTOR_PHASE_KIND_VAL = phaseGraphMod.SELECTOR_PHASE_KIND

    const phaseMod = await import('../../src/domain/phase/phase')
    PhaseIdSchemaParse = val => phaseMod.PhaseIdSchema.parse(val)
    PhaseKindSchemaParse = val => phaseMod.PhaseKindSchema.parse(val)

    const queueMod = await import('../../src/domain/queue/task-source')
    TaskSourceIdSchemaParse = val => queueMod.TaskSourceIdSchema.parse(val)
    TaskQueueItemIdSchemaParse = val => queueMod.TaskQueueItemIdSchema.parse(val)
  })

  const createDummyPhase = (): Phase => ({
    id: PhaseIdSchemaParse('focus-phase'),
    name: 'Focus',
    label: 'Focus',
    kind: FOCUS_PHASE_KIND_VAL,
    duration: Temporal.Duration.from({ minutes: 25 }),
    onCompletion: 'autoAdvance',
    timeFormat: 'mm:ss',
    taskSourceId: TaskSourceIdSchemaParse('focus-queue'),
    actions: [],
    badges: [],
    logTarget: { kind: 'activeItem' },
    notification: null,
    handlers: {
      onEnter: [],
      onComplete: [],
      onSkip: [],
      onExit: [],
    },
  })

  describe('view-options', () => {
    test('defines all required Bases options and routineFile filter', () => {
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp(['valid-routine.md']) as unknown as AppType
      const options = getViewOptionsFn(app)
      const keys = options.map(opt => opt.key)

      expect(keys).toEqual([
        'focusProperty',
        'focusValue',
        'breakProperty',
        'breakValue',
        'routineFile',
        'statusProperty',
        'doneStatusValue',
        'layout',
      ])

      const layoutOption = options.find(opt => opt.key === 'layout')
      expect(layoutOption).toEqual({
        key: 'layout',
        type: 'dropdown',
        displayName: 'Layout',
        default: 'standard',
        options: {
          standard: 'Standard',
          compact: 'Compact bar',
        },
      })

      const statusPropertyOption = options.find(opt => opt.key === 'statusProperty')
      expect(statusPropertyOption?.type).toBe('property')
      if (statusPropertyOption?.type === 'property' && statusPropertyOption.filter) {
        expect(statusPropertyOption.filter('note.status')).toBe(true)
        expect(statusPropertyOption.filter('file.name')).toBe(false)
        expect(statusPropertyOption.filter('formula.done')).toBe(false)
      }

      const doneStatusValueOption = options.find(opt => opt.key === 'doneStatusValue')
      expect(doneStatusValueOption?.type).toBe('text')

      const routineFileOption = options.find(opt => opt.key === 'routineFile')
      expect(routineFileOption).toBeDefined()
      expect(routineFileOption?.type).toBe('file')

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock TFile
      const validFile = new MockTFile('valid-routine.md') as unknown as TFileType
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock TFile
      const otherFile = new MockTFile('other.md') as unknown as TFileType

      if (routineFileOption?.type === 'file' && routineFileOption.filter) {
        const filter = routineFileOption.filter
        expect(filter(validFile)).toBe(true)
        expect(filter(otherFile)).toBe(false)
      }
    })

    test('RoutineTimerView.getViewOptions is getViewOptions', () => {
      expect(RoutineTimerViewClass.getViewOptions).toBe(getViewOptionsFn)
    })
  })

  describe('state-icon', () => {
    test('renders first resolving icon in list', () => {
      const parent = new MockElement()
      const iconEl = renderStateIconFn(asElement(parent), ['settings', 'gear'])
      expect(iconEl.hasClass('routine-state-icon')).toBe(true)
      expect(parent.children.length).toBe(1)
    })
  })

  describe('progress-meter', () => {
    test('applies progress property and creates indicator elements for timed phase', () => {
      const dial = new MockElement()
      renderProgressMeterFn(asElement(dial), {
        style: 'radial',
        isInert: false,
        duration: Temporal.Duration.from({ minutes: 25 }),
        remaining: Temporal.Duration.from({ minutes: 12, seconds: 30 }),
      })

      expect(dial.style.getPropertyValue('--routine-flow-progress')).toBe('0.5')
      expect(dial.children.some(c => c.hasClass('routine-progress-ring'))).toBe(true)
      expect(dial.children.some(c => c.hasClass('routine-progress-fill-bar'))).toBe(true)
      expect(dial.children.some(c => c.hasClass('routine-progress-battery-drain'))).toBe(true)
      expect(dial.children.some(c => c.hasClass('routine-progress-tick-marks'))).toBe(true)
    })

    test('skips progress rendering when inert', () => {
      const dial = new MockElement()
      renderProgressMeterFn(asElement(dial), {
        style: 'radial',
        isInert: true,
        duration: Temporal.Duration.from({ minutes: 25 }),
        remaining: Temporal.Duration.from({ minutes: 12, seconds: 30 }),
      })

      expect(dial.style.getPropertyValue('--routine-flow-progress')).toBe('')
      expect(dial.children.some(c => c.hasClass('routine-progress-ring'))).toBe(false)
    })

    test('renders celebratory and exhaustion state with 100% progress when isExhausted is true', () => {
      const dial = new MockElement()
      renderProgressMeterFn(asElement(dial), {
        style: 'radial',
        isInert: false,
        duration: Temporal.Duration.from({ minutes: 25 }),
        remaining: Temporal.Duration.from({ minutes: 12, seconds: 30 }),
        isExhausted: true,
      })

      expect(dial.hasClass('is-exhausted')).toBe(true)
      expect(dial.hasClass('is-celebrating')).toBe(true)
      expect(dial.style.getPropertyValue('--routine-flow-progress')).toBe('1')
    })
  })

  describe('config-panel', () => {
    test('renderConfigBar creates button', () => {
      const parent = new MockElement()
      renderConfigBarFn(asElement(parent), {
        isConfigOpen: false,
        onToggle: () => {},
      })

      expect(parent.children.some(c => c.hasClass('routine-config-bar'))).toBe(true)
    })

    test('renderConfigPanel builds panel element', () => {
      const parent = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const panel = renderConfigPanelFn(asElement(parent), {
        app,
        config: undefined,
        configuredRoutinePath: null,
        onRoutineFileChange: () => {},
        onFilterConfigChange: () => {},
      })

      expect(panel.hasClass('routine-config-panel')).toBe(true)
    })
  })

  describe('queue-panel', () => {
    test('renders empty state when queue items is empty', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: null,
        queueItems: [],
        app,
        onSelectTask: () => {},
      })

      expect(queueEl.children.some(c => c.hasClass('routine-queue-empty'))).toBe(true)
    })

    test('renders celebratory queue-exhausted empty state when queue items is empty and completedCount > 0', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: null,
        queueItems: [],
        completedCount: 4,
        app,
        onSelectTask: () => {},
      })

      const emptyEl = queueEl.children.find(c => c.hasClass('routine-queue-empty'))
      expect(emptyEl).toBeDefined()
      expect(emptyEl?.hasClass('is-queue-exhausted')).toBe(true)
      expect(emptyEl?.children.some(c => c.getText().includes('All chores completed early — queue exhausted.'))).toBe(true)
      expect(emptyEl?.children.some(c => c.hasClass('routine-state-icon'))).toBe(true)
    })

    test('renders celebratory Inbox zero empty state for review phase when queue is empty', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      renderQueuePanelFn(asElement(queueEl), {
        phase: { ...createDummyPhase(), kind: PhaseKindSchemaParse('review') },
        activeFilePath: null,
        queueItems: [],
        app,
        onSelectTask: () => {},
      })

      const emptyEl = queueEl.children.find(c => c.hasClass('routine-queue-empty'))
      expect(emptyEl).toBeDefined()
      expect(emptyEl?.hasClass('is-queue-exhausted')).toBe(true)
      expect(emptyEl?.hasClass('is-inbox-zero')).toBe(true)
      expect(emptyEl?.children.some(c => c.getText().includes('Inbox zero reached — nothing to review.'))).toBe(true)
      expect(emptyEl?.children.some(c => c.hasClass('routine-state-icon'))).toBe(true)
    })

    test('renders Advance stage button on empty queue when actionExecutor dispatch is supplied', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      let dispatchedActions: readonly unknown[] = []
      const actionExecutor = {
        executeAction: async () => null,
        dispatch: async (action: unknown) => {
          dispatchedActions = [...dispatchedActions, action]
          return undefined
        },
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: { ...createDummyPhase(), kind: PhaseKindSchemaParse('review') },
        activeFilePath: null,
        queueItems: [],
        actionExecutor,
        app,
        onSelectTask: () => {},
      })

      const emptyEl = queueEl.children.find(c => c.hasClass('routine-queue-empty'))
      const advanceBtn = emptyEl?.children.find(c => c.hasClass('routine-queue-advance-btn'))
      expect(advanceBtn).toBeDefined()
      expect(advanceBtn?.getText()).toBe('Advance stage')

      advanceBtn?.click()
      expect(dispatchedActions).toEqual([{ type: 'advance-phase' }])
    })

    test('renders items and handles item list', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const item: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/test-task.md',
        displayName: 'Test task',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: 'tasks/test-task.md',
        queueItems: [item],
        app,
        onSelectTask: () => {},
      })

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      expect(ul).toBeDefined()
      expect(ul?.children.some(li => li.hasClass('is-active-task'))).toBe(true)
    })

    test('renders break queue title for break phase', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const breakPhase: Phase = {
        ...createDummyPhase(),
        kind: BREAK_PHASE_KIND_VAL,
        label: 'Break',
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: breakPhase,
        activeFilePath: null,
        queueItems: [],
        app,
        onSelectTask: () => {},
      })

      expect(queueEl.children.length).toBeGreaterThan(0)
    })

    test('selector phase renders spin button disabled when queue has fewer than 2 items', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const singleItem: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: null,
        queueItems: [singleItem],
        app,
        onSelectTask: () => {},
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      expect(header).toBeDefined()
      const toolbar = header?.children.find(c => c.hasClass('routine-queue-header-toolbar'))
      expect(toolbar).toBeDefined()
      const spinBtn = toolbar?.children.find(c => c.hasClass('routine-queue-spin-btn'))
      expect(spinBtn).toBeDefined()
      expect(spinBtn?.hasAttribute('disabled')).toBe(true)
    })

    test('selector phase renders spin button enabled with 2 or more items and live announcer', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: null,
        queueItems: [item1, item2],
        app,
        onSelectTask: () => {},
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      expect(header).toBeDefined()
      const toolbar = header?.children.find(c => c.hasClass('routine-queue-header-toolbar'))
      expect(toolbar).toBeDefined()
      const spinBtn = toolbar?.children.find(c => c.hasClass('routine-queue-spin-btn'))
      expect(spinBtn).toBeDefined()
      expect(spinBtn?.hasAttribute('disabled')).toBe(false)

      const liveRegion = queueEl.children.find(c => c.hasClass('routine-queue-announcer'))
      expect(liveRegion).toBeDefined()
      expect(liveRegion?.getAttribute('aria-live')).toBe('polite')
    })

    test('spin button click with prefersReducedMotion selects immediately without animation', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      let selectedPath = ''
      let spunWinnerPath = ''

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: null,
        queueItems: [item1, item2],
        app,
        prefersReducedMotion: true,
        rng: () => 0.8, // selects item2
        onSelectTask: (path) => {
          selectedPath = path
        },
        onSpinEnd: (winner) => {
          spunWinnerPath = winner.sourcePath
        },
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const toolbar = header?.children.find(c => c.hasClass('routine-queue-header-toolbar'))
      const spinBtn = toolbar?.children.find(c => c.hasClass('routine-queue-spin-btn'))
      expect(spinBtn).toBeDefined()

      spinBtn?.click()

      expect(selectedPath).toBe('tasks/task-2.md')
      expect(spunWinnerPath).toBe('tasks/task-2.md')

      const liveRegion = queueEl.children.find(c => c.hasClass('routine-queue-announcer'))
      expect(liveRegion?.getText()).toBe('Selected task: Task 2')

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      const winnerLi = ul?.children[1]
      expect(winnerLi?.hasClass('is-roulette-winner')).toBe(true)
    })

    test('spin button click with animation steps through highlights to winner', async () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      let selectedPath = ''
      let spunWinnerPath = ''

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: null,
        queueItems: [item1, item2],
        app,
        prefersReducedMotion: false,
        scheduleTotalSteps: 3,
        rng: () => 0.1, // selects item1
        onSelectTask: (path) => {
          selectedPath = path
        },
        onSpinEnd: (winner) => {
          spunWinnerPath = winner.sourcePath
        },
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const toolbar = header?.children.find(c => c.hasClass('routine-queue-header-toolbar'))
      const spinBtn = toolbar?.children.find(c => c.hasClass('routine-queue-spin-btn'))
      expect(spinBtn).toBeDefined()

      spinBtn?.click()

      // During spinning, button is disabled
      expect(spinBtn?.hasAttribute('disabled')).toBe(true)

      // Wait for 3-step animation to complete (steps + deceleration intervals)
      await new Promise(resolve => setTimeout(resolve, 800))

      expect(selectedPath).toBe('tasks/task-1.md')
      expect(spunWinnerPath).toBe('tasks/task-1.md')
      expect(spinBtn?.hasAttribute('disabled')).toBe(false)

      const liveRegion = queueEl.children.find(c => c.hasClass('routine-queue-announcer'))
      expect(liveRegion?.getText()).toBe('Selected task: Task 1')

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      const winnerLi = ul?.children[0]
      expect(winnerLi?.hasClass('is-roulette-winner')).toBe(true)
    })

    test('manual task click in selector phase sets roulette winner highlight and live announcer', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      let selectedPath = ''

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: null,
        queueItems: [item1, item2],
        app,
        onSelectTask: (path) => {
          selectedPath = path
        },
      })

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      expect(ul).toBeDefined()
      const item2Row = ul?.children[1]?.children.find(c => c.hasClass('routine-queue-item-row'))
      const task2Btn = item2Row?.children.find(c => c.hasClass('routine-task-name'))
      expect(task2Btn).toBeDefined()

      task2Btn?.click()

      expect(selectedPath).toBe('tasks/task-2.md')
      const liveRegion = queueEl.children.find(c => c.hasClass('routine-queue-announcer'))
      expect(liveRegion?.getText()).toBe('Selected task: Task 2')

      const item1Li = ul?.children[0]
      const item2Li = ul?.children[1]
      expect(item1Li?.hasClass('is-roulette-winner')).toBe(false)
      expect(item2Li?.hasClass('is-roulette-winner')).toBe(true)
    })

    test('manual task click while spinning is ignored', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      let selectedPath = ''

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: null,
        queueItems: [item1, item2],
        app,
        prefersReducedMotion: false,
        scheduleTotalSteps: 10,
        setTimeout: () => 123, // stall animation so isSpinning remains true
        onSelectTask: (path) => {
          selectedPath = path
        },
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const toolbar = header?.children.find(c => c.hasClass('routine-queue-header-toolbar'))
      const spinBtn = toolbar?.children.find(c => c.hasClass('routine-queue-spin-btn'))
      spinBtn?.click()

      // Attempt to click item2 while spin is running
      const ul = queueEl.children.find(c => c.tagName === 'UL')
      const item2Row = ul?.children[1]?.children.find(c => c.hasClass('routine-queue-item-row'))
      const task2Btn = item2Row?.children.find(c => c.hasClass('routine-task-name'))
      task2Btn?.click()

      expect(selectedPath).toBe('')
    })

    test('selector phase preserves roulette winner highlight and live region when rendered with activeFilePath', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: selectorPhase,
        activeFilePath: 'tasks/task-2.md',
        queueItems: [item1, item2],
        app,
        onSelectTask: () => {},
      })

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      expect(ul?.children[0]?.hasClass('is-roulette-winner')).toBe(false)
      expect(ul?.children[1]?.hasClass('is-roulette-winner')).toBe(true)
      expect(ul?.children[1]?.hasClass('is-active-task')).toBe(true)

      const liveRegion = queueEl.children.find(c => c.hasClass('routine-queue-announcer'))
      expect(liveRegion?.getText()).toBe('Selected task: Task 2')
    })

    test('renders queue item property badges when extraProperties and phase badges are configured', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const phase: Phase = {
        ...createDummyPhase(),
        badges: [
          { property: 'stars', icon: 'star', suffix: '★', variant: 'accent', label: 'Star count' },
          { property: 'estimate', prefix: '~', variant: 'muted' },
        ],
      }
      const itemWithBadges: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task with badges',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
        extraProperties: {
          stars: 3,
          estimate: '15m',
        },
      }
      const itemWithoutBadges: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Plain task',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase,
        activeFilePath: null,
        queueItems: [itemWithBadges, itemWithoutBadges],
        app,
        onSelectTask: () => {},
      })

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      const row1 = ul?.children[0]?.children.find(c => c.hasClass('routine-queue-item-row'))
      const row2 = ul?.children[1]?.children.find(c => c.hasClass('routine-queue-item-row'))

      const badgesContainer1 = row1?.children.find(c => c.hasClass('routine-queue-badges'))
      expect(badgesContainer1).toBeDefined()
      expect(badgesContainer1?.children.length).toBe(2)

      const badge1 = badgesContainer1?.children[0]
      expect(badge1?.hasClass('routine-queue-badge')).toBe(true)
      expect(badge1?.hasClass('mod-accent')).toBe(true)
      expect(badge1?.getAttribute('aria-label')).toBe('Star count')
      expect(badge1?.getAttribute('title')).toBe('Star count')
      const badge1Text = badge1?.children.find(c => c.hasClass('routine-queue-badge-text'))
      expect(badge1Text?.getText()).toBe('3★')

      const badge2 = badgesContainer1?.children[1]
      expect(badge2?.hasClass('routine-queue-badge')).toBe(true)
      expect(badge2?.hasClass('mod-muted')).toBe(true)
      const badge2Text = badge2?.children.find(c => c.hasClass('routine-queue-badge-text'))
      expect(badge2Text?.getText()).toBe('~15m')

      // Plain task without extraProperties should NOT have routine-queue-badges container
      const badgesContainer2 = row2?.children.find(c => c.hasClass('routine-queue-badges'))
      expect(badgesContainer2).toBeUndefined()
    })

    test('renders dynamic completed chore counter badge in queue panel header', () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const item: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      // 0 chores completed
      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: 'tasks/task-1.md',
        queueItems: [item],
        completedCount: 0,
        app,
        onSelectTask: () => {},
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const badge0 = header?.children.find(c => c.hasClass('routine-queue-completed-badge'))
      expect(badge0).toBeDefined()
      expect(badge0?.getText()).toBe('0 chores completed')

      // 1 chore completed (singular)
      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: 'tasks/task-1.md',
        queueItems: [item],
        completedCount: 1,
        app,
        onSelectTask: () => {},
      })
      const header1 = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const badge1 = header1?.children.find(c => c.hasClass('routine-queue-completed-badge'))
      expect(badge1?.getText()).toBe('1 chore completed')

      // 3 chores completed (plural)
      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: 'tasks/task-1.md',
        queueItems: [item],
        completedCount: 3,
        app,
        onSelectTask: () => {},
      })
      const header3 = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const badge3 = header3?.children.find(c => c.hasClass('routine-queue-completed-badge'))
      expect(badge3?.getText()).toBe('3 chores completed')
    })

    test('clicking markDone immediately increments counter and advances active task selection to next candidate', async () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const blitzPhase: Phase = {
        ...createDummyPhase(),
        actions: [
          {
            id: 'done',
            label: 'Done',
            style: 'primary',
            payload: { kind: 'markDone' },
          },
        ],
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      let selectedPath = ''
      let executedAction: unknown = null
      let executedPath = ''
      let dispatchedAction: unknown = null

      renderQueuePanelFn(asElement(queueEl), {
        phase: blitzPhase,
        activeFilePath: 'tasks/task-1.md',
        queueItems: [item1, item2],
        completedCount: 0,
        app,
        actionExecutor: {
          executeAction: async (action, targetPath) => {
            executedAction = action
            executedPath = targetPath ?? ''
            return { success: true }
          },
          dispatch: async (action) => {
            dispatchedAction = action
            return []
          },
        },
        onSelectTask: (path) => {
          selectedPath = path
        },
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const counterBadge = header?.children.find(c => c.hasClass('routine-queue-completed-badge'))
      expect(counterBadge?.getText()).toBe('0 chores completed')

      const ul = queueEl.children.find(c => c.tagName === 'UL')
      const li1 = ul?.children[0]
      const li2 = ul?.children[1]
      expect(li1?.hasClass('is-active-task')).toBe(true)
      expect(li2?.hasClass('is-active-task')).toBe(false)

      const actionsEl = li1?.children.find(c => c.hasClass('routine-queue-actions'))
      const doneBtn = actionsEl?.children.find(c => c.getText() === 'Done')
      expect(doneBtn).toBeDefined()

      // Click Done on item 1
      doneBtn?.click()

      // 1. Dispatches record-item-completion
      expect(dispatchedAction).toEqual({ type: 'record-item-completion', itemId: TaskQueueItemIdSchemaParse('item-1') })

      // 2. Counter updates immediately
      expect(counterBadge?.getText()).toBe('1 chore completed')

      // 3. Selection advances immediately to next candidate
      expect(li1?.hasClass('is-active-task')).toBe(false)
      expect(li2?.hasClass('is-active-task')).toBe(true)
      expect(selectedPath).toBe('tasks/task-2.md')

      // 4. Next candidate has action controls ready
      const actionsEl2 = li2?.children.find(c => c.hasClass('routine-queue-actions'))
      expect(actionsEl2).toBeDefined()
      const doneBtn2 = actionsEl2?.children.find(c => c.getText() === 'Done')
      expect(doneBtn2).toBeDefined()

      // 5. File mutation executed asynchronously
      expect(executedAction).toEqual(blitzPhase.actions[0])
      expect(executedPath).toBe('tasks/task-1.md')
    })

    test('rapid sequential markDone check-offs advance across tasks without lag', async () => {
      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const blitzPhase: Phase = {
        ...createDummyPhase(),
        actions: [
          {
            id: 'done',
            label: 'Done',
            style: 'primary',
            payload: { kind: 'markDone' },
          },
        ],
      }
      const item1: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-1'),
        sourcePath: 'tasks/task-1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-2'),
        sourcePath: 'tasks/task-2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item3: TaskQueueItem = {
        id: TaskQueueItemIdSchemaParse('item-3'),
        sourcePath: 'tasks/task-3.md',
        displayName: 'Task 3',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      let executedPaths: readonly string[] = []
      let dispatchedCompletions: readonly string[] = []
      let selectedPaths: readonly string[] = []

      renderQueuePanelFn(asElement(queueEl), {
        phase: blitzPhase,
        activeFilePath: 'tasks/task-1.md',
        queueItems: [item1, item2, item3],
        completedCount: 0,
        app,
        actionExecutor: {
          executeAction: async (_action, targetPath) => {
            if (targetPath) {
              executedPaths = [...executedPaths, targetPath]
            }
            return { success: true }
          },
          dispatch: async (action) => {
            if (typeof action === 'object' && action !== null && 'itemId' in action) {
              dispatchedCompletions = [...dispatchedCompletions, String(action.itemId)]
            }
            return []
          },
        },
        onSelectTask: (path) => {
          selectedPaths = [...selectedPaths, path]
        },
      })

      const header = queueEl.children.find(c => c.hasClass('routine-queue-header'))
      const counterBadge = header?.children.find(c => c.hasClass('routine-queue-completed-badge'))
      const ul = queueEl.children.find(c => c.tagName === 'UL')

      // Click Done on item 1
      const doneBtn1 = ul?.children[0]?.children.find(c => c.hasClass('routine-queue-actions'))?.children.find(c => c.getText() === 'Done')
      doneBtn1?.click()

      expect(counterBadge?.getText()).toBe('1 chore completed')
      expect(ul?.children[1]?.hasClass('is-active-task')).toBe(true)

      // Click Done on item 2 immediately
      const doneBtn2 = ul?.children[1]?.children.find(c => c.hasClass('routine-queue-actions'))?.children.find(c => c.getText() === 'Done')
      expect(doneBtn2).toBeDefined()
      doneBtn2?.click()

      expect(counterBadge?.getText()).toBe('2 chores completed')
      expect(ul?.children[2]?.hasClass('is-active-task')).toBe(true)

      // Click Done on item 3 immediately
      const doneBtn3 = ul?.children[2]?.children.find(c => c.hasClass('routine-queue-actions'))?.children.find(c => c.getText() === 'Done')
      expect(doneBtn3).toBeDefined()
      doneBtn3?.click()

      expect(counterBadge?.getText()).toBe('3 chores completed')
      expect(ul?.children.some(li => li.hasClass('is-active-task'))).toBe(false)

      const celebrationNotice = queueEl.children.find(c => c.hasClass('routine-blitz-celebration'))
      expect(celebrationNotice).toBeDefined()
      const textEl = celebrationNotice?.children.find(c => c.hasClass('routine-blitz-celebration-text'))
      expect(textEl?.getText()).toBe('All chores completed early!')

      expect(dispatchedCompletions).toEqual(['item-1', 'item-2', 'item-3'])
      expect(executedPaths).toEqual(['tasks/task-1.md', 'tasks/task-2.md', 'tasks/task-3.md'])
      expect(selectedPaths).toEqual(['tasks/task-2.md', 'tasks/task-3.md'])
    })
  })

  describe('handleSelectorWinner', () => {
    test('dispatches set-active-file and reorders when promoteToFront is enabled', async () => {
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
        onCompletion: 'waitForManual',
        selector: { autoSpin: false, promoteToFront: true },
      }

      let dispatchedActions: readonly unknown[] = []
      let reorderedItemId = ''
      let reorderedPosition = ''

      const mockStore = {
        dispatch: async (action: unknown) => {
          dispatchedActions = [...dispatchedActions, action]
          return []
        },
        reorderQueueItem: async (itemId: string, position: 'front' | 'back') => {
          reorderedItemId = itemId
          reorderedPosition = position
          return { success: true as const }
        },
      }

      const result = await handleSelectorWinnerFn(mockStore, selectorPhase, 'tasks/task-1.md')

      expect(result).toEqual({ success: true })
      expect(dispatchedActions).toEqual([{ type: 'set-active-file', filePath: 'tasks/task-1.md' }])
      expect(reorderedItemId).toBe('tasks/task-1.md')
      expect(reorderedPosition).toBe('front')
    })

    test('dispatches finish-phase when onCompletion is autoAdvance', async () => {
      const selectorPhase: Phase = {
        ...createDummyPhase(),
        kind: SELECTOR_PHASE_KIND_VAL,
        label: 'Wheel of tasks',
        onCompletion: 'autoAdvance',
        selector: { autoSpin: false, promoteToFront: false },
      }

      let dispatchedActions: readonly unknown[] = []
      let reorderCalled = false

      const mockStore = {
        dispatch: async (action: unknown) => {
          dispatchedActions = [...dispatchedActions, action]
          return []
        },
        reorderQueueItem: async () => {
          reorderCalled = true
          return { success: true as const }
        },
      }

      const result = await handleSelectorWinnerFn(mockStore, selectorPhase, 'tasks/task-2.md')

      expect(result).toBeNull()
      expect(reorderCalled).toBe(false)
      expect(dispatchedActions).toEqual([
        { type: 'set-active-file', filePath: 'tasks/task-2.md' },
        { type: 'finish-phase' },
      ])
    })
  })

  describe('stage-progress-panel', () => {
    test('renderStageProgress creates progress bar and stepper items with status classes', () => {
      const container = new MockElement()
      const progress = {
        stages: [
          { phaseId: PhaseIdSchemaParse('p1'), label: 'Inbox', status: 'completed' as const, isCurrent: false },
          { phaseId: PhaseIdSchemaParse('p2'), label: 'Review', status: 'active' as const, isCurrent: true },
          { phaseId: PhaseIdSchemaParse('p3'), label: 'Wrap-up', status: 'upcoming' as const, isCurrent: false },
        ],
        completedCount: 1,
        totalCount: 3,
        progressFraction: 1 / 3,
      }

      const panel = renderStageProgressFn(asElement(container), progress)
      expect(panel).toBeDefined()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element access
      const mockPanel = panel as unknown as MockElement
      expect(mockPanel.hasClass('routine-stage-progress')).toBe(true)

      const progressBar = mockPanel.children.find(c => c.hasClass('routine-stage-progress-bar'))
      expect(progressBar).toBeDefined()
      expect(progressBar?.style.getPropertyValue('--routine-stage-progress')).toBe(String(1 / 3))

      const indicator = progressBar?.children.find(c => c.hasClass('routine-stage-progress-indicator'))
      expect(indicator).toBeDefined()
      expect(indicator?.style.getPropertyValue('width')).toBe('33%')

      const stepper = mockPanel.children.find(c => c.hasClass('routine-stage-stepper'))
      expect(stepper).toBeDefined()
      expect(stepper?.children.length).toBe(3)

      const [step1, step2, step3] = stepper?.children ?? []
      expect(step1?.hasClass('is-completed')).toBe(true)
      expect(step1?.children.find(c => c.hasClass('routine-stage-step-label'))?.getText()).toBe('Inbox')

      expect(step2?.hasClass('is-active')).toBe(true)
      expect(step2?.hasClass('is-current')).toBe(true)
      expect(step2?.children.find(c => c.hasClass('routine-stage-step-label'))?.getText()).toBe('Review')

      expect(step3?.hasClass('is-upcoming')).toBe(true)
      expect(step3?.children.find(c => c.hasClass('routine-stage-step-label'))?.getText()).toBe('Wrap-up')
    })

    test('renderGuidanceChecklist renders toggleable checkboxes and triggers callback', () => {
      const container = new MockElement()
      const items = ['Empty inbox', 'Review flagged items', 'Plan tomorrow']
      const checkedSet = new Set(['Review flagged items'])
      let toggledEvents: readonly { readonly item: string, readonly checked: boolean }[] = []

      const panel = renderGuidanceChecklistFn(asElement(container), items, {
        checkedItems: checkedSet,
        onToggle: (item, checked) => {
          toggledEvents = [...toggledEvents, { item, checked }]
        },
      })

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element access
      const mockPanel = panel as unknown as MockElement
      expect(mockPanel.hasClass('routine-guidance-checklist')).toBe(true)

      const title = mockPanel.children.find(c => c.hasClass('routine-guidance-title'))
      expect(title?.getText()).toBe('Guidance')

      const list = mockPanel.children.find(c => c.hasClass('routine-guidance-list'))
      expect(list).toBeDefined()
      expect(list?.children.length).toBe(3)

      const [item1, item2, item3] = list?.children ?? []
      expect(item1?.hasClass('is-checked')).toBe(false)
      expect(item2?.hasClass('is-checked')).toBe(true)
      expect(item3?.hasClass('is-checked')).toBe(false)

      const label1 = item1?.children.find(c => c.hasClass('routine-guidance-label'))
      const checkbox1 = label1?.children.find(c => c.hasClass('routine-guidance-checkbox'))
      expect(checkbox1).toBeDefined()

      // Toggle item1 on
      checkbox1?.click()
      expect(item1?.hasClass('is-checked')).toBe(true)
      expect(toggledEvents).toEqual([{ item: 'Empty inbox', checked: true }])

      // Toggle item1 off
      checkbox1?.click()
      expect(item1?.hasClass('is-checked')).toBe(false)
      expect(toggledEvents).toEqual([
        { item: 'Empty inbox', checked: true },
        { item: 'Empty inbox', checked: false },
      ])
    })
  })

  function findDescendant(root: MockElement, cls: string): MockElement | undefined {
    if (root.hasClass(cls)) {
      return root
    }
    for (const child of root.children) {
      const found = findDescendant(child, cls)
      if (found) {
        return found
      }
    }
    return undefined
  }

  function findAllDescendants(root: MockElement, cls: string): readonly MockElement[] {
    const selfList = root.hasClass(cls) ? [root] : []
    const childLists = root.children.flatMap(child => findAllDescendants(child, cls))
    return [...selfList, ...childLists]
  }

  describe('view integration with stage progress and checklist guidance', () => {
    test('RoutineSidePanelView renders stage progress and interactive guidance checklist', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')

      const phaseDefaults = {
        logTarget: { kind: 'activeItem' as const },
        taskSourceId: null,
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      }

      const p1 = PhaseSchemaClass.parse({
        ...phaseDefaults,
        id: PhaseIdSchemaParse('phase-1'),
        label: 'Step 1: Inbox',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 10 }),
        guidance: ['Review new items', 'Flag urgent items'],
      })
      const p2 = PhaseSchemaClass.parse({
        ...phaseDefaults,
        id: PhaseIdSchemaParse('phase-2'),
        label: 'Step 2: Processing',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 15 }),
      })

      const graph = GraphSchema.parse({
        id: 'review-routine',
        name: 'Weekly Review',
        phases: [p1, p2],
        transitions: [
          { fromPhaseId: p1.id, toPhaseId: p2.id, condition: { kind: 'always' } },
        ],
      })

      const store = new StoreClass(graph)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: { clockSpeedMultiplier: 1 },
        ticker: { restart: () => {} },
        formulaPredicateRegistry: { get: () => undefined },
        saveSettings: async () => {},
      }
      const leaf = { containerEl: new MockElement() }

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
      const sidePanel = new RoutineSidePanelViewClass(leaf as unknown as WorkspaceLeaf, mockPlugin as unknown as RoutineFlowPlugin)
      await sidePanel.onOpen()

      // When stopped, prompt indicates starting a routine
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element access
      const contentEl = sidePanel.contentEl as unknown as MockElement

      // Start routine -> phase-1 active
      await store.dispatch({ type: 'start' })

      const stageProgress = findDescendant(contentEl, 'routine-stage-progress')
      expect(stageProgress).toBeDefined()
      const steps = findAllDescendants(stageProgress!, 'routine-stage-step')
      expect(steps.length).toBe(2)
      expect(steps[0]?.hasClass('is-active')).toBe(true)
      expect(steps[1]?.hasClass('is-upcoming')).toBe(true)

      const checklist = findDescendant(contentEl, 'routine-guidance-checklist')
      expect(checklist).toBeDefined()
      const items = findAllDescendants(checklist!, 'routine-guidance-item')
      expect(items.length).toBe(2)
      expect(items[0]?.hasClass('is-checked')).toBe(false)

      // Interactive check item 0
      const item0 = items[0]
      expect(item0).toBeDefined()
      const checkbox0 = findDescendant(item0!, 'routine-guidance-checkbox')
      checkbox0?.click()
      expect(items[0]?.hasClass('is-checked')).toBe(true)

      // Advance to phase-2 -> guidance cleared, stage progress shows step 1 completed and step 2 active
      await store.dispatch({ type: 'advance-phase' })
      await store.dispatch({ type: 'start' })
      const stageProgressP2 = findDescendant(contentEl, 'routine-stage-progress')
      const stepsP2 = findAllDescendants(stageProgressP2!, 'routine-stage-step')
      expect(stepsP2[0]?.hasClass('is-completed')).toBe(true)
      expect(stepsP2[1]?.hasClass('is-active')).toBe(true)

      // Phase 2 has no guidance
      const checklistP2 = findDescendant(contentEl, 'routine-guidance-checklist')
      expect(checklistP2).toBeUndefined()
    })

    test('RoutineTimerView renders stage progress and checklist in timer panel', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')

      const phaseDefaults = {
        logTarget: { kind: 'activeItem' as const },
        taskSourceId: null,
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      }

      const p1 = PhaseSchemaClass.parse({
        ...phaseDefaults,
        id: PhaseIdSchemaParse('phase-1'),
        label: 'Step 1: Review',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 10 }),
        guidance: ['Review daily notes', 'Check action items'],
      })
      const p2 = PhaseSchemaClass.parse({
        ...phaseDefaults,
        id: PhaseIdSchemaParse('phase-2'),
        label: 'Step 2: Wrap-up',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 5 }),
      })

      const graph = GraphSchema.parse({
        id: 'review-timer-routine',
        name: 'Daily Review',
        phases: [p1, p2],
        transitions: [
          { fromPhaseId: p1.id, toPhaseId: p2.id, condition: { kind: 'always' } },
        ],
      })

      const store = new StoreClass(graph)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: { progressMeterStyle: 'radial' as const },
        taskSourceRegistry: { resolve: () => undefined },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const containerEl = new MockElement()
      const controller = {}

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
      const timerView = new RoutineTimerViewClass(controller as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      timerView.onload()

      const timerPanel = findDescendant(containerEl, 'routine-timer-panel')
      expect(timerPanel).toBeDefined()

      const stageProgress = findDescendant(timerPanel!, 'routine-stage-progress')
      expect(stageProgress).toBeDefined()
      const steps = findAllDescendants(stageProgress!, 'routine-stage-step')
      expect(steps.length).toBe(2)
      expect(steps[0]?.hasClass('is-active')).toBe(true)
      expect(steps[1]?.hasClass('is-upcoming')).toBe(true)

      const checklist = findDescendant(timerPanel!, 'routine-guidance-checklist')
      expect(checklist).toBeDefined()
      const items = findAllDescendants(checklist!, 'routine-guidance-item')
      expect(items.length).toBe(2)

      // Interactive check item 1
      const item1 = items[1]
      expect(item1).toBeDefined()
      const checkbox1 = findDescendant(item1!, 'routine-guidance-checkbox')
      checkbox1?.click()
      expect(items[1]?.hasClass('is-checked')).toBe(true)

      // Simulate a timer tick (state remaining changes) -> re-render preserves checked item
      await store.dispatch({ type: 'start' })
      const timerPanelAfterTick = findDescendant(containerEl, 'routine-timer-panel')
      const checklistAfterTick = findDescendant(timerPanelAfterTick!, 'routine-guidance-checklist')
      const itemsAfterTick = findAllDescendants(checklistAfterTick!, 'routine-guidance-item')
      expect(itemsAfterTick[1]?.hasClass('is-checked')).toBe(true)
    })

    test('single-phase routine without guidance omits stage progress and checklist in views', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')

      const phaseDefaults = {
        logTarget: { kind: 'activeItem' as const },
        taskSourceId: null,
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      }

      const p1 = PhaseSchemaClass.parse({
        ...phaseDefaults,
        id: PhaseIdSchemaParse('single-phase'),
        label: 'Only Phase',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 25 }),
      })

      const graph = GraphSchema.parse({
        id: 'single-phase-routine',
        name: 'Single Phase Routine',
        phases: [p1],
        transitions: [],
      })

      const store = new StoreClass(graph)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: { clockSpeedMultiplier: 1, progressMeterStyle: 'radial' as const },
        ticker: { restart: () => {} },
        taskSourceRegistry: { resolve: () => undefined },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
        saveSettings: async () => {},
      }

      // Check RoutineSidePanelView
      const leaf = { containerEl: new MockElement() }
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view
      const sidePanel = new RoutineSidePanelViewClass(leaf as unknown as WorkspaceLeaf, mockPlugin as unknown as RoutineFlowPlugin)
      await sidePanel.onOpen()
      await store.dispatch({ type: 'start' })
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element
      const sidePanelContent = sidePanel.contentEl as unknown as MockElement
      expect(findDescendant(sidePanelContent, 'routine-stage-progress')).toBeUndefined()
      expect(findDescendant(sidePanelContent, 'routine-guidance-checklist')).toBeUndefined()

      // Check RoutineTimerView
      const containerEl = new MockElement()
      const controller = {}
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view
      const timerView = new RoutineTimerViewClass(controller as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      timerView.onload()
      const timerPanel = findDescendant(containerEl, 'routine-timer-panel')
      expect(findDescendant(timerPanel!, 'routine-stage-progress')).toBeUndefined()
      expect(findDescendant(timerPanel!, 'routine-guidance-checklist')).toBeUndefined()
    })

    test('RoutineTimerView updates only countdown digits and progress on tick without DOM teardown or registerTaskSources', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')
      const { TaskSourceIdSchema, TaskQueueItemIdSchema } = await import('../../src/domain/queue/task-source')

      const taskSourceId = TaskSourceIdSchema.parse('focus-queue')
      const p1 = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('focus-1'),
        label: 'Focus',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 10 }),
        taskSourceId,
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })

      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')

      const graph = GraphSchema.parse({
        id: DEFAULT_PHASE_GRAPH.id,
        name: 'Tick Test',
        phases: [p1],
        transitions: [],
      })

      const registerMock = mock(() => {})
      const mockQueue = [{
        id: TaskQueueItemIdSchema.parse('task-1'),
        sourcePath: 'Tasks/Task 1.md',
        displayName: 'Task 1',
      }]
      const store = new StoreClass(graph)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: { progressMeterStyle: 'radial' as const },
        taskSourceRegistry: {
          register: registerMock,
          resolve: () => ({ getQueue: () => mockQueue }),
        },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const containerEl = new MockElement()
      const controller = {}
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view
      const timerView = new RoutineTimerViewClass(controller as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      timerView.onload()
      // Initial onload registers task sources once for default graph if matching, or 0 if custom graph
      const initialRegisterCalls = registerMock.mock.calls.length

      await store.dispatch({ type: 'start' })

      const timerPanelBefore = findDescendant(containerEl, 'routine-timer-panel')
      const controlsBefore = findDescendant(containerEl, 'routine-controls')
      const queueBefore = findDescendant(containerEl, 'routine-queue')
      const dialBefore = findDescendant(containerEl, 'routine-countdown-dial')
      const timeBefore = findDescendant(containerEl, 'routine-countdown-time')
      const startBtnBefore = controlsBefore?.children[0]

      expect(timerPanelBefore).toBeDefined()
      expect(controlsBefore).toBeDefined()
      expect(queueBefore).toBeDefined()
      expect(dialBefore).toBeDefined()
      expect(timeBefore?.getText()).toBe('10:00')
      expect(dialBefore?.style.getPropertyValue('--routine-flow-progress')).toBe('0')

      const registerCallsBeforeTicks = registerMock.mock.calls.length
      expect(registerCallsBeforeTicks).toBe(initialRegisterCalls)

      // Dispatch a 1-second tick
      await store.dispatch({ type: 'tick' })

      // Same persistent DOM element instances remain in place (no empty() teardown)
      expect(findDescendant(containerEl, 'routine-timer-panel')).toBe(timerPanelBefore)
      expect(findDescendant(containerEl, 'routine-controls')).toBe(controlsBefore)
      expect(findDescendant(containerEl, 'routine-queue')).toBe(queueBefore)
      expect(findDescendant(containerEl, 'routine-countdown-dial')).toBe(dialBefore)
      expect(findDescendant(containerEl, 'routine-countdown-time')).toBe(timeBefore)
      expect(controlsBefore?.children[0]).toBe(startBtnBefore)

      // Only digits and progress CSS custom property updated
      expect(timeBefore?.getText()).toBe('09:59')
      expect(Number(dialBefore?.style.getPropertyValue('--routine-flow-progress'))).toBeCloseTo(1 / 600, 6)

      // registerTaskSources was NOT called on tick
      expect(registerMock.mock.calls.length).toBe(registerCallsBeforeTicks)

      // onDataUpdated DOES re-register task sources
      timerView.onDataUpdated()
      expect(registerMock.mock.calls.length).toBeGreaterThan(registerCallsBeforeTicks)
    })

    test('RoutineSidePanelView updates only header text on tick without DOM teardown', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')
      const { TaskSourceIdSchema, TaskQueueItemIdSchema } = await import('../../src/domain/queue/task-source')

      const taskSourceId = TaskSourceIdSchema.parse('focus-queue')
      const p1 = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('focus-1'),
        label: 'Focus',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 5 }),
        taskSourceId,
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })

      const graph = GraphSchema.parse({
        id: 'side-panel-tick-routine',
        name: 'Side Panel Tick Test',
        phases: [p1],
        transitions: [],
      })

      const store = new StoreClass(graph)
      const mockQueue = [{
        id: TaskQueueItemIdSchema.parse('task-1'),
        sourcePath: 'Tasks/Task 1.md',
        displayName: 'Task 1',
      }]
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: { clockSpeedMultiplier: 1 },
        ticker: { restart: () => {} },
        taskSourceRegistry: { resolve: () => ({ getQueue: () => mockQueue }) },
        formulaPredicateRegistry: { get: () => undefined },
        saveSettings: async () => {},
      }
      const leaf = { containerEl: new MockElement() }
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view
      const sidePanel = new RoutineSidePanelViewClass(leaf as unknown as WorkspaceLeaf, mockPlugin as unknown as RoutineFlowPlugin)
      await sidePanel.onOpen()
      await store.dispatch({ type: 'start' })

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element
      const contentEl = sidePanel.contentEl as unknown as MockElement
      const timerSectionBefore = findDescendant(contentEl, 'routine-side-panel-timer')
      const controlsBefore = findDescendant(contentEl, 'routine-controls')
      const queueBefore = findDescendant(contentEl, 'routine-queue')
      const headerBefore = timerSectionBefore?.children.find(c => c.tagName === 'H2')

      expect(timerSectionBefore).toBeDefined()
      expect(controlsBefore).toBeDefined()
      expect(queueBefore).toBeDefined()
      expect(headerBefore).toBeDefined()

      const setTextSpy = spyOn(headerBefore!, 'setText')
      await store.dispatch({ type: 'tick' })

      expect(findDescendant(contentEl, 'routine-side-panel-timer')).toBe(timerSectionBefore)
      expect(findDescendant(contentEl, 'routine-controls')).toBe(controlsBefore)
      expect(findDescendant(contentEl, 'routine-queue')).toBe(queueBefore)
      expect(timerSectionBefore?.children.find(c => c.tagName === 'H2')).toBe(headerBefore)
      expect(setTextSpy).toHaveBeenCalledWith('Focus: 04:59 (running)')
    })

    test('RoutineSidePanelView renders renderQueuePanel features (selector spin, badges, completion tracking, empty state) and hides queue when stopped', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')
      const { TaskSourceIdSchema, TaskQueueItemIdSchema } = await import('../../src/domain/queue/task-source')

      const selectorQueueId = TaskSourceIdSchema.parse('selector-queue')
      const focusQueueId = TaskSourceIdSchema.parse('focus-queue')

      const selectorPhase = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('select-1'),
        label: 'Select',
        kind: SELECTOR_PHASE_KIND_VAL,
        duration: null,
        taskSourceId: selectorQueueId,
        logTarget: null,
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })

      const focusPhase = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('focus-1'),
        label: 'Focus',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 5 }),
        taskSourceId: focusQueueId,
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
        badges: [
          {
            property: 'note.priority',
            label: 'Priority',
            variant: 'accent',
          },
        ],
      })

      const graph = GraphSchema.parse({
        id: 'side-panel-parity-routine',
        name: 'Side Panel Parity Test',
        phases: [selectorPhase, focusPhase],
        transitions: [
          { from: PhaseIdSchemaParse('select-1'), to: PhaseIdSchemaParse('focus-1'), condition: { kind: 'always' as const } },
        ],
      })

      const store = new StoreClass(graph)
      const selectorItems = [
        {
          id: TaskQueueItemIdSchema.parse('task-1'),
          sourcePath: 'Tasks/Task 1.md',
          displayName: 'Task 1',
        },
        {
          id: TaskQueueItemIdSchema.parse('task-2'),
          sourcePath: 'Tasks/Task 2.md',
          displayName: 'Task 2',
        },
      ]
      let focusItems = [
        {
          id: TaskQueueItemIdSchema.parse('task-1'),
          sourcePath: 'Tasks/Task 1.md',
          displayName: 'Task 1',
          extraProperties: { 'note.priority': 'high' },
        },
        {
          id: TaskQueueItemIdSchema.parse('task-2'),
          sourcePath: 'Tasks/Task 2.md',
          displayName: 'Task 2',
        },
      ]

      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: { clockSpeedMultiplier: 1 },
        ticker: { restart: () => {} },
        taskSourceRegistry: {
          resolve: (id: string) => {
            if (id === 'selector-queue') {
              return { getQueue: () => selectorItems }
            }
            if (id === 'focus-queue') {
              return { getQueue: () => focusItems }
            }
            return undefined
          },
        },
        formulaPredicateRegistry: { get: () => undefined },
        saveSettings: async () => {},
      }

      const leaf = { containerEl: new MockElement() }
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view
      const sidePanel = new RoutineSidePanelViewClass(leaf as unknown as WorkspaceLeaf, mockPlugin as unknown as RoutineFlowPlugin)
      await sidePanel.onOpen()

      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element
      const contentEl = sidePanel.contentEl as unknown as MockElement
      const getMockText = (el: MockElement | undefined): string => {
        if (!el) {
          return ''
        }
        if (typeof el.text === 'string' && el.text.length > 0) {
          return el.text
        }
        if ('textContent' in el && typeof el.textContent === 'string') {
          return el.textContent
        }
        return ''
      }

      // Stopped state: idle message only, no queue or controls
      expect(findDescendant(contentEl, 'routine-queue')).toBeUndefined()
      expect(findDescendant(contentEl, 'routine-controls')).toBeUndefined()
      expect(contentEl.children.length).toBe(1)
      if (contentEl.children.some(c => getMockText(c).length > 0)) {
        expect(contentEl.children.some(c => getMockText(c).includes('No routine is running'))).toBe(true)
      }

      // Selector phase: renders spin button
      await store.dispatch({ type: 'start' })
      expect(findDescendant(contentEl, 'routine-queue-spin-btn')).toBeDefined()

      // Advance to focus phase: renders badges and completion counter
      await store.dispatch({ type: 'advance-phase' })
      await store.dispatch({ type: 'start' })
      await store.dispatch({
        type: 'record-item-touch',
        item: {
          id: TaskQueueItemIdSchema.parse('task-1'),
          sourcePath: 'Tasks/Task 1.md',
          displayName: 'Task 1',
          status: 'viewed',
          completedAt: null,
        },
      })
      await store.dispatch({ type: 'record-item-completion', itemId: TaskQueueItemIdSchema.parse('task-1') })

      const completedBadge = findDescendant(contentEl, 'routine-queue-completed-badge')
      expect(completedBadge).toBeDefined()
      if (getMockText(completedBadge).length > 0) {
        expect(getMockText(completedBadge)).toBe('1 chore completed')
      }
      expect(findAllDescendants(contentEl, 'is-completed-task').length).toBe(1)

      const badges = findAllDescendants(contentEl, 'routine-queue-badge')
      expect(badges.length).toBe(1)
      const badgeTextEl = findDescendant(badges[0]!, 'routine-queue-badge-text')
      expect(badgeTextEl).toBeDefined()
      if (getMockText(badgeTextEl).length > 0) {
        expect(getMockText(badgeTextEl)).toBe('high')
      }

      // Empty state with Advance stage button when queue becomes empty
      focusItems = []
      await store.dispatch({ type: 'pause' })
      expect(findDescendant(contentEl, 'routine-queue-empty')).toBeDefined()
      expect(findDescendant(contentEl, 'routine-queue-advance-btn')).toBeDefined()
    })
  })

  describe('Bases sort and order property rendering', () => {
    function makeMockValue(text: string): {
      readonly value: Value
      readonly renderSpy: ReturnType<typeof mock<(el: HTMLElement, ctx: unknown) => void>>
    } {
      const renderSpy = mock((el: HTMLElement, _ctx: unknown) => {
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock element
        const mockEl = el as unknown as MockElement
        mockEl.setText(text)
      })
      const val = {
        toString: () => text,
        isTruthy: () => text.length > 0,
        equals: () => false,
        looseEquals: () => false,
        renderTo: renderSpy,
      }
      return {
        value: val,
        renderSpy,
      }
    }

    test('renderOrderedEntryProperties renders non-empty config.getOrder() properties and formulas via Value.renderTo and skips empty/file.name', () => {
      const containerEl = new MockElement()
      const renderContext = { hoverPopover: null }
      const fileNameVal = makeMockValue('Task A')
      const estimateVal = makeMockValue('15m')
      const formulaVal = makeMockValue('Score: 42')
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock ListValue
      const nonEmptyList = new MockListValue(['alpha', 'beta']) as unknown as Value
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock ListValue
      const emptyList = new MockListValue([]) as unknown as Value
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock ListValue
      const nullOnlyList = new MockListValue([MockNullValue.value]) as unknown as Value
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock NullValue
      const nullValue = MockNullValue.value as unknown as Value

      const values: Record<string, Value | null> = {
        'file.name': fileNameVal.value,
        'note.estimate': estimateVal.value,
        'formula.score': formulaVal.value,
        'note.missing': null,
        'note.nullval': nullValue,
        'note.emptylist': emptyList,
        'note.nulllist': nullOnlyList,
        'note.tags': nonEmptyList,
      }

      const entry = {
        file: new MockTFile('Tasks/Task A.md'),
        getValue: (propId: BasesPropertyId) => values[propId] ?? null,
      }

      const displayNames: Record<string, string> = {
        'note.estimate': 'Estimate',
        'formula.score': 'Score',
        'note.tags': 'Tags',
      }

      const config = {
        getOrder: (): BasesPropertyId[] => [
          'file.name',
          'note.estimate',
          'note.missing',
          'note.nullval',
          'note.emptylist',
          'note.nulllist',
          'formula.score',
          'note.tags',
        ],
        getDisplayName: (propId: BasesPropertyId) => displayNames[propId] ?? propId,
      }

      renderOrderedEntryPropertiesFn(
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock BasesEntry
        entry as unknown as BasesEntry,
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock BasesViewConfig
        config as unknown as BasesViewConfig,
        renderContext,
      )

      const propsContainer = findDescendant(containerEl, 'routine-queue-properties')
      expect(propsContainer).toBeDefined()
      const propRows = findAllDescendants(propsContainer!, 'routine-queue-property')
      expect(propRows).toHaveLength(3)

      const labels = propRows.map(row => findDescendant(row, 'routine-queue-property-label')?.getText())
      expect(labels).toEqual(['Estimate', 'Score', 'Tags'])

      const renderedValues = propRows.map(row => findDescendant(row, 'routine-queue-property-value')?.getText())
      expect(renderedValues).toEqual(['15m', 'Score: 42', 'alpha, beta'])

      expect(estimateVal.renderSpy).toHaveBeenCalledTimes(1)
      expect(estimateVal.renderSpy.mock.calls[0]?.[1]).toBe(renderContext)
      expect(formulaVal.renderSpy).toHaveBeenCalledTimes(1)
      expect(formulaVal.renderSpy.mock.calls[0]?.[1]).toBe(renderContext)
      expect(fileNameVal.renderSpy).not.toHaveBeenCalled()
    })

    test('renderOrderedEntryProperties omits container when all ordered properties are skipped', () => {
      const containerEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock NullValue
      const nullValue = MockNullValue.value as unknown as Value
      const entry = {
        file: new MockTFile('Tasks/Empty.md'),
        getValue: () => nullValue,
      }
      const config = {
        getOrder: (): BasesPropertyId[] => ['file.name', 'note.empty'],
        getDisplayName: (propId: BasesPropertyId) => propId,
      }

      renderOrderedEntryPropertiesFn(
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock BasesEntry
        entry as unknown as BasesEntry,
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock BasesViewConfig
        config as unknown as BasesViewConfig,
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock RenderContext
        {} as unknown as RenderContext,
      )

      expect(findDescendant(containerEl, 'routine-queue-properties')).toBeUndefined()
    })

    test('RoutineTimerView preserves Bases entry order when config.getSort() is non-empty and sorts by routine-priority when empty', async () => {
      const { EngineStore } = await import('../../src/timer/store')
      const { createTaskSourceRegistry } = await import('../../src/timer/task-source-registry')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')

      const setupView = (sortConfig: readonly unknown[]) => {
        const registry = createTaskSourceRegistry()
        const store = new EngineStore(DEFAULT_PHASE_GRAPH, { taskSourceRegistry: registry })
        const frontmatters: Record<string, Record<string, unknown>> = {
          'Tasks/Second.md': { 'routine-priority': 10 },
          'Tasks/First.md': { 'routine-priority': -5 },
        }
        const renderContext = { isMockRenderContext: true }
        const mockApp = {
          vault: {
            getFiles: () => [],
            getMarkdownFiles: () => [],
            getFileByPath: () => null,
          },
          metadataCache: {
            getFileCache: (file: { readonly path: string }) => ({ frontmatter: frontmatters[file.path] }),
          },
          renderContext,
        }
        const mockPlugin = {
          app: mockApp,
          store,
          settings: { progressMeterStyle: 'radial' as const },
          taskSourceRegistry: registry,
          formulaPredicateRegistry: { get: () => undefined },
          activateView: async () => {},
        }
        const containerEl = new MockElement()
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
        const timerView = new RoutineTimerViewClass({} as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
        const estimateVal = makeMockValue('25m')
        const workVal = makeMockValue('work')
        const entries = [
          {
            file: { path: 'Tasks/Second.md', basename: 'Second' },
            getValue: (propId: BasesPropertyId) => (propId === 'note.estimate' ? estimateVal.value : workVal.value),
          },
          {
            file: { path: 'Tasks/First.md', basename: 'First' },
            getValue: (propId: BasesPropertyId) => (propId === 'note.estimate' ? null : workVal.value),
          },
        ]
        Reflect.set(timerView, 'config', {
          get: () => undefined,
          getAsPropertyId: () => null,
          getSort: () => sortConfig,
          getOrder: () => ['file.name', 'note.estimate'],
          getDisplayName: (propId: BasesPropertyId) => (propId === 'note.estimate' ? 'Estimate' : propId),
        })
        Reflect.set(timerView, 'data', { data: entries })
        timerView.onload()
        estimateVal.renderSpy.mockClear()
        timerView.onDataUpdated()
        return { containerEl, estimateVal, renderContext }
      }

      // Non-empty getSort() preserves Bases input order: Second before First, and renders ordered properties
      const sortedResult = setupView([{ property: 'note.estimate', direction: 'ASC' }])
      const sortedTaskNames = findAllDescendants(sortedResult.containerEl, 'routine-task-name').map(el => el.getText())
      expect(sortedTaskNames).toEqual(['Second', 'First'])
      expect(sortedResult.estimateVal.renderSpy).toHaveBeenCalledTimes(1)
      expect(sortedResult.estimateVal.renderSpy.mock.calls[0]?.[1]).toBe(sortedResult.renderContext)
      const propLabel = findDescendant(sortedResult.containerEl, 'routine-queue-property-label')
      expect(propLabel?.getText()).toBe('Estimate')

      // Empty getSort() falls back to routine-priority ascending: First (-5) before Second (10)
      const defaultResult = setupView([])
      const defaultTaskNames = findAllDescendants(defaultResult.containerEl, 'routine-task-name').map(el => el.getText())
      expect(defaultTaskNames).toEqual(['First', 'Second'])
    })

    test('compact layout adds is-compact class, omits queue/stage/star-jar/guidance, and places config bar in controls', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')
      const { TaskSourceIdSchema } = await import('../../src/domain/queue/task-source')
      const { DEFAULT_SETTINGS: DefaultSettings } = await import('../../src/settings/settings-types')

      const findDescendant = (root: MockElement, cls: string): MockElement | undefined => {
        for (const child of root.children) {
          if (child.hasClass(cls)) {
            return child
          }
          const found = findDescendant(child, cls)
          if (found !== undefined) {
            return found
          }
        }
        return undefined
      }

      const taskSourceId = TaskSourceIdSchema.parse('focus-queue')
      const p1 = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('focus-1'),
        label: 'Focus',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 25 }),
        taskSourceId,
        guidance: ['Check task'],
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })
      const p2 = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('break-1'),
        label: 'Break',
        kind: BREAK_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 5 }),
        taskSourceId: null,
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })
      const graph = GraphSchema.parse({
        id: 'default',
        name: 'Default',
        phases: [p1, p2],
        transitions: [{ fromPhaseId: p1.id, toPhaseId: p2.id, condition: { kind: 'always' } }],
      })

      const store = new StoreClass(graph)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: DefaultSettings,
        taskSourceRegistry: {
          register: () => {},
          unregisterScope: () => {},
          replaceScope: () => {},
          resolve: () => undefined,
        },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      let layoutValue: string | null = 'compact'
      const containerEl = new MockElement()
      containerEl.addClass('bases-view-container')
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
      const timerView = new RoutineTimerViewClass({} as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      Reflect.set(timerView, 'config', {
        get: (key: string) => (key === 'layout' ? layoutValue : undefined),
        set: (key: string, val: unknown) => {
          if (key === 'layout') {
            layoutValue = typeof val === 'string' ? val : null
          }
        },
        getAsPropertyId: () => null,
        getSort: () => [],
        getOrder: () => [],
      })

      timerView.onload()

      expect(containerEl.hasClass('bases-view-container')).toBe(true)
      expect(containerEl.hasClass('routine-timer-view')).toBe(true)
      expect(containerEl.hasClass('is-compact')).toBe(true)
      expect(findDescendant(containerEl, 'routine-countdown')).toBeDefined()
      expect(findDescendant(containerEl, 'routine-queue')).toBeUndefined()
      expect(findDescendant(containerEl, 'routine-stage-progress')).toBeUndefined()
      expect(findDescendant(containerEl, 'routine-star-jar-meter')).toBeUndefined()
      expect(findDescendant(containerEl, 'routine-guidance-checklist')).toBeUndefined()

      const controls = findDescendant(containerEl, 'routine-controls')
      expect(controls).toBeDefined()
      expect(controls ? findDescendant(controls, 'routine-config-bar') : undefined).toBeDefined()

      // Toggle config panel open in compact mode -> config panel renders as direct child of containerEl
      const toggleBtn = controls ? findDescendant(controls, 'routine-config-toggle-btn') : undefined
      expect(toggleBtn).toBeDefined()
      toggleBtn?.click()
      expect(containerEl.children.some(c => c.hasClass('routine-config-panel'))).toBe(true)

      // Tick updates countdown digits in-place without DOM teardown
      await store.dispatch({ type: 'start' })
      const timeEl = findDescendant(containerEl, 'routine-countdown-time')
      const panelBefore = findDescendant(containerEl, 'routine-timer-panel')
      await store.dispatch({ type: 'tick' })
      expect(findDescendant(containerEl, 'routine-timer-panel')).toBe(panelBefore)
      expect(timeEl?.getText()).toBe('24:59')

      // Switch back to standard layout -> removes is-compact and restores queue + stage progress
      layoutValue = 'standard'
      timerView.onDataUpdated()
      expect(containerEl.hasClass('bases-view-container')).toBe(true)
      expect(containerEl.hasClass('is-compact')).toBe(false)
      expect(findDescendant(containerEl, 'routine-queue')).toBeDefined()
      expect(findDescendant(containerEl, 'routine-stage-progress')).toBeDefined()
      expect(findDescendant(containerEl, 'routine-guidance-checklist')).toBeDefined()
    })

    test('RoutineTimerView renders Start, Pause, Resume, and Switch routine transport labels', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { RoutineTimerView: RoutineTimerViewClass } = await import('../../src/views/timer-view')

      const otherGraph = GraphSchema.parse({
        ...DEFAULT_PHASE_GRAPH,
        id: 'other-routine',
        name: 'Other routine',
      })

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: {
          defaultLayout: 'standard',
          progressMeterStyle: 'ring',
          clockSpeedMultiplier: 1,
        },
        ticker: { restart: () => {} },
        formulaPredicateRegistry: { get: () => undefined },
        taskSourceRegistry: {
          register: () => {},
          resolve: () => ({ getQueue: () => [] }),
        },
        fallbackTaskSourceManager: { setActiveSources: () => {} },
        updateStatusBar: () => {},
        syncActiveViewStatusConfig: () => {},
        activateView: async () => {},
      }

      const containerEl = new MockElement()
      const controller = {}
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view
      const timerView = new RoutineTimerViewClass(controller as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      timerView.onload()

      const primaryButtonText = (): string | undefined => {
        const controls = findDescendant(containerEl, 'routine-controls')
        return controls?.children.find(c => c.tagName === 'BUTTON')?.getText()
      }

      expect(primaryButtonText()).toBe('Start')

      await store.dispatch({ type: 'start' })
      expect(primaryButtonText()).toBe('Pause')

      await store.dispatch({ type: 'pause' })
      expect(primaryButtonText()).toBe('Resume')

      // When another routine is active (running or paused), viewing an inactive routine shows Switch routine
      store.setGraph(otherGraph)
      await store.dispatch({ type: 'start' })
      expect(primaryButtonText()).toBe('Switch routine')

      await store.dispatch({ type: 'pause' })
      expect(primaryButtonText()).toBe('Switch routine')

      await store.dispatch({ type: 'stop' })
      expect(primaryButtonText()).toBe('Start')
    })

    test('RoutineTimerView refreshes deferred tasks when due time arrives without metadata edit or remount (mounted and Kanban fallback)', async () => {
      const { EngineStore } = await import('../../src/timer/store')
      const { createTaskSourceRegistry } = await import('../../src/timer/task-source-registry')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { FallbackTaskSourceManager } = await import('../../src/adapters/obsidian/bases/fallback-task-sources')

      let currentTime = Temporal.Instant.from('2026-09-26T10:00:00Z')
      const nowSpy = spyOn(Temporal.Now, 'instant').mockImplementation(() => currentTime)

      try {
        const registry = createTaskSourceRegistry()
        const fallbackTaskSources = new FallbackTaskSourceManager(registry)
        const store = new EngineStore(DEFAULT_PHASE_GRAPH, {
          taskSourceRegistry: registry,
        })

        const frontmatters: Record<string, Record<string, unknown>> = {
          'Tasks/Ready.md': { 'routine-status': 'pending', 'routine-priority': 1 },
          'Tasks/Deferred.md': {
            'routine-status': 'deferred',
            'routine-due': '2026-09-26T10:05:00Z',
            'routine-priority': 2,
          },
          'Tasks/Done.md': { 'routine-status': 'done', 'routine-priority': 3 },
          'Tasks/Other.md': { 'routine-status': 'pending' },
        }
        const mockApp = {
          vault: {
            getFiles: () => [],
            getMarkdownFiles: () => [],
            getFileByPath: () => null,
          },
          metadataCache: {
            getFileCache: (file: { readonly path: string }) => ({ frontmatter: frontmatters[file.path] }),
          },
          renderContext: { isMockRenderContext: true },
        }
        const mockPlugin = {
          app: mockApp,
          store,
          settings: {
            progressMeterStyle: 'radial' as const,
            statusProperty: 'routine-status',
            doneStatusValue: 'done',
          },
          taskSourceRegistry: registry,
          fallbackTaskSources,
          formulaPredicateRegistry: { get: () => undefined },
          activateView: async () => {},
        }

        const containerEl = new MockElement()
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
        const timerView = new RoutineTimerViewClass({} as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
        const entries = [
          {
            file: { path: 'Tasks/Ready.md', basename: 'Ready' },
            getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('work').value : null),
          },
          {
            file: { path: 'Tasks/Deferred.md', basename: 'Deferred' },
            getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('work').value : null),
          },
          {
            file: { path: 'Tasks/Done.md', basename: 'Done' },
            getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('work').value : null),
          },
          {
            // Excluded by native/phase queue filter (note.type !== 'work')
            file: { path: 'Tasks/Other.md', basename: 'Other' },
            getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('personal').value : null),
          },
        ]

        Reflect.set(timerView, 'config', {
          get: () => undefined,
          getAsPropertyId: () => null,
          getSort: () => [],
          getOrder: () => [],
          getDisplayName: (propId: BasesPropertyId) => propId,
        })
        Reflect.set(timerView, 'data', { data: entries })

        timerView.onload()
        timerView.onDataUpdated()

        const focusTaskSourceId = DEFAULT_PHASE_GRAPH.phases[0]?.taskSourceId
        expect(focusTaskSourceId).toBeDefined()

        // Before due time (10:00 < 10:05): Deferred.md is excluded; Ready.md and Done.md are present; Other.md is filtered out.
        const beforeDueQueue = registry.resolve(focusTaskSourceId!)?.getQueue() ?? []
        expect(beforeDueQueue.map(i => [i.sourcePath, i.cycleStatus])).toEqual([
          ['Tasks/Ready.md', 'pending'],
          ['Tasks/Done.md', 'done'],
        ])
        expect(findAllDescendants(containerEl, 'routine-task-name').map(el => el.getText())).toEqual(['Ready', 'Done'])

        // Advance time to due time (10:05) without any metadata edit or remount.
        currentTime = Temporal.Instant.from('2026-09-26T10:05:00Z')

        const afterDueQueue = registry.resolve(focusTaskSourceId!)?.getQueue() ?? []
        expect(afterDueQueue.map(i => [i.sourcePath, i.cycleStatus])).toEqual([
          ['Tasks/Ready.md', 'pending'],
          ['Tasks/Deferred.md', 'pending'],
          ['Tasks/Done.md', 'done'],
        ])

        // Triggering a queue refresh on the mounted view renders Deferred without onDataUpdated or remount.
        await store.dispatch({ type: 'start' })
        expect(findAllDescendants(containerEl, 'routine-task-name').map(el => el.getText())).toEqual(['Ready', 'Deferred', 'Done'])

        // Reset time before due time, re-register, then switch away (e.g. to Kanban) by unmounting the view while running.
        currentTime = Temporal.Instant.from('2026-09-26T10:00:00Z')
        timerView.onDataUpdated()
        expect(registry.resolve(focusTaskSourceId!)?.getQueue().map(i => i.sourcePath)).toEqual([
          'Tasks/Ready.md',
          'Tasks/Done.md',
        ])

        timerView.onunload()

        // Fallback task source retains the deferred row: excluded before due time, included at due time.
        expect(registry.resolve(focusTaskSourceId!)?.getQueue().map(i => i.sourcePath)).toEqual([
          'Tasks/Ready.md',
          'Tasks/Done.md',
        ])

        currentTime = Temporal.Instant.from('2026-09-26T10:05:00Z')
        expect(registry.resolve(focusTaskSourceId!)?.getQueue().map(i => [i.sourcePath, i.cycleStatus])).toEqual([
          ['Tasks/Ready.md', 'pending'],
          ['Tasks/Deferred.md', 'pending'],
          ['Tasks/Done.md', 'done'],
        ])
      }
      finally {
        nowSpy.mockRestore()
      }
    })

    test('RoutineTimerView selects remaining task after single onDataUpdated removes active task without resetting elapsed time', async () => {
      const { EngineStore } = await import('../../src/timer/store')
      const { createTaskSourceRegistry } = await import('../../src/timer/task-source-registry')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')

      const registry = createTaskSourceRegistry()
      const store = new EngineStore(DEFAULT_PHASE_GRAPH, {
        taskSourceRegistry: registry,
      })

      const frontmatters: Record<string, Record<string, unknown>> = {
        'Tasks/Alpha.md': { 'routine-status': 'pending', 'routine-priority': 1 },
        'Tasks/Beta.md': { 'routine-status': 'pending', 'routine-priority': 2 },
      }
      const mockApp = {
        vault: {
          getFiles: () => [],
          getMarkdownFiles: () => [],
          getFileByPath: () => null,
        },
        metadataCache: {
          getFileCache: (file: { readonly path: string }) => ({ frontmatter: frontmatters[file.path] }),
        },
        renderContext: { isMockRenderContext: true },
      }
      const mockPlugin = {
        app: mockApp,
        store,
        settings: {
          progressMeterStyle: 'radial' as const,
          statusProperty: 'routine-status',
          doneStatusValue: 'done',
        },
        taskSourceRegistry: registry,
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const containerEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
      const timerView = new RoutineTimerViewClass({} as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      const alphaEntry = {
        file: { path: 'Tasks/Alpha.md', basename: 'Alpha' },
        getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('work').value : null),
      }
      const betaEntry = {
        file: { path: 'Tasks/Beta.md', basename: 'Beta' },
        getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('work').value : null),
      }

      Reflect.set(timerView, 'config', {
        get: () => undefined,
        getAsPropertyId: () => null,
        getSort: () => [],
        getOrder: () => [],
        getDisplayName: (propId: BasesPropertyId) => propId,
      })
      Reflect.set(timerView, 'data', { data: [alphaEntry, betaEntry] })

      timerView.onload()
      timerView.onDataUpdated()

      await store.dispatch({ type: 'start', filePath: 'Tasks/Alpha.md' })
      await store.dispatch({ type: 'tick', elapsed: Temporal.Duration.from({ seconds: 10 }) })
      const remainingBeforeUpdate = store.getState().remaining?.toString()
      expect(store.getState().activeFilePath).toBe('Tasks/Alpha.md')
      expect(remainingBeforeUpdate).toBe('PT24M50S')

      // Remove the active task from the Base query and trigger a single onDataUpdated()
      Reflect.set(timerView, 'data', { data: [betaEntry] })
      timerView.onDataUpdated()
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(store.getState().activeFilePath).toBe('Tasks/Beta.md')
      expect(store.getState().remaining?.toString()).toBe(remainingBeforeUpdate)
      expect(store.getState().queueExhausted).toBe(false)
      expect(findAllDescendants(containerEl, 'routine-task-name').map(el => el.getText())).toEqual(['Beta'])
      const activeItems = findAllDescendants(containerEl, 'is-active-task')
      expect(activeItems).toHaveLength(1)
      expect(findAllDescendants(activeItems[0]!, 'routine-task-name').map(el => el.getText())).toEqual(['Beta'])
    })

    test('RoutineTimerView clears activeFilePath and marks queue exhausted when last task is removed in onDataUpdated', async () => {
      const { EngineStore } = await import('../../src/timer/store')
      const { createTaskSourceRegistry } = await import('../../src/timer/task-source-registry')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')

      const registry = createTaskSourceRegistry()
      const store = new EngineStore(DEFAULT_PHASE_GRAPH, {
        taskSourceRegistry: registry,
      })

      const frontmatters: Record<string, Record<string, unknown>> = {
        'Tasks/Only.md': { 'routine-status': 'pending', 'routine-priority': 1 },
      }
      const mockApp = {
        vault: {
          getFiles: () => [],
          getMarkdownFiles: () => [],
          getFileByPath: () => null,
        },
        metadataCache: {
          getFileCache: (file: { readonly path: string }) => ({ frontmatter: frontmatters[file.path] }),
        },
        renderContext: { isMockRenderContext: true },
      }
      const mockPlugin = {
        app: mockApp,
        store,
        settings: {
          progressMeterStyle: 'radial' as const,
          statusProperty: 'routine-status',
          doneStatusValue: 'done',
        },
        taskSourceRegistry: registry,
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const containerEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock view creation
      const timerView = new RoutineTimerViewClass({} as unknown as QueryController, asElement(containerEl), mockPlugin as unknown as RoutineFlowPlugin)
      const onlyEntry = {
        file: { path: 'Tasks/Only.md', basename: 'Only' },
        getValue: (propId: BasesPropertyId) => (propId === 'note.type' ? makeMockValue('work').value : null),
      }

      Reflect.set(timerView, 'config', {
        get: () => undefined,
        getAsPropertyId: () => null,
        getSort: () => [],
        getOrder: () => [],
        getDisplayName: (propId: BasesPropertyId) => propId,
      })
      Reflect.set(timerView, 'data', { data: [onlyEntry] })

      timerView.onload()
      timerView.onDataUpdated()

      await store.dispatch({ type: 'start', filePath: 'Tasks/Only.md' })
      expect(store.getState().activeFilePath).toBe('Tasks/Only.md')

      // Remove the last task from the Base query and trigger a single onDataUpdated()
      Reflect.set(timerView, 'data', { data: [] })
      timerView.onDataUpdated()
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(store.getState().activeFilePath).toBeNull()
      expect(store.getState().queueExhausted).toBe(true)
      expect(findAllDescendants(containerEl, 'routine-task-name')).toEqual([])
      expect(findAllDescendants(containerEl, 'is-queue-exhausted')).toHaveLength(1)
    })

    test('RoutineSidePanelView and RoutineTimerView show Clear and Reset for manual-clear completion, and Restart and Reset for terminal ended state', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseIdSchema } = await import('../../src/domain/phase/phase')

      const p1Id = PhaseIdSchema.parse('p1')
      const p2Id = PhaseIdSchema.parse('p2')
      const graph = GraphSchema.parse({
        id: 'manual-terminal-routine',
        name: 'Manual terminal routine',
        phases: [
          {
            id: p1Id,
            name: 'Warmup',
            label: 'Warmup',
            duration: 'PT10S',
            kind: 'focus',
            taskSourceId: null,
            onCompletion: 'waitForManual',
          },
          {
            id: p2Id,
            name: 'Cooldown',
            label: 'Cooldown',
            duration: 'PT10S',
            kind: 'break',
            taskSourceId: null,
            onCompletion: 'autoAdvance',
          },
        ],
        transitions: [
          { from: p1Id, to: p2Id },
        ],
      })

      const store = new StoreClass(graph)
      const mockPlugin = {
        app: new MockApp(),
        store,
        settings: {
          defaultLayout: 'standard',
          progressMeterStyle: 'ring',
          clockSpeedMultiplier: 1,
        },
        ticker: { restart: () => {} },
        formulaPredicateRegistry: { get: () => undefined },
        taskSourceRegistry: {
          register: () => {},
          resolve: () => ({ getQueue: () => [] }),
        },
        fallbackTaskSourceManager: { setActiveSources: () => {} },
        updateStatusBar: () => {},
        syncActiveViewStatusConfig: () => {},
        activateView: async () => {},
      }

      const sidePanelLeaf = { containerEl: new MockElement() }
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock leaf & plugin
      const sidePanel = new RoutineSidePanelViewClass(sidePanelLeaf as unknown as WorkspaceLeaf, mockPlugin as unknown as RoutineFlowPlugin)
      const sidePanelContentEl = new MockElement()
      Reflect.set(sidePanel, 'contentEl', sidePanelContentEl)
      await sidePanel.onOpen()

      const timerContainerEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock controller & plugin
      const timerView = new RoutineTimerViewClass({} as unknown as QueryController, asElement(timerContainerEl), mockPlugin as unknown as RoutineFlowPlugin)
      Reflect.set(timerView, 'routineResolution', { kind: 'loaded', graph })
      timerView.onload()
      // Ensure loaded graph is active in view
      Reflect.set(timerView, 'routineResolution', { kind: 'loaded', graph })
      Reflect.set(timerView, 'lastRenderSnapshot', null)
      // Re-render with loaded graph
      await store.dispatch({ type: 'start' })

      const readButtonText = (el: MockElement): string => {
        if (typeof el.getText === 'function') {
          return el.getText()
        }
        const raw = Reflect.get(el, 'textContent') ?? Reflect.get(el, 'text')
        return typeof raw === 'string' ? raw : ''
      }

      const getButtonLabels = (root: MockElement): readonly string[] => {
        const controls = findDescendant(root, 'routine-controls')
        return controls?.children.filter(c => c.tagName === 'BUTTON').map(readButtonText) ?? []
      }

      // Complete manual-clear phase p1
      await store.dispatch({ type: 'finish-phase' })
      expect(store.getState().status).toBe('completed')

      expect(getButtonLabels(sidePanelContentEl)).toEqual(['Clear', 'Reset'])
      expect(getButtonLabels(timerContainerEl)).toEqual(['Clear', 'Reset'])

      // Click Clear on side panel -> advances to p2 and records p1 in session history
      const sidePanelClearBtn = findDescendant(sidePanelContentEl, 'routine-controls')?.children.find(
        c => c.tagName === 'BUTTON' && readButtonText(c) === 'Clear',
      )
      expect(sidePanelClearBtn).toBeDefined()
      sidePanelClearBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(store.getState().status).toBe('stopped')
      expect(store.getState().currentPhaseId).toBe(p2Id)
      expect(store.getState().session?.history).toHaveLength(1)
      expect(store.getState().session?.history[0]?.endReason).toBe('completed')

      // Start and finish terminal phase p2 -> ended
      await store.dispatch({ type: 'start' })
      await store.dispatch({ type: 'finish-phase' })
      const endedSessionId = store.getState().session?.id
      expect(store.getState().status).toBe('ended')
      expect(store.getState().session?.endedAt).not.toBeNull()
      expect(store.getState().session?.currentInstance).toBeNull()
      expect(store.getState().session?.history).toHaveLength(2)

      expect(getButtonLabels(sidePanelContentEl)).toEqual(['Restart', 'Reset'])
      expect(getButtonLabels(timerContainerEl)).toEqual(['Restart', 'Reset'])

      // Click Restart on side panel -> opens a fresh session at p1
      const sidePanelRestartBtn = findDescendant(sidePanelContentEl, 'routine-controls')?.children.find(
        c => c.tagName === 'BUTTON' && readButtonText(c) === 'Restart',
      )
      expect(sidePanelRestartBtn).toBeDefined()
      sidePanelRestartBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(store.getState().status).toBe('running')
      expect(store.getState().currentPhaseId).toBe(p1Id)
      expect(store.getState().session?.id).not.toBe(endedSessionId)
      expect(store.getState().session?.endedAt).toBeNull()
      expect(store.getState().session?.history).toEqual([])
      expect(store.getState().session?.currentInstance?.phaseId).toBe(p1Id)

      // Finish through to ended again and click Restart on RoutineTimerView
      await store.dispatch({ type: 'finish-phase' })
      await store.dispatch({ type: 'advance-phase' })
      await store.dispatch({ type: 'start' })
      await store.dispatch({ type: 'finish-phase' })
      const secondEndedSessionId = store.getState().session?.id
      expect(store.getState().status).toBe('ended')

      const timerRestartBtn = findDescendant(timerContainerEl, 'routine-controls')?.children.find(
        c => c.tagName === 'BUTTON' && readButtonText(c) === 'Restart',
      )
      expect(timerRestartBtn).toBeDefined()
      timerRestartBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      expect(store.getState().status).toBe('running')
      expect(store.getState().currentPhaseId).toBe(p1Id)
      expect(store.getState().session?.id).not.toBe(secondEndedSessionId)
      expect(store.getState().session?.history).toEqual([])
    })
  })

  describe('UX and accessibility polish (flow-dut)', () => {
    test('RoutineTimerView omits trailing colon on phase label for both timed and duration-less phases', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { PhaseGraphSchema: GraphSchema } = await import('../../src/domain/phase/phase-graph')
      const { PhaseSchema: PhaseSchemaClass } = await import('../../src/domain/phase/phase')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineTimerView: TimerViewClass } = await import('../../src/views/timer-view')

      const pTimed = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('timed'),
        label: 'Focus',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: Temporal.Duration.from({ minutes: 5 }),
        taskSourceId: null,
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })
      const pUntimed = PhaseSchemaClass.parse({
        id: PhaseIdSchemaParse('untimed'),
        label: 'Reflection',
        kind: FOCUS_PHASE_KIND_VAL,
        duration: null,
        taskSourceId: null,
        logTarget: { kind: 'activeItem' as const },
        completionPolicy: null,
        notification: null,
        onEnter: null,
        onComplete: null,
        onSkip: null,
        onExit: null,
      })
      const graph = GraphSchema.parse({
        id: DEFAULT_PHASE_GRAPH.id,
        name: 'Label check',
        phases: [pTimed, pUntimed],
        transitions: [{ from: pTimed.id, to: pUntimed.id, condition: { kind: 'always' } }],
      })

      const store = new StoreClass(graph)
      const containerEl = new MockElement()
      const pluginStub = {
        app: new MockApp(),
        settings: {
          clockSpeedMultiplier: 1,
          progressMeterStyle: 'radial' as const,
        },
        store,
        taskSourceRegistry: {
          register: () => {},
          resolve: () => undefined,
        },
        formulaPredicateRegistry: {
          get: () => undefined,
        },
        activateView: async () => {},
      }

      const timerView = new TimerViewClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        {} as unknown as QueryController,
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      timerView.onload()

      const timedLabel = findDescendant(containerEl, 'routine-countdown-label')
      expect(timedLabel).toBeDefined()
      expect(timedLabel?.getText().trim()).toBe('Focus')
      expect(timedLabel?.getText()).not.toContain(':')

      await store.dispatch({ type: 'start' })
      await store.dispatch({ type: 'advance-phase' })

      const untimedLabel = findDescendant(containerEl, 'routine-countdown-label')
      expect(untimedLabel).toBeDefined()
      expect(untimedLabel?.getText().trim()).toBe('Reflection')
      expect(untimedLabel?.getText()).not.toContain(':')
    })

    test('RoutineSidePanelView gives the speed select an accessible name', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineSidePanelView: SidePanelClass } = await import('../../src/views/side-panel-view')

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      await store.dispatch({ type: 'start' })

      const contentEl = new MockElement()
      const pluginStub = {
        app: new MockApp(),
        settings: { clockSpeedMultiplier: 1 },
        store,
        taskSourceRegistry: {
          resolve: () => undefined,
        },
        formulaPredicateRegistry: {
          get: () => undefined,
        },
        ticker: { restart: () => {} },
        saveSettings: async () => {},
      }

      const leafStub = { view: null }
      const panel = new SidePanelClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        leafStub as unknown as WorkspaceLeaf,
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      Reflect.set(panel, 'contentEl', contentEl)
      await panel.onOpen()

      const speedSelect = findDescendant(contentEl, 'routine-speed-select')
      expect(speedSelect).toBeDefined()
      expect(speedSelect?.tagName).toBe('SELECT')
      const ariaLabel = speedSelect?.getAttribute('aria-label')
      expect(ariaLabel).toBeTruthy()
      expect(ariaLabel).toBe('Clock speed')
    })

    test('renderQueuePanel exposes selected task state via aria-pressed on .routine-task-name buttons', async () => {
      const { renderQueuePanel: renderQueuePanelFn } = await import('../../src/views/timer/queue-panel')
      const { TaskQueueItemIdSchema: IdSchema } = await import('../../src/domain/queue/task-source')
      const { SELECTOR_PHASE_KIND: SELECTOR_KIND } = await import('../../src/domain/phase/phase')

      const queueEl = new MockElement()
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- mock App
      const app = new MockApp() as unknown as AppType
      const item1: TaskQueueItem = {
        id: IdSchema.parse('t1'),
        sourcePath: 'tasks/t1.md',
        displayName: 'Task 1',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }
      const item2: TaskQueueItem = {
        id: IdSchema.parse('t2'),
        sourcePath: 'tasks/t2.md',
        displayName: 'Task 2',
        cycleStatus: 'pending',
        timeSpent: Temporal.Duration.from({ minutes: 0 }),
        lastCycledAt: null,
      }

      renderQueuePanelFn(asElement(queueEl), {
        phase: createDummyPhase(),
        activeFilePath: 'tasks/t1.md',
        queueItems: [item1, item2],
        app,
        onSelectTask: () => {},
      })

      const buttons = findAllDescendants(queueEl, 'routine-task-name')
      expect(buttons).toHaveLength(2)
      expect(buttons[0]?.getAttribute('aria-pressed')).toBe('true')
      expect(buttons[1]?.getAttribute('aria-pressed')).toBe('false')

      buttons[1]?.click()
      expect(buttons[0]?.getAttribute('aria-pressed')).toBe('false')
      expect(buttons[1]?.getAttribute('aria-pressed')).toBe('true')

      // Selector phase: winner selection updates aria-pressed as well
      const selectorQueueEl = new MockElement()
      renderQueuePanelFn(asElement(selectorQueueEl), {
        phase: { ...createDummyPhase(), kind: SELECTOR_KIND, label: 'Wheel' },
        activeFilePath: null,
        queueItems: [item1, item2],
        app,
        onSelectTask: () => {},
      })

      const selectorButtons = findAllDescendants(selectorQueueEl, 'routine-task-name')
      expect(selectorButtons[0]?.getAttribute('aria-pressed')).toBe('false')
      expect(selectorButtons[1]?.getAttribute('aria-pressed')).toBe('false')

      selectorButtons[1]?.click()
      expect(selectorButtons[0]?.getAttribute('aria-pressed')).toBe('false')
      expect(selectorButtons[1]?.getAttribute('aria-pressed')).toBe('true')
    })

    test('RoutineTimerView retains focus on transport controls across pause and resume and preserves external focus', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineTimerView: TimerViewClass } = await import('../../src/views/timer-view')

      const body = new MockElement()
      const mockDoc: { activeElement: MockElement | null, body: MockElement } = {
        activeElement: body,
        body,
      }
      Reflect.set(body, 'tagName', 'BODY')
      Reflect.set(body, 'ownerDocument', mockDoc)

      const containerEl = body.createDiv()
      const externalControl = body.createEl('button', { text: 'External' })

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      await store.dispatch({ type: 'start' })

      const pluginStub = {
        app: new MockApp(),
        settings: { clockSpeedMultiplier: 1, progressMeterStyle: 'ring' },
        store,
        taskSourceRegistry: {
          register: () => {},
          unregisterScope: () => {},
          resolve: () => undefined,
        },
        formulaPredicateRegistry: {
          get: () => undefined,
        },
        activateView: async () => {},
        syncActiveViewStatusConfig: () => {},
        getActiveViewStatusConfigOwner: () => null,
        setActiveViewStatusConfigOwner: () => {},
      }

      const controller = { addAction: () => {} }
      const timerView = new TimerViewClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        controller as unknown as QueryController,
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      timerView.onload()

      const findButtonByText = (root: MockElement, text: string): MockElement | undefined => {
        if (root.tagName === 'BUTTON' && root.getText() === text) {
          return root
        }
        for (const child of root.children) {
          const match = findButtonByText(child, text)
          if (match !== undefined) {
            return match
          }
        }
        return undefined
      }

      const pauseBtn = findButtonByText(containerEl, 'Pause')
      expect(pauseBtn).toBeDefined()
      pauseBtn?.focus()
      expect(mockDoc.activeElement).toBe(pauseBtn ?? null)

      pauseBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      const resumeBtn = findButtonByText(containerEl, 'Resume')
      expect(resumeBtn).toBeDefined()
      expect(mockDoc.activeElement).toBe(resumeBtn ?? null)

      resumeBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      const pauseBtnAfterResume = findButtonByText(containerEl, 'Pause')
      expect(pauseBtnAfterResume).toBeDefined()
      expect(mockDoc.activeElement).toBe(pauseBtnAfterResume ?? null)

      // External focus stays outside the surface during state updates
      externalControl.focus()
      expect(mockDoc.activeElement).toBe(externalControl)

      await store.dispatch({ type: 'pause' })
      expect(mockDoc.activeElement).toBe(externalControl)

      await store.dispatch({ type: 'resume' })
      expect(mockDoc.activeElement).toBe(externalControl)
    })

    test('RoutineSidePanelView retains focus on transport controls across pause and resume and preserves external focus', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineSidePanelView: SidePanelClass } = await import('../../src/views/side-panel-view')

      const body = new MockElement()
      const mockDoc: { activeElement: MockElement | null, body: MockElement } = {
        activeElement: body,
        body,
      }
      Reflect.set(body, 'tagName', 'BODY')
      Reflect.set(body, 'ownerDocument', mockDoc)

      const contentEl = body.createDiv()
      const externalControl = body.createEl('button', { text: 'External' })

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      await store.dispatch({ type: 'start' })

      const pluginStub = {
        app: new MockApp(),
        settings: { clockSpeedMultiplier: 1 },
        store,
        taskSourceRegistry: {
          resolve: () => undefined,
        },
        formulaPredicateRegistry: {
          get: () => undefined,
        },
        ticker: { restart: () => {} },
        saveSettings: async () => {},
      }

      const leafStub = { view: null }
      const panel = new SidePanelClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        leafStub as unknown as WorkspaceLeaf,
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      Reflect.set(panel, 'contentEl', contentEl)
      await panel.onOpen()

      const findButtonByText = (root: MockElement, text: string): MockElement | undefined => {
        if (root.tagName === 'BUTTON' && root.getText() === text) {
          return root
        }
        for (const child of root.children) {
          const match = findButtonByText(child, text)
          if (match !== undefined) {
            return match
          }
        }
        return undefined
      }

      const pauseBtn = findButtonByText(contentEl, 'Pause')
      expect(pauseBtn).toBeDefined()
      pauseBtn?.focus()
      expect(mockDoc.activeElement).toBe(pauseBtn ?? null)

      pauseBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      const resumeBtn = findButtonByText(contentEl, 'Resume')
      expect(resumeBtn).toBeDefined()
      expect(mockDoc.activeElement).toBe(resumeBtn ?? null)

      resumeBtn?.click()
      await new Promise(resolve => setTimeout(resolve, 0))

      const pauseBtnAfterResume = findButtonByText(contentEl, 'Pause')
      expect(pauseBtnAfterResume).toBeDefined()
      expect(mockDoc.activeElement).toBe(pauseBtnAfterResume ?? null)

      // External focus stays outside the surface during state updates
      externalControl.focus()
      expect(mockDoc.activeElement).toBe(externalControl)

      await store.dispatch({ type: 'pause' })
      expect(mockDoc.activeElement).toBe(externalControl)

      await store.dispatch({ type: 'resume' })
      expect(mockDoc.activeElement).toBe(externalControl)
    })
  })

  describe('Routine file error handling and retry (flow-7xf)', () => {
    const validRoutineJson = (id: string, name: string): string => [
      '```json',
      JSON.stringify({
        id,
        name,
        phases: [
          {
            id: 'focus',
            label: 'Focus',
            kind: 'focus',
            duration: 'PT10M',
            taskSourceId: null,
            completionPolicy: null,
            notification: null,
            logTarget: { kind: 'activeItem' },
            onEnter: null,
            onComplete: null,
            onSkip: null,
            onExit: null,
          },
        ],
        transitions: [{ fromPhaseId: 'focus', toPhaseId: 'focus', condition: { kind: 'always' } }],
      }),
      '```',
    ].join('\n')

    const collectText = (el: MockElement): string => {
      const own = el.getText()
      const childText = el.children.map(collectText).join(' ')
      return [own, childText].filter(Boolean).join(' ')
    }

    const findButtonByText = (root: MockElement, text: string): MockElement | undefined => {
      if (root.tagName === 'BUTTON' && root.getText() === text) {
        return root
      }
      for (const child of root.children) {
        const match = findButtonByText(child, text)
        if (match !== undefined) {
          return match
        }
      }
      return undefined
    }

    const flushMicrotasks = async (): Promise<void> => {
      await new Promise(resolve => setTimeout(resolve, 0))
    }

    test('surfaces Zod schema validation issue paths and messages in the error view', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineTimerView: TimerViewClass } = await import('../../src/views/timer-view')

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      const containerEl = new MockElement()
      const invalidRoutine = [
        '```json',
        JSON.stringify({
          id: 'bad-routine',
          name: 'Bad routine',
          phases: [
            {
              id: 'p1',
              kind: 'not-a-valid-kind',
              duration: 'PT5M',
              taskSourceId: null,
            },
          ],
          transitions: [],
        }),
        '```',
      ].join('\n')

      const fakeFile = { path: 'routines/invalid.md', basename: 'invalid', extension: 'md' }
      const appStub = {
        vault: {
          getFiles: () => [],
          getMarkdownFiles: () => [],
          getFileByPath: (path: string) => (path === fakeFile.path ? fakeFile : null),
          cachedRead: async () => invalidRoutine,
        },
        metadataCache: { getFileCache: () => null },
      }

      const pluginStub = {
        app: appStub,
        settings: { clockSpeedMultiplier: 1, progressMeterStyle: 'ring' },
        store,
        taskSourceRegistry: { resolve: () => undefined, register: () => {} },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const timerView = new TimerViewClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        {} as unknown as QueryController,
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      Reflect.set(timerView, 'config', { get: (key: string) => (key === 'routineFile' ? fakeFile.path : undefined) })
      timerView.onload()
      await flushMicrotasks()

      expect(containerEl.dataset.routineState).toBe('error')
      const errorEl = findDescendant(containerEl, 'routine-error')
      expect(errorEl).toBeDefined()
      const issuesEl = findDescendant(containerEl, 'routine-error-issues')
      expect(issuesEl).toBeDefined()
      const issuesText = issuesEl ? collectText(issuesEl) : ''
      expect(issuesText).toContain('phases[0].name')
      expect(issuesText).toContain('phases[0].label')
      expect(issuesText).toContain('Invalid input: expected string, received undefined')
      expect(findButtonByText(containerEl, 'Retry')).toBeDefined()
    })

    test('transitions to error on failed file read and reloads the same path when Retry is clicked', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineTimerView: TimerViewClass } = await import('../../src/views/timer-view')

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      const containerEl = new MockElement()
      const fakeFile = { path: 'routines/flaky.md', basename: 'flaky', extension: 'md' }

      let readAttempt = 0
      const appStub = {
        vault: {
          getFiles: () => [],
          getMarkdownFiles: () => [],
          getFileByPath: (path: string) => (path === fakeFile.path ? fakeFile : null),
          cachedRead: async () => {
            readAttempt += 1
            if (readAttempt === 1) {
              throw new Error('EACCES: permission denied')
            }
            return validRoutineJson('flaky-routine', 'Flaky routine')
          },
        },
        metadataCache: { getFileCache: () => null },
      }

      const pluginStub = {
        app: appStub,
        settings: { clockSpeedMultiplier: 1, progressMeterStyle: 'ring' },
        store,
        taskSourceRegistry: { resolve: () => undefined, register: () => {} },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const timerView = new TimerViewClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        {} as unknown as QueryController,
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      Reflect.set(timerView, 'config', { get: (key: string) => (key === 'routineFile' ? fakeFile.path : undefined) })
      timerView.onload()
      await flushMicrotasks()

      expect(containerEl.dataset.routineState).toBe('error')
      const errorEl = findDescendant(containerEl, 'routine-error')
      expect(errorEl).toBeDefined()
      expect(errorEl ? collectText(errorEl) : '').toContain('EACCES: permission denied')

      const retryBtn = findButtonByText(containerEl, 'Retry')
      expect(retryBtn).toBeDefined()
      retryBtn?.click()
      expect(containerEl.dataset.routineState).toBe('loading')

      await flushMicrotasks()
      expect(readAttempt).toBe(2)
      expect(containerEl.dataset.routineState).toBe('loaded')
      expect(containerEl.dataset.viewGraphId).toBe('flaky-routine')
    })

    test('ignores stale async routine load results when selection changes or retries, and preserves active store runs', async () => {
      const { EngineStore: StoreClass } = await import('../../src/timer/store')
      const { DEFAULT_PHASE_GRAPH } = await import('../../src/timer/phase-graph-query')
      const { RoutineTimerView: TimerViewClass } = await import('../../src/views/timer-view')

      const store = new StoreClass(DEFAULT_PHASE_GRAPH)
      await store.dispatch({ type: 'start' })
      const initialRemaining = store.getState().remaining

      const containerEl = new MockElement()
      const fileA = { path: 'routines/a.md', basename: 'a', extension: 'md' }
      const fileB = { path: 'routines/b.md', basename: 'b', extension: 'md' }

      let resolveA: ((content: string) => void) | undefined
      const deferredA = new Promise<string>((resolve) => {
        resolveA = resolve
      })

      let configuredPath: string | null = fileA.path
      const appStub = {
        vault: {
          getFiles: () => [],
          getMarkdownFiles: () => [],
          getFileByPath: (path: string) => {
            if (path === fileA.path) {
              return fileA
            }
            if (path === fileB.path) {
              return fileB
            }
            return null
          },
          cachedRead: async (file: TFileType) => {
            if (file.path === fileA.path) {
              return deferredA
            }
            return validRoutineJson('routine-b', 'Routine B')
          },
        },
        metadataCache: { getFileCache: () => null },
      }

      const pluginStub = {
        app: appStub,
        settings: { clockSpeedMultiplier: 1, progressMeterStyle: 'ring' },
        store,
        taskSourceRegistry: { resolve: () => undefined, register: () => {} },
        formulaPredicateRegistry: { get: () => undefined },
        activateView: async () => {},
      }

      const timerView = new TimerViewClass(
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        {} as unknown as QueryController,
        asElement(containerEl),
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- test stub
        pluginStub as unknown as RoutineFlowPlugin,
      )
      Reflect.set(timerView, 'config', { get: (key: string) => (key === 'routineFile' ? configuredPath : undefined) })
      timerView.onload()
      expect(containerEl.dataset.routineState).toBe('loading')

      // Switch to B while A is still in-flight
      configuredPath = fileB.path
      timerView.onDataUpdated()
      await flushMicrotasks()

      expect(containerEl.dataset.routineState).toBe('loaded')
      expect(containerEl.dataset.viewGraphId).toBe('routine-b')

      // Now stale A resolves — must be ignored
      resolveA?.(validRoutineJson('routine-a', 'Routine A'))
      await flushMicrotasks()

      expect(containerEl.dataset.routineState).toBe('loaded')
      expect(containerEl.dataset.viewGraphId).toBe('routine-b')

      // Active run in store is preserved untouched
      expect(store.getState().status).toBe('running')
      expect(store.getState().remaining).toBe(initialRemaining)
      expect(store.getGraph().id).toBe(DEFAULT_PHASE_GRAPH.id)
    })
  })
})
