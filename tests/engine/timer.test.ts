import { mock, test, expect, describe } from 'bun:test'

void mock.module('obsidian', () => {
  return {
    PluginSettingTab: class {},
    Setting: class {},
    App: class {},
    Plugin: class {},
    TFile: class {},
  }
})

import { deriveHookEvents, engineReducer, initialEngineState } from '../../src/timer/reducer'
import type { StampedEngineAction } from '../../src/timer/reducer'
import { EngineStore } from '../../src/timer/store'
import { TimerTicker } from '../../src/timer/ticker'
import type { TickerTimers } from '../../src/timer/ticker'
import type { EngineState } from '../../src/domain/session/engine-state'
import { PhaseGraphSchema, PhaseGraphIdSchema } from '../../src/domain/phase/phase-graph'
import type { PhaseGraph } from '../../src/domain/phase/phase-graph'
import { PhaseSchema, PhaseIdSchema, type PhaseNode } from '../../src/domain/phase/phase'
import type { PhaseId } from '../../src/domain/phase/phase'
import { TaskQueueItemIdSchema, TaskSourceIdSchema } from '../../src/domain/queue/task-source'
import type { TaskQueueItem, TaskSource, TaskSourceRegistry } from '../../src/domain/queue/task-source'
import { HookNameSchema, HookReferenceSchema } from '../../src/domain/hook/hook-reference'
import type { Hook, HookRegistry } from '../../src/domain/hook/hook'
import { PredicateNameSchema } from '../../src/domain/hook/predicate'
import type { PredicateRegistry } from '../../src/domain/hook/predicate'

const focusId = PhaseIdSchema.parse('focus')
const breakId = PhaseIdSchema.parse('break')
const longBreakId = PhaseIdSchema.parse('long-break')
const testGraphId = PhaseGraphIdSchema.parse('test')

const now = Temporal.Now.instant()

const phaseDefaults = {
  taskSourceId: null,
  completionPolicy: null,
  notification: null,
  onEnter: null,
  onComplete: null,
  onSkip: null,
  onExit: null,
} as const

const testGraph: PhaseGraph = PhaseGraphSchema.parse({
  id: 'test',
  name: 'Test graph',
  phases: [
    PhaseSchema.parse({ ...phaseDefaults, id: 'focus', label: 'Focus', kind: 'focus', duration: Temporal.Duration.from({ seconds: 1500 }), logTarget: { kind: 'activeItem' } }),
    PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 300 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
    PhaseSchema.parse({ ...phaseDefaults, id: 'long-break', label: 'Long break', kind: 'break', duration: Temporal.Duration.from({ seconds: 900 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
  ],
  transitions: [
    { fromPhaseId: 'focus', toPhaseId: 'long-break', condition: { kind: 'everyNth', n: 4 } },
    { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
    { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
    { fromPhaseId: 'long-break', toPhaseId: 'focus', condition: { kind: 'always' } },
  ],
})

describe('engineReducer', () => {
  test('initialEngineState builds stopped state at the first declared phase', () => {
    const state = initialEngineState(testGraph)
    expect(state.status).toBe('stopped')
    expect(state.phaseGraphId).toBe(testGraphId)
    expect(state.currentPhaseId).toBe(focusId)
    expect(state.remaining?.total({ unit: 'seconds' })).toBe(1500)
    expect(state.activeFilePath).toBeNull()
    expect(state.session).toBeNull()
  })

  test('start transitions to running and records file path', () => {
    const state = initialEngineState(testGraph)
    const next = engineReducer(state, { type: 'start', filePath: 'task.md', now }, testGraph)
    expect(next.status).toBe('running')
    expect(next.activeFilePath).toBe('task.md')
  })

  test('start opens a new session with a freshly opened currentInstance', () => {
    const state = initialEngineState(testGraph)
    const next = engineReducer(state, { type: 'start', now }, testGraph)
    expect(next.session).not.toBeNull()
    expect(next.session?.history).toEqual([])
    expect(next.session?.currentInstance?.phaseId).toBe(focusId)
    expect(next.session?.currentInstance?.endedAt).toBeNull()
  })

  test('start leaves an already-open session\'s identity untouched when re-targeting the active file', () => {
    const state = initialEngineState(testGraph)
    const opened = engineReducer(state, { type: 'start', now }, testGraph)
    const retargeted = engineReducer(opened, { type: 'start', filePath: 'other.md', now }, testGraph)
    expect(retargeted.session?.id).toBe(opened.session?.id)
    expect(retargeted.session?.currentInstance?.id).toBe(opened.session?.currentInstance?.id)
    expect(retargeted.activeFilePath).toBe('other.md')
  })

  test('set-active-file updates activeFilePath without touching status', () => {
    const state: EngineState = { ...initialEngineState(testGraph), status: 'running', activeFilePath: 'task.md' }
    const next = engineReducer(state, { type: 'set-active-file', filePath: 'other.md' }, testGraph)
    expect(next.activeFilePath).toBe('other.md')
    expect(next.status).toBe('running')
  })

  test('set-active-file is a no-op when the file path is unchanged', () => {
    const state: EngineState = { ...initialEngineState(testGraph), activeFilePath: 'task.md' }
    const next = engineReducer(state, { type: 'set-active-file', filePath: 'task.md' }, testGraph)
    expect(next).toBe(state)
  })

  test('set-active-file can clear activeFilePath back to null', () => {
    const state: EngineState = { ...initialEngineState(testGraph), activeFilePath: 'task.md' }
    const next = engineReducer(state, { type: 'set-active-file', filePath: null }, testGraph)
    expect(next.activeFilePath).toBeNull()
  })

  test('set-queue-exhausted updates queueExhausted without touching status', () => {
    const state: EngineState = { ...initialEngineState(testGraph), status: 'running' }
    const next = engineReducer(state, { type: 'set-queue-exhausted', exhausted: true, now }, testGraph)
    expect(next.queueExhausted).toBe(true)
    expect(next.status).toBe('running')
  })

  test('set-queue-exhausted is a no-op when the value is unchanged', () => {
    const state: EngineState = initialEngineState(testGraph)
    const next = engineReducer(state, { type: 'set-queue-exhausted', exhausted: false, now }, testGraph)
    expect(next).toBe(state)
  })

  test('pause transitions running to paused', () => {
    const state: EngineState = { ...initialEngineState(testGraph), status: 'running' }
    const next = engineReducer(state, { type: 'pause' }, testGraph)
    expect(next.status).toBe('paused')
  })

  test('resume transitions paused to running', () => {
    const state: EngineState = { ...initialEngineState(testGraph), status: 'paused' }
    const next = engineReducer(state, { type: 'resume' }, testGraph)
    expect(next.status).toBe('running')
  })

  test('stop resets to initial state at the first phase', () => {
    const running: EngineState = {
      status: 'running',
      phaseGraphId: testGraphId,
      currentPhaseId: breakId,
      remaining: Temporal.Duration.from({ seconds: 42 }),
      activeFilePath: 'task.md',
      phaseVisitCounts: { [focusId]: 1 },
      queueExhausted: false,
      session: null,
    }
    const next = engineReducer(running, { type: 'stop', now }, testGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(focusId)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(1500)
    expect(next.activeFilePath).toBeNull()
  })

  test('stop mid-session resets session to null', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const next = engineReducer(started, { type: 'stop', now }, testGraph)
    expect(next.session).toBeNull()
  })

  test('tick decrements remaining time by one second', () => {
    const state: EngineState = {
      ...initialEngineState(testGraph),
      status: 'running',
      remaining: Temporal.Duration.from({ seconds: 10 }),
    }
    const next = engineReducer(state, { type: 'tick', now }, testGraph)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(9)
    expect(next.status).toBe('running')
  })

  test('tick at 0 advances to next phase and stops', () => {
    const state: EngineState = {
      ...initialEngineState(testGraph),
      status: 'running',
      remaining: Temporal.Duration.from({ seconds: 0 }),
    }
    const next = engineReducer(state, { type: 'tick', now }, testGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(300)
  })

  test('natural completion closes the outgoing instance with endReason \'completed\' and opens the next one', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const state: EngineState = { ...started, remaining: Temporal.Duration.from({ seconds: 0 }) }
    const next = engineReducer(state, { type: 'tick', now }, testGraph)
    const closed = next.session?.history.at(-1)
    expect(closed?.endReason).toBe('completed')
    expect(closed?.endedAt).not.toBeNull()
    expect(closed?.phaseId).toBe(focusId)
    expect(next.session?.currentInstance?.phaseId).toBe(breakId)
    expect(next.session?.currentInstance?.endedAt).toBeNull()
  })

  test('tick is a no-op for a duration-less phase', () => {
    const state: EngineState = {
      ...initialEngineState(testGraph),
      status: 'running',
      remaining: null,
    }
    const next = engineReducer(state, { type: 'tick', now }, testGraph)
    expect(next).toBe(state)
  })

  test('advance-phase cycles focus <-> break, taking the long break on the 4th focus exit', () => {
    const action: StampedEngineAction = { type: 'advance-phase', now }
    let state: EngineState = { ...initialEngineState(testGraph), status: 'running' }

    // Exits 1-3 from focus: everyNth(4) not due yet, falls through to 'always' (break)
    const expectedIds: PhaseId[] = [breakId, focusId, breakId, focusId, breakId, focusId]
    for (const expected of expectedIds) {
      state = engineReducer(state, action, testGraph)
      expect(state.currentPhaseId).toBe(expected)
    }

    // 4th exit from focus: everyNth(4) is due, takes the long-break branch instead of 'always'
    state = engineReducer(state, action, testGraph)
    expect(state.currentPhaseId).toBe(longBreakId)
    expect(state.remaining?.total({ unit: 'seconds' })).toBe(900)

    // Exiting long-break falls back to 'always' -> focus
    state = engineReducer(state, action, testGraph)
    expect(state.currentPhaseId).toBe(focusId)
  })

  test('advance-phase closes the outgoing instance with endReason \'skipped\'', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const next = engineReducer(started, { type: 'advance-phase', now }, testGraph)
    const closed = next.session?.history.at(-1)
    expect(closed?.endReason).toBe('skipped')
    expect(closed?.phaseId).toBe(focusId)
  })

  test('an open instance never appears in history', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    expect(started.session?.history.some(instance => instance.endedAt === null)).toBe(false)
    expect(started.session?.currentInstance?.endedAt).toBeNull()
  })

  test('reducer output is a deterministic function of its now input', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const laterNow = now.add({ seconds: 5 })

    const closedAtNow = engineReducer(started, { type: 'advance-phase', now }, testGraph)
    const closedAtLater = engineReducer(started, { type: 'advance-phase', now: laterNow }, testGraph)

    expect(closedAtNow.session?.history.at(-1)?.endedAt).toEqual(now)
    expect(closedAtLater.session?.history.at(-1)?.endedAt).toEqual(laterNow)
    expect(closedAtNow.session?.currentInstance?.startedAt).toEqual(now)
    expect(closedAtLater.session?.currentInstance?.startedAt).toEqual(laterNow)
    expect({ ...closedAtNow, session: null }).toEqual({ ...closedAtLater, session: null })
  })

  test('a later phase rename doesn\'t change a previously closed instance\'s recorded name', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const next = engineReducer(started, { type: 'advance-phase', now }, testGraph)
    const closed = next.session?.history.at(-1)
    expect(closed?.phaseDisplayName).toBe('Focus')

    // Reconfigure the graph so 'focus' is now labelled 'Deep Work', then re-enter it.
    const renamedGraph: PhaseGraph = PhaseGraphSchema.parse({
      ...testGraph,
      phases: testGraph.phases.map((phase: PhaseNode) => phase.id === focusId ? { ...phase, label: 'Deep Work' } : phase),
    })
    const backToFocus = engineReducer(next, { type: 'advance-phase', now }, renamedGraph)

    // The already-closed instance's snapshot is untouched by the rename...
    expect(closed?.phaseDisplayName).toBe('Focus')
    // ...while a freshly opened instance against the renamed graph picks up the new label.
    expect(backToFocus.session?.currentInstance?.phaseDisplayName).toBe('Deep Work')
  })

  test('two visits to the same phase produce distinct PhaseInstance ids', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const firstFocusInstanceId = started.session?.currentInstance?.id

    const afterBreak = engineReducer(started, { type: 'advance-phase', now }, testGraph)
    const backToFocus = engineReducer(afterBreak, { type: 'advance-phase', now }, testGraph)

    expect(backToFocus.currentPhaseId).toBe(focusId)
    expect(backToFocus.session?.currentInstance?.id).not.toBe(firstFocusInstanceId)
  })

  test('actualDuration is the wall-clock span from startedAt to close, inclusive of any paused time', () => {
    const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
    const paused = engineReducer(started, { type: 'pause' }, testGraph)
    const resumed = engineReducer(paused, { type: 'resume' }, testGraph)
    const closedAt = now.add({ seconds: 90 })

    const next = engineReducer(resumed, { type: 'advance-phase', now: closedAt }, testGraph)

    expect(next.session?.history.at(-1)?.actualDuration.total({ unit: 'seconds' })).toBe(90)
  })

  test('deriveHookEvents fires nothing for a transition where no session was ever open', () => {
    const state: EngineState = { ...initialEngineState(testGraph), status: 'running' }
    const next = engineReducer(state, { type: 'advance-phase', now }, testGraph)
    expect(next.currentPhaseId).toBe(breakId)
    expect(next.session).toBeNull()

    // No throw, despite there being no PhaseInstance to attribute a firing to.
    expect(deriveHookEvents(state, next, { type: 'advance-phase' }, testGraph)).toEqual([])
  })

  test('tick at 0 halts at status "completed" for a manualClear phase, without advancing', () => {
    const manualClearGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'manual-clear',
      name: 'Manual clear graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy: { kind: 'manualClear' }, id: 'focus', label: 'Focus', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 5 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const state: EngineState = {
      ...initialEngineState(manualClearGraph),
      status: 'running',
      remaining: Temporal.Duration.from({ seconds: 0 }),
    }
    const next = engineReducer(state, { type: 'tick', now }, manualClearGraph)
    expect(next.status).toBe('completed')
    expect(next.currentPhaseId).toBe(focusId)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(0)
  })

  test('advance-phase clears a completed manualClear phase, same as from running', () => {
    const manualClearGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'manual-clear',
      name: 'Manual clear graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy: { kind: 'manualClear' }, id: 'focus', label: 'Focus', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 5 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const state: EngineState = {
      ...initialEngineState(manualClearGraph),
      status: 'completed',
      remaining: Temporal.Duration.from({ seconds: 0 }),
    }
    const next = engineReducer(state, { type: 'advance-phase', now }, manualClearGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(5)
  })

  test('advance-phase clearing an already-completed manualClear phase closes its instance with endReason \'completed\', not \'skipped\'', () => {
    const manualClearGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'manual-clear',
      name: 'Manual clear graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy: { kind: 'manualClear' }, id: 'focus', label: 'Focus', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 5 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const started = engineReducer(initialEngineState(manualClearGraph), { type: 'start', now }, manualClearGraph)
    const completed = engineReducer(started, { type: 'finish-phase', now }, manualClearGraph)
    expect(completed.status).toBe('completed')

    const cleared = engineReducer(completed, { type: 'advance-phase', now }, manualClearGraph)

    expect(cleared.session?.history.at(-1)?.endReason).toBe('completed')
  })

  test('tick at 0 advances a noOp-policy phase identically to a null-policy phase', () => {
    const noOpGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'test',
      name: 'Test graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy: { kind: 'noOp' }, id: 'focus', label: 'Focus', kind: 'focus', duration: Temporal.Duration.from({ seconds: 1500 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 300 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const state: EngineState = {
      ...initialEngineState(noOpGraph),
      status: 'running',
      remaining: Temporal.Duration.from({ seconds: 0 }),
    }
    const next = engineReducer(state, { type: 'tick', now }, noOpGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(300)
  })

  test.each([
    ['queueCycle', { kind: 'queueCycle' } as const],
    ['futureDate', { kind: 'futureDate', after: Temporal.Duration.from({ days: 1 }) } as const],
  ])('tick at 0 auto-advances for %s completion policy', (_name, completionPolicy) => {
    const policyGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'test',
      name: 'Test graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy, id: 'focus', label: 'Focus', kind: 'focus', duration: Temporal.Duration.from({ seconds: 1500 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 300 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const state: EngineState = {
      ...initialEngineState(policyGraph),
      status: 'running',
      remaining: Temporal.Duration.from({ seconds: 0 }),
    }
    const next = engineReducer(state, { type: 'tick', now }, policyGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
  })

  test('finish-phase halts at status "completed" for a manualClear phase, without advancing', () => {
    const manualClearGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'manual-clear',
      name: 'Manual clear graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy: { kind: 'manualClear' }, id: 'focus', label: 'Focus', kind: 'focus', duration: null, logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 5 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const state: EngineState = { ...initialEngineState(manualClearGraph), status: 'running' }
    const next = engineReducer(state, { type: 'finish-phase', now }, manualClearGraph)
    expect(next.status).toBe('completed')
    expect(next.currentPhaseId).toBe(focusId)
    expect(next.remaining).toBeNull()
  })

  test('finish-phase advances a null-policy duration-less phase to the next phase', () => {
    const state: EngineState = {
      ...initialEngineState(testGraph),
      status: 'running',
      remaining: null,
    }
    const next = engineReducer(state, { type: 'finish-phase', now }, testGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
    expect(next.remaining?.total({ unit: 'seconds' })).toBe(300)
  })

  test('finish-phase completes a phase even when remaining is non-null, not gated on duration-less state', () => {
    const state: EngineState = {
      ...initialEngineState(testGraph),
      status: 'running',
      remaining: Temporal.Duration.from({ seconds: 42 }),
    }
    const next = engineReducer(state, { type: 'finish-phase', now }, testGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
  })

  test.each([
    ['queueCycle', { kind: 'queueCycle' } as const],
    ['futureDate', { kind: 'futureDate', after: Temporal.Duration.from({ days: 1 }) } as const],
  ])('finish-phase auto-advances for %s completion policy', (_name, completionPolicy) => {
    const policyGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'test',
      name: 'Test graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, completionPolicy, id: 'focus', label: 'Focus', kind: 'focus', duration: null, logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'break', label: 'Short break', kind: 'break', duration: Temporal.Duration.from({ seconds: 300 }), logTarget: { kind: 'callback', name: 'dailyNote' } }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })
    const state: EngineState = { ...initialEngineState(policyGraph), status: 'running' }
    const next = engineReducer(state, { type: 'finish-phase', now }, policyGraph)
    expect(next.status).toBe('stopped')
    expect(next.currentPhaseId).toBe(breakId)
  })

  test('advance-phase on terminal phase node transitions status to ended', () => {
    const terminalGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'terminal',
      name: 'Terminal graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, id: 'only', label: 'Only', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
      ],
      transitions: [],
    })
    const state: EngineState = { ...initialEngineState(terminalGraph), status: 'running' }
    const next = engineReducer(state, { type: 'advance-phase', now }, terminalGraph)
    expect(next.status).toBe('ended')
  })

  describe('custom TransitionCondition resolution', () => {
    const isRestDayName = PredicateNameSchema.parse('isRestDay')
    const skipToId = PhaseIdSchema.parse('skip-to')
    const normalNextId = PhaseIdSchema.parse('normal-next')

    const customConditionGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'custom-condition',
      name: 'Custom condition graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, id: 'weights', label: 'Weights', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'skip-to', label: 'Skip to', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'normal-next', label: 'Normal next', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
      ],
      transitions: [
        { fromPhaseId: 'weights', toPhaseId: 'skip-to', condition: { kind: 'custom', predicate: isRestDayName } },
        { fromPhaseId: 'weights', toPhaseId: 'normal-next', condition: { kind: 'always' } },
      ],
    })

    function registryResolvingTo(result: boolean): PredicateRegistry {
      return { resolve: name => (name === isRestDayName ? () => result : undefined) }
    }

    test('a resolvable predicate returning true satisfies the transition', () => {
      const state: EngineState = { ...initialEngineState(customConditionGraph), status: 'running' }
      const next = engineReducer(state, { type: 'advance-phase', now }, customConditionGraph, { predicateRegistry: registryResolvingTo(true) })
      expect(next.currentPhaseId).toBe(skipToId)
    })

    test('a resolvable predicate returning false falls through to the next candidate', () => {
      const state: EngineState = { ...initialEngineState(customConditionGraph), status: 'running' }
      const next = engineReducer(state, { type: 'advance-phase', now }, customConditionGraph, { predicateRegistry: registryResolvingTo(false) })
      expect(next.currentPhaseId).toBe(normalNextId)
    })

    test('an unresolved predicate name falls through without throwing', () => {
      const emptyRegistry: PredicateRegistry = { resolve: () => undefined }
      const state: EngineState = { ...initialEngineState(customConditionGraph), status: 'running' }
      const next = engineReducer(state, { type: 'advance-phase', now }, customConditionGraph, { predicateRegistry: emptyRegistry })
      expect(next.currentPhaseId).toBe(normalNextId)
    })

    test('omitting PredicateRegistry entirely treats every custom condition as unsatisfied', () => {
      const state: EngineState = { ...initialEngineState(customConditionGraph), status: 'running' }
      const next = engineReducer(state, { type: 'advance-phase', now }, customConditionGraph)
      expect(next.currentPhaseId).toBe(normalNextId)
    })

    test('every candidate unsatisfied transitions status to ended', () => {
      const onlyCustomGraph: PhaseGraph = PhaseGraphSchema.parse({
        id: 'only-custom',
        name: 'Only custom graph',
        phases: [
          PhaseSchema.parse({ ...phaseDefaults, id: 'weights', label: 'Weights', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
          PhaseSchema.parse({ ...phaseDefaults, id: 'skip-to', label: 'Skip to', kind: 'focus', duration: Temporal.Duration.from({ seconds: 10 }), logTarget: { kind: 'activeItem' } }),
        ],
        transitions: [
          { fromPhaseId: 'weights', toPhaseId: 'skip-to', condition: { kind: 'custom', predicate: isRestDayName } },
        ],
      })
      const state: EngineState = { ...initialEngineState(onlyCustomGraph), status: 'running' }
      const next = engineReducer(state, { type: 'advance-phase', now }, onlyCustomGraph, { predicateRegistry: registryResolvingTo(false) })
      expect(next.status).toBe('ended')
    })

    test('passes state.trackerFrontmatter in PredicateContext to custom predicate', () => {
      const starRegistry: PredicateRegistry = {
        resolve: name => (name === isRestDayName
          ? context => typeof context.trackerFrontmatter?.stars === 'number' && context.trackerFrontmatter.stars >= 15
          : undefined),
      }
      const belowThreshold: EngineState = {
        ...initialEngineState(customConditionGraph),
        status: 'running',
        trackerFrontmatter: { stars: 10 },
      }
      expect(
        engineReducer(belowThreshold, { type: 'advance-phase', now }, customConditionGraph, { predicateRegistry: starRegistry }).currentPhaseId,
      ).toBe(normalNextId)

      const atThreshold: EngineState = {
        ...initialEngineState(customConditionGraph),
        status: 'running',
        trackerFrontmatter: { stars: 15 },
      }
      expect(
        engineReducer(atThreshold, { type: 'advance-phase', now }, customConditionGraph, { predicateRegistry: starRegistry }).currentPhaseId,
      ).toBe(skipToId)
    })
  })

  describe('queueExhausted TransitionCondition resolution', () => {
    const doneId = PhaseIdSchema.parse('done')
    const setId = PhaseIdSchema.parse('set')

    const queueExhaustedGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'queue-exhausted',
      name: 'Queue exhausted graph',
      phases: [
        PhaseSchema.parse({ ...phaseDefaults, id: 'set', label: 'Set', kind: 'set', duration: null, logTarget: { kind: 'activeItem' } }),
        PhaseSchema.parse({ ...phaseDefaults, id: 'done', label: 'Done', kind: 'done', duration: null, logTarget: { kind: 'activeItem' } }),
      ],
      transitions: [
        { fromPhaseId: 'set', toPhaseId: 'done', condition: { kind: 'queueExhausted' } },
        { fromPhaseId: 'set', toPhaseId: 'set', condition: { kind: 'always' } },
      ],
    })

    test('state.queueExhausted true satisfies the queueExhausted transition', () => {
      const state: EngineState = { ...initialEngineState(queueExhaustedGraph), status: 'running', queueExhausted: true }
      const next = engineReducer(state, { type: 'advance-phase', now }, queueExhaustedGraph)
      expect(next.currentPhaseId).toBe(doneId)
    })

    test('state.queueExhausted false falls through to the next candidate', () => {
      const state: EngineState = { ...initialEngineState(queueExhaustedGraph), status: 'running', queueExhausted: false }
      const next = engineReducer(state, { type: 'advance-phase', now }, queueExhaustedGraph)
      expect(next.currentPhaseId).toBe(setId)
    })

    test('queueExhausted defaults to false from initialEngineState, so a fresh graph loops rather than skipping to done', () => {
      const state: EngineState = { ...initialEngineState(queueExhaustedGraph), status: 'running' }
      const next = engineReducer(state, { type: 'advance-phase', now }, queueExhaustedGraph)
      expect(next.currentPhaseId).toBe(setId)
    })
  })

  describe('early phase termination on queue exhaustion (flow-xne.1)', () => {
    const blitzGraph: PhaseGraph = PhaseGraphSchema.parse({
      id: 'chore-blitz',
      name: 'Chore blitz graph',
      phases: [
        PhaseSchema.parse({
          ...phaseDefaults,
          id: 'blitz',
          label: 'Blitz',
          kind: 'focus',
          duration: Temporal.Duration.from({ minutes: 15 }),
          logTarget: { kind: 'activeItem' },
        }),
        PhaseSchema.parse({
          ...phaseDefaults,
          id: 'wrapup',
          label: 'Wrap up',
          kind: 'break',
          duration: Temporal.Duration.from({ minutes: 5 }),
          logTarget: { kind: 'activeItem' },
        }),
      ],
      transitions: [
        { fromPhaseId: 'blitz', toPhaseId: 'wrapup', condition: { kind: 'queueExhausted' } },
        { fromPhaseId: 'blitz', toPhaseId: 'wrapup', condition: { kind: 'always' } },
        { fromPhaseId: 'wrapup', toPhaseId: 'blitz', condition: { kind: 'always' } },
      ],
    })

    test('advances running phase immediately to target phase when queue becomes exhausted', () => {
      const started = engineReducer(initialEngineState(blitzGraph), { type: 'start', now }, blitzGraph)
      expect(started.status).toBe('running')
      expect(started.currentPhaseId).toBe(PhaseIdSchema.parse('blitz'))

      const exhausted = engineReducer(started, { type: 'set-queue-exhausted', exhausted: true, now }, blitzGraph)
      expect(exhausted.currentPhaseId).toBe(PhaseIdSchema.parse('wrapup'))
      expect(exhausted.queueExhausted).toBe(true)
      expect(exhausted.status).toBe('stopped')
      expect(exhausted.remaining?.total({ unit: 'seconds' })).toBe(300)
      expect(exhausted.session?.history.at(-1)?.endReason).toBe('completed')
    })

    test('preserves running status and countdown when exhausted is false', () => {
      const started = engineReducer(initialEngineState(blitzGraph), { type: 'start', now }, blitzGraph)
      const next = engineReducer(started, { type: 'set-queue-exhausted', exhausted: false, now }, blitzGraph)
      expect(next.currentPhaseId).toBe(PhaseIdSchema.parse('blitz'))
      expect(next.status).toBe('running')
      expect(next.queueExhausted).toBe(false)
    })

    test('does not advance phase when status is not running (e.g. paused or stopped)', () => {
      const stopped = initialEngineState(blitzGraph)
      const afterStopped = engineReducer(stopped, { type: 'set-queue-exhausted', exhausted: true, now }, blitzGraph)
      expect(afterStopped.currentPhaseId).toBe(PhaseIdSchema.parse('blitz'))
      expect(afterStopped.status).toBe('stopped')
      expect(afterStopped.queueExhausted).toBe(true)

      const paused: EngineState = { ...stopped, status: 'paused' }
      const afterPaused = engineReducer(paused, { type: 'set-queue-exhausted', exhausted: true, now }, blitzGraph)
      expect(afterPaused.currentPhaseId).toBe(PhaseIdSchema.parse('blitz'))
      expect(afterPaused.status).toBe('paused')
      expect(afterPaused.queueExhausted).toBe(true)
    })

    test('halts at completed status when phase onCompletion is waitForManual', () => {
      const manualGraph: PhaseGraph = PhaseGraphSchema.parse({
        id: 'manual-blitz',
        name: 'Manual blitz graph',
        phases: [
          PhaseSchema.parse({
            ...phaseDefaults,
            completionPolicy: { kind: 'manualClear' },
            id: 'blitz',
            label: 'Blitz',
            kind: 'focus',
            duration: Temporal.Duration.from({ minutes: 15 }),
            logTarget: { kind: 'activeItem' },
          }),
          PhaseSchema.parse({
            ...phaseDefaults,
            id: 'wrapup',
            label: 'Wrap up',
            kind: 'break',
            duration: Temporal.Duration.from({ minutes: 5 }),
            logTarget: { kind: 'activeItem' },
          }),
        ],
        transitions: [
          { fromPhaseId: 'blitz', toPhaseId: 'wrapup', condition: { kind: 'queueExhausted' } },
        ],
      })
      const started = engineReducer(initialEngineState(manualGraph), { type: 'start', now }, manualGraph)
      const exhausted = engineReducer(started, { type: 'set-queue-exhausted', exhausted: true, now }, manualGraph)
      expect(exhausted.status).toBe('completed')
      expect(exhausted.currentPhaseId).toBe(PhaseIdSchema.parse('blitz'))
    })

    test('derives onComplete, onExit, and onEnter hook events on early phase termination', () => {
      const started = engineReducer(initialEngineState(blitzGraph), { type: 'start', now }, blitzGraph)
      const exhausted = engineReducer(started, { type: 'set-queue-exhausted', exhausted: true, now }, blitzGraph)

      const events = deriveHookEvents(started, exhausted, { type: 'set-queue-exhausted', exhausted: true }, blitzGraph)
      expect(events.map(e => e.event)).toEqual(['onComplete', 'onExit', 'onEnter'])
      expect(events[0]?.phase.id).toBe(PhaseIdSchema.parse('blitz'))
      expect(events[1]?.phase.id).toBe(PhaseIdSchema.parse('blitz'))
      expect(events[2]?.phase.id).toBe(PhaseIdSchema.parse('wrapup'))
    })
  })

  describe('record-item-completion and itemsTouched tracking', () => {
    test('completing an active item marks touch record as completed with timestamp', () => {
      const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
      const touched = engineReducer(started, {
        type: 'record-item-touch',
        item: {
          id: TaskQueueItemIdSchema.parse('task-1'),
          sourcePath: 'tasks/task-1.md',
          displayName: 'Task 1',
          status: 'viewed',
          completedAt: null,
        },
      }, testGraph)

      const completionTime = Temporal.Instant.from('2026-10-23T12:05:00Z')
      const completed = engineReducer(touched, {
        type: 'record-item-completion',
        completedAt: completionTime,
        now: completionTime,
      }, testGraph)

      const items = completed.session?.currentInstance?.itemsTouched
      expect(items).toEqual([
        {
          id: TaskQueueItemIdSchema.parse('task-1'),
          sourcePath: 'tasks/task-1.md',
          displayName: 'Task 1',
          status: 'completed',
          completedAt: completionTime,
        },
      ])
    })

    test('viewed item without completion remains viewed when another item is completed', () => {
      const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)
      const touch1 = engineReducer(started, {
        type: 'record-item-touch',
        item: {
          id: TaskQueueItemIdSchema.parse('task-1'),
          sourcePath: 'tasks/task-1.md',
          displayName: 'Task 1',
          status: 'viewed',
          completedAt: null,
        },
      }, testGraph)
      const touch2 = engineReducer(touch1, {
        type: 'record-item-touch',
        item: {
          id: TaskQueueItemIdSchema.parse('task-2'),
          sourcePath: 'tasks/task-2.md',
          displayName: 'Task 2',
          status: 'viewed',
          completedAt: null,
        },
      }, testGraph)

      const completionTime = Temporal.Instant.from('2026-10-23T12:05:00Z')
      const completed = engineReducer(touch2, {
        type: 'record-item-completion',
        itemId: TaskQueueItemIdSchema.parse('task-2'),
        completedAt: completionTime,
        now: completionTime,
      }, testGraph)

      const items = completed.session?.currentInstance?.itemsTouched
      expect(items?.[0]?.status).toBe('viewed')
      expect(items?.[0]?.completedAt).toBeNull()
      expect(items?.[1]?.status).toBe('completed')
      expect(items?.[1]?.completedAt).toEqual(completionTime)
    })

    test('multiple completed items accumulate in itemsTouched across sequential check-offs', () => {
      const started = engineReducer(initialEngineState(testGraph), { type: 'start', now }, testGraph)

      const item1Touch = {
        id: TaskQueueItemIdSchema.parse('chore-1'),
        sourcePath: 'chores/chore-1.md',
        displayName: 'Chore 1',
        status: 'viewed' as const,
        completedAt: null,
      }
      const item2Touch = {
        id: TaskQueueItemIdSchema.parse('chore-2'),
        sourcePath: 'chores/chore-2.md',
        displayName: 'Chore 2',
        status: 'viewed' as const,
        completedAt: null,
      }
      const item3Touch = {
        id: TaskQueueItemIdSchema.parse('chore-3'),
        sourcePath: 'chores/chore-3.md',
        displayName: 'Chore 3',
        status: 'viewed' as const,
        completedAt: null,
      }

      const t1 = Temporal.Instant.from('2026-10-23T12:01:00Z')
      const t2 = Temporal.Instant.from('2026-10-23T12:02:00Z')
      const t3 = Temporal.Instant.from('2026-10-23T12:03:00Z')

      const state1 = engineReducer(started, { type: 'record-item-touch', item: item1Touch }, testGraph)
      const state2 = engineReducer(state1, { type: 'record-item-completion', itemId: item1Touch.id, now: t1 }, testGraph)

      const state3 = engineReducer(state2, { type: 'record-item-touch', item: item2Touch }, testGraph)
      const state4 = engineReducer(state3, { type: 'record-item-completion', itemId: item2Touch.id, now: t2 }, testGraph)

      const state5 = engineReducer(state4, { type: 'record-item-touch', item: item3Touch }, testGraph)
      const state6 = engineReducer(state5, { type: 'record-item-completion', itemId: item3Touch.id, now: t3 }, testGraph)

      const items = state6.session?.currentInstance?.itemsTouched
      expect(items).toHaveLength(3)
      expect(items?.every(item => item.status === 'completed')).toBe(true)
      expect(items?.[0]?.completedAt).toEqual(t1)
      expect(items?.[1]?.completedAt).toEqual(t2)
      expect(items?.[2]?.completedAt).toEqual(t3)
    })

    test('record-item-completion returns unchanged state when session or currentInstance is null', () => {
      const state = initialEngineState(testGraph)
      const next = engineReducer(state, {
        type: 'record-item-completion',
        now,
      }, testGraph)
      expect(next).toBe(state)
    })
  })
})

describe('EngineStore stop vs tick when phase queue drains', () => {
  const queueSourceId = TaskSourceIdSchema.parse('blitz-tasks')

  function createBlitzHarness() {
    let items: readonly TaskQueueItem[] = [{
      id: TaskQueueItemIdSchema.parse('task-1'),
      sourcePath: 'tasks/task-1.md',
      displayName: 'Task 1',
      cycleStatus: 'pending',
      timeSpent: Temporal.Duration.from({ seconds: 0 }),
      lastCycledAt: null,
    }]
    const source: TaskSource = { getQueue: () => items }
    const taskSourceRegistry: TaskSourceRegistry = {
      resolve: id => (id === queueSourceId ? source : undefined),
    }
    const drainQueue = () => {
      items = []
    }

    let firedHooks: readonly string[] = []
    let observedSessionIds: readonly (string | null)[] = []
    const recordHook = (eventName: string): Hook => async (context) => {
      firedHooks = [...firedHooks, eventName]
      observedSessionIds = [...observedSessionIds, context.session?.id ?? null]
      return []
    }
    const hookRegistry: HookRegistry = {
      resolve: (name) => {
        if (name === 'complete' || name === 'skip' || name === 'exit') {
          return recordHook(name)
        }
        return undefined
      },
    }

    let inAppMessages: readonly string[] = []
    let systemMessages: readonly string[] = []
    const notificationPort = {
      notifyInApp: (msg: string) => {
        inAppMessages = [...inAppMessages, msg]
      },
      notifySystem: (title: string, body: string) => {
        systemMessages = [...systemMessages, `${title}: ${body}`]
      },
    }

    const graph = PhaseGraphSchema.parse({
      id: 'blitz-stop-vs-tick',
      name: 'Blitz stop vs tick graph',
      phases: [
        PhaseSchema.parse({
          ...phaseDefaults,
          id: 'blitz',
          label: 'Blitz',
          kind: 'focus',
          duration: Temporal.Duration.from({ minutes: 15 }),
          taskSourceId: queueSourceId,
          logTarget: { kind: 'activeItem' },
          onComplete: HookReferenceSchema.parse({ name: HookNameSchema.parse('complete'), params: {} }),
          onSkip: HookReferenceSchema.parse({ name: HookNameSchema.parse('skip'), params: {} }),
          onExit: HookReferenceSchema.parse({ name: HookNameSchema.parse('exit'), params: {} }),
        }),
        PhaseSchema.parse({
          ...phaseDefaults,
          id: 'wrapup',
          label: 'Wrap up',
          kind: 'break',
          duration: Temporal.Duration.from({ minutes: 5 }),
          logTarget: { kind: 'activeItem' },
        }),
      ],
      transitions: [
        { fromPhaseId: 'blitz', toPhaseId: 'wrapup', condition: { kind: 'queueExhausted' } },
        { fromPhaseId: 'blitz', toPhaseId: 'wrapup', condition: { kind: 'always' } },
      ],
    })

    const store = new EngineStore(graph, {
      taskSourceRegistry,
      hookRegistry,
      notificationPort,
    })

    return {
      store,
      drainQueue,
      getFiredHooks: () => firedHooks,
      getObservedSessionIds: () => observedSessionIds,
      getInAppMessages: () => inAppMessages,
      getSystemMessages: () => systemMessages,
    }
  }

  test('stop resets to initial stopped state without completing or notifying when queue drains', async () => {
    const harness = createBlitzHarness()
    await harness.store.dispatch({ type: 'start' })
    const startedSessionId = harness.store.getState().session?.id ?? null
    expect(startedSessionId).not.toBeNull()
    expect(harness.store.getState().status).toBe('running')

    harness.drainQueue()
    await harness.store.dispatch({ type: 'stop' })

    const state = harness.store.getState()
    expect(state.status).toBe('stopped')
    expect(state.session).toBeNull()
    expect(state.currentPhaseId).toBe(PhaseIdSchema.parse('blitz'))
    expect(state.queueExhausted).toBe(false)

    expect(harness.getFiredHooks()).toEqual(['exit'])
    expect(harness.getObservedSessionIds()).toEqual([startedSessionId])
    expect(harness.getInAppMessages()).toEqual([])
    expect(harness.getSystemMessages()).toEqual([])
  })

  test('tick still advances an exhausted running phase under its existing policy', async () => {
    const harness = createBlitzHarness()
    await harness.store.dispatch({ type: 'start' })
    expect(harness.store.getState().status).toBe('running')

    harness.drainQueue()
    await harness.store.dispatch({ type: 'tick' })

    const state = harness.store.getState()
    expect(state.currentPhaseId).toBe(PhaseIdSchema.parse('wrapup'))
    expect(state.queueExhausted).toBe(true)
    expect(harness.getFiredHooks()).toEqual(['complete', 'exit'])
    expect(harness.getInAppMessages()).toEqual([
      'Routine Flow: Blitz completed early — all tasks finished',
      'Routine Flow: Wrap up phase started',
    ])
  })
})

describe('timed phase expiration and elapsed tick handling', () => {
  function buildTwoPhaseGraph(options: {
    readonly duration: Temporal.Duration
    readonly onCompletion?: 'waitForManual' | 'autoAdvance'
  }): PhaseGraph {
    return PhaseGraphSchema.parse({
      id: 'timed-expiration',
      name: 'Timed Expiration',
      phases: [
        PhaseSchema.parse({
          ...phaseDefaults,
          id: 'focus',
          label: 'Focus',
          kind: 'focus',
          duration: options.duration,
          onCompletion: options.onCompletion ?? 'autoAdvance',
          logTarget: { kind: 'activeItem' },
        }),
        PhaseSchema.parse({
          ...phaseDefaults,
          id: 'break',
          label: 'Break',
          kind: 'break',
          duration: Temporal.Duration.from({ seconds: 5 }),
          logTarget: { kind: 'activeItem' },
        }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
      ],
    })
  }

  test('1s running phase completes on the first 1s tick and extra tick does not re-complete', () => {
    const graph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ seconds: 1 }),
      onCompletion: 'waitForManual',
    })
    const started = engineReducer(initialEngineState(graph), { type: 'start', now }, graph)

    const afterFirstTick = engineReducer(
      started,
      { type: 'tick', now: now.add({ seconds: 1 }) },
      graph,
    )
    expect(afterFirstTick.status).toBe('completed')
    expect(afterFirstTick.currentPhaseId).toBe(focusId)
    expect(afterFirstTick.remaining?.total({ unit: 'seconds' })).toBe(0)

    const afterExtraTick = engineReducer(
      afterFirstTick,
      { type: 'tick', now: now.add({ seconds: 2 }) },
      graph,
    )
    expect(afterExtraTick).toBe(afterFirstTick)
  })

  test('fractional 1.5s phase remains 0.5s running after 1s, then completes once on next 1s tick with remaining clamped to PT0S', () => {
    const manualGraph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ milliseconds: 1500 }),
      onCompletion: 'waitForManual',
    })
    const startedManual = engineReducer(initialEngineState(manualGraph), { type: 'start', now }, manualGraph)

    const after1s = engineReducer(
      startedManual,
      { type: 'tick', now: now.add({ seconds: 1 }), elapsed: Temporal.Duration.from({ seconds: 1 }) },
      manualGraph,
    )
    expect(after1s.status).toBe('running')
    expect(after1s.remaining?.total({ unit: 'milliseconds' })).toBe(500)

    const after2s = engineReducer(
      after1s,
      { type: 'tick', now: now.add({ seconds: 2 }), elapsed: Temporal.Duration.from({ seconds: 1 }) },
      manualGraph,
    )
    expect(after2s.status).toBe('completed')
    expect(after2s.remaining?.toString()).toBe('PT0S')

    const autoGraph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ milliseconds: 1500 }),
      onCompletion: 'autoAdvance',
    })
    const startedAuto = engineReducer(initialEngineState(autoGraph), { type: 'start', now }, autoGraph)
    const autoAfter1s = engineReducer(
      startedAuto,
      { type: 'tick', now: now.add({ seconds: 1 }), elapsed: Temporal.Duration.from({ seconds: 1 }) },
      autoGraph,
    )
    expect(autoAfter1s.status).toBe('running')
    const autoAfter2s = engineReducer(
      autoAfter1s,
      { type: 'tick', now: now.add({ seconds: 2 }), elapsed: Temporal.Duration.from({ seconds: 1 }) },
      autoGraph,
    )
    expect(autoAfter2s.status).toBe('stopped')
    expect(autoAfter2s.currentPhaseId).toBe(breakId)
    expect(autoAfter2s.phaseVisitCounts[focusId]).toBe(1)
  })

  test('delayed callback or system sleep (8s / 30m) completes once without cascading', () => {
    const manualGraph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ seconds: 5 }),
      onCompletion: 'waitForManual',
    })
    const startedManual = engineReducer(initialEngineState(manualGraph), { type: 'start', now }, manualGraph)
    const manualAfter8s = engineReducer(
      startedManual,
      { type: 'tick', now: now.add({ seconds: 8 }), elapsed: Temporal.Duration.from({ seconds: 8 }) },
      manualGraph,
    )
    expect(manualAfter8s.status).toBe('completed')
    expect(manualAfter8s.currentPhaseId).toBe(focusId)
    expect(manualAfter8s.remaining?.total({ unit: 'milliseconds' })).toBe(0)

    const autoGraph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ seconds: 5 }),
      onCompletion: 'autoAdvance',
    })
    const startedAuto = engineReducer(initialEngineState(autoGraph), { type: 'start', now }, autoGraph)
    const autoAfter30m = engineReducer(
      startedAuto,
      { type: 'tick', now: now.add({ minutes: 30 }), elapsed: Temporal.Duration.from({ minutes: 30 }) },
      autoGraph,
    )
    expect(autoAfter30m.status).toBe('stopped')
    expect(autoAfter30m.currentPhaseId).toBe(breakId)
    expect(autoAfter30m.remaining?.total({ unit: 'seconds' })).toBe(5)
    expect(autoAfter30m.phaseVisitCounts[focusId]).toBe(1)
  })

  test('negative elapsed, paused, and stopped ticks are no-ops', () => {
    const graph = buildTwoPhaseGraph({ duration: Temporal.Duration.from({ seconds: 5 }) })
    const stopped = initialEngineState(graph)
    expect(engineReducer(stopped, { type: 'tick', now }, graph)).toBe(stopped)

    const running = engineReducer(stopped, { type: 'start', now }, graph)
    expect(
      engineReducer(running, { type: 'tick', now, elapsed: Temporal.Duration.from({ seconds: -2 }) }, graph),
    ).toBe(running)

    const paused = engineReducer(running, { type: 'pause' }, graph)
    expect(engineReducer(paused, { type: 'tick', now }, graph)).toBe(paused)
  })

  test('end-to-end controlled clock with EngineStore and TimerTicker handles pause/resume, delayed callback, and speed multiplier', async () => {
    let current = Temporal.Instant.from('2026-01-01T00:00:00Z')
    const clock = () => current
    let speed = 1

    let callbacks: (() => void)[] = []
    const timers: TickerTimers = {
      setInterval: (cb) => {
        callbacks = [...callbacks, cb]
        return callbacks.length
      },
      clearInterval: () => {},
    }

    const graph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ seconds: 10 }),
      onCompletion: 'autoAdvance',
    })
    const store = new EngineStore(graph, { clock })

    let pending: Promise<unknown> = Promise.resolve()
    const ticker = new TimerTicker(
      (action) => {
        pending = store.dispatch(action)
      },
      { timers, now: clock, getSpeedMultiplier: () => speed },
    )

    store.subscribe((state) => {
      if (state.status === 'running') {
        ticker.start()
      }
      else {
        ticker.stop()
      }
    })

    await store.dispatch({ type: 'start' })
    expect(store.getState().session?.startedAt.toString()).toBe('2026-01-01T00:00:00Z')

    // Pause for 5 minutes: paused time must not count toward remaining
    await store.dispatch({ type: 'pause' })
    current = current.add({ minutes: 5 })
    await store.dispatch({ type: 'resume' })
    expect(store.getState().remaining?.total({ unit: 'seconds' })).toBe(10)

    // Delayed callback of 3s at 1x -> 7s remaining
    current = current.add({ seconds: 3 })
    callbacks.at(-1)?.()
    await pending
    expect(store.getState().remaining?.total({ unit: 'seconds' })).toBe(7)

    // Switch to 2x and restart ticker; 3.5s real elapsed -> 7s scaled -> completes focus phase
    speed = 2
    ticker.restart()
    current = current.add({ milliseconds: 3500 })
    callbacks.at(-1)?.()
    await pending

    const finalState = store.getState()
    expect(finalState.status).toBe('stopped')
    expect(finalState.currentPhaseId).toBe(breakId)
    expect(finalState.session?.history.at(-1)?.endedAt?.toString()).toBe('2026-01-01T00:05:06.5Z')
  })

  test('start and resume do not mark a manual-clear completed phase running', () => {
    const graph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ seconds: 10 }),
      onCompletion: 'waitForManual',
    })
    const started = engineReducer(initialEngineState(graph), { type: 'start', now }, graph)
    const completed = engineReducer(started, { type: 'finish-phase', now: now.add({ seconds: 5 }) }, graph)
    expect(completed.status).toBe('completed')

    const afterResume = engineReducer(completed, { type: 'resume' }, graph)
    expect(afterResume).toBe(completed)
    expect(afterResume.status).toBe('completed')

    const afterStart = engineReducer(completed, { type: 'start', filePath: 'task.md', now: now.add({ seconds: 6 }) }, graph)
    expect(afterStart).toBe(completed)
    expect(afterStart.status).toBe('completed')

    // Clearing via advance-phase moves on and records the completed instance in history
    const advanced = engineReducer(completed, { type: 'advance-phase', now: now.add({ seconds: 7 }) }, graph)
    expect(advanced.status).toBe('stopped')
    expect(advanced.currentPhaseId).toBe(breakId)
    expect(advanced.session?.history).toHaveLength(1)
    expect(advanced.session?.history[0]?.endReason).toBe('completed')
  })

  test('resume is a no-op when routine has ended, and start opens a fresh session from the first phase', () => {
    const graph = buildTwoPhaseGraph({
      duration: Temporal.Duration.from({ seconds: 10 }),
      onCompletion: 'autoAdvance',
    })
    let state = engineReducer(initialEngineState(graph), { type: 'start', now }, graph)
    state = engineReducer(state, { type: 'finish-phase', now: now.add({ seconds: 10 }) }, graph)
    state = engineReducer(state, { type: 'start', now: now.add({ seconds: 11 }) }, graph)
    const endedAt = now.add({ seconds: 20 })
    const ended = engineReducer(state, { type: 'finish-phase', now: endedAt }, graph)

    expect(ended.status).toBe('ended')
    expect(ended.session?.endedAt?.toString()).toBe(endedAt.toString())
    expect(ended.session?.currentInstance).toBeNull()
    expect(ended.session?.history).toHaveLength(2)

    const afterResume = engineReducer(ended, { type: 'resume' }, graph)
    expect(afterResume).toBe(ended)
    expect(afterResume.status).toBe('ended')
    expect(afterResume.session?.currentInstance).toBeNull()

    const restartAt = now.add({ seconds: 30 })
    const restarted = engineReducer(ended, { type: 'start', now: restartAt }, graph)
    expect(restarted.status).toBe('running')
    expect(restarted.currentPhaseId).toBe(focusId)
    expect(restarted.remaining?.total({ unit: 'seconds' })).toBe(10)
    expect(restarted.phaseVisitCounts).toEqual({})
    expect(restarted.session).not.toBeNull()
    expect(restarted.session?.id).not.toBe(ended.session?.id)
    expect(restarted.session?.startedAt.toString()).toBe(restartAt.toString())
    expect(restarted.session?.endedAt).toBeNull()
    expect(restarted.session?.history).toEqual([])
    expect(restarted.session?.currentInstance?.phaseId).toBe(focusId)
    expect(restarted.session?.currentInstance?.endedAt).toBeNull()
  })
})
