import { test, expect, describe } from 'bun:test'
import { decideStartAction, formatRoutineIssue, formatRoutineIssuePath, getPrimaryTransportLabel, resolveRoutineGraph } from '../../src/timer/routine-selection'
import { PhaseGraphIdSchema } from '../../src/domain/phase/phase-graph'

const defaultId = PhaseGraphIdSchema.parse('default')
const standupId = PhaseGraphIdSchema.parse('standup')

const focusRoutine = {
  id: 'focus-routine',
  name: 'Focus routine',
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
  // Self-loop: a real single-phase routine still needs a way out, or checkPhaseGraphIntegrity's
  // "reachable phase with no outgoing transitions" check (flow-gu1.31) rejects it.
  transitions: [{ fromPhaseId: 'focus', toPhaseId: 'focus', condition: { kind: 'always' } }],
}

function routineFile(graph: unknown): string {
  return `\`\`\`json\n${JSON.stringify(graph)}\n\`\`\`\n`
}

describe('resolveRoutineGraph', () => {
  test('a valid routine file resolves to a loaded PhaseGraph', () => {
    const resolution = resolveRoutineGraph(routineFile(focusRoutine))

    expect(resolution.kind).toBe('loaded')
    expect(resolution.kind === 'loaded' && resolution.graph.id).toBe(PhaseGraphIdSchema.parse('focus-routine'))
  })

  test('an unparseable routine file resolves to an error carrying the parse failure message', () => {
    const resolution = resolveRoutineGraph('no fenced block here')

    expect(resolution.kind).toBe('error')
    expect(resolution.kind === 'error' && resolution.error.message).toContain('no fenced JSON code block')
  })
})

describe('decideStartAction', () => {
  test('starts immediately when no session is in progress (stopped)', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'stopped' }, defaultId)
    expect(action).toBe('start')
  })

  test('starts immediately when the running session already matches the requested routine', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'running' }, defaultId)
    expect(action).toBe('start')
  })

  test('confirms when a different routine is running', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'running' }, standupId)
    expect(action).toBe('confirm')
  })

  test('confirms when a different routine is paused (still in progress)', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'paused' }, standupId)
    expect(action).toBe('confirm')
  })

  test('confirms when a different routine is completed (still in progress)', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'completed' }, standupId)
    expect(action).toBe('confirm')
  })

  test('starts immediately when a different routine is only stopped (no progress to lose)', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'stopped' }, standupId)
    expect(action).toBe('start')
  })

  test('starts immediately when a different routine has already ended (no in-progress session)', () => {
    const action = decideStartAction({ graphId: defaultId, status: 'ended' }, standupId)
    expect(action).toBe('start')
  })
})

describe('getPrimaryTransportLabel', () => {
  test('returns Start when active routine is stopped', () => {
    expect(getPrimaryTransportLabel(true, 'stopped')).toBe('Start')
  })

  test('returns Pause when active routine is running', () => {
    expect(getPrimaryTransportLabel(true, 'running')).toBe('Pause')
  })

  test('returns Resume when active routine is paused', () => {
    expect(getPrimaryTransportLabel(true, 'paused')).toBe('Resume')
  })

  test('returns null when active routine is completed (manual-clear uses Clear and Reset)', () => {
    expect(getPrimaryTransportLabel(true, 'completed')).toBeNull()
  })

  test('returns Restart when active routine has ended', () => {
    expect(getPrimaryTransportLabel(true, 'ended')).toBe('Restart')
  })

  test('returns Start when viewing an inactive routine and engine is stopped', () => {
    expect(getPrimaryTransportLabel(false, 'stopped')).toBe('Start')
  })

  test('returns Switch routine when viewing an inactive routine while another is running', () => {
    expect(getPrimaryTransportLabel(false, 'running')).toBe('Switch routine')
  })

  test('returns Switch routine when viewing an inactive routine while another is paused', () => {
    expect(getPrimaryTransportLabel(false, 'paused')).toBe('Switch routine')
  })

  test('returns Switch routine when viewing an inactive routine while another is completed', () => {
    expect(getPrimaryTransportLabel(false, 'completed')).toBe('Switch routine')
  })

  test('returns Start when viewing an inactive routine while another has ended', () => {
    expect(getPrimaryTransportLabel(false, 'ended')).toBe('Start')
  })
})

describe('formatRoutineIssue', () => {
  test('formats nested object and array segments into dot/bracket notation', () => {
    expect(formatRoutineIssuePath(['phases', 0, 'duration'])).toBe('phases[0].duration')
    expect(formatRoutineIssuePath(['id'])).toBe('id')
    expect(formatRoutineIssuePath([])).toBe('')
  })

  test('prefixes issue message with formatted path when non-empty', () => {
    expect(formatRoutineIssue({ path: ['phases', 1, 'label'], message: 'Required' })).toBe('phases[1].label: Required')
  })

  test('returns message alone when path is empty', () => {
    expect(formatRoutineIssue({ path: [], message: 'Duplicate phase id' })).toBe('Duplicate phase id')
  })
})
