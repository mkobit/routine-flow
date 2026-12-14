import { test, expect, describe } from 'bun:test'
import { parseRoutineFile } from '../../src/domain/routine/routine-file'
import { PhaseGraphIdSchema } from '../../src/domain/phase/phase-graph'

const validPhaseGraph = {
  id: 'standup',
  name: 'Standup routine',
  phases: [
    {
      id: 'turn',
      name: 'Turn',
      label: 'Turn',
      kind: 'focus',
      duration: 'PT25M',
      onCompletion: 'autoAdvance',
      taskSourceId: null,
      logTarget: { kind: 'activeItem' },
      handlers: {
        onEnter: [],
        onComplete: [],
        onSkip: [],
        onExit: [],
      },
    },
  ],
  transitions: [{ from: 'turn', to: 'turn', guard: { kind: 'always' } }],
}

function routineFile(graph: unknown): string {
  return `---\nis-routine: true\n---\n\n# Standup routine\n\n\`\`\`json\n${JSON.stringify(graph, null, 2)}\n\`\`\`\n`
}

describe('parseRoutineFile', () => {
  test('parses a valid single fenced JSON block into a PhaseGraph', () => {
    const result = parseRoutineFile(routineFile(validPhaseGraph))

    expect(result.success).toBe(true)
    expect(result.success && result.graph.id).toBe(PhaseGraphIdSchema.parse('standup'))
    expect(result.success && result.graph.phases[0]?.duration?.total({ unit: 'minutes' })).toBe(25)
  })

  test('converts a well-formed ISO 8601 duration string to a Temporal.Duration, not a string', () => {
    const result = parseRoutineFile(routineFile(validPhaseGraph))

    expect(result.success).toBe(true)
    expect(typeof (result.success && result.graph.phases[0]?.duration)).not.toBe('string')
  })

  test('defaults actions to an empty array when omitted from a phase definition', () => {
    const result = parseRoutineFile(routineFile(validPhaseGraph))

    expect(result.success).toBe(true)
    expect(result.success && result.graph.phases[0]?.actions).toEqual([])
  })

  test('parses a phase with actions including queueCycle, markDone, setFrontmatter, and deferDuration', () => {
    const actions = [
      { id: 'act-1', label: 'Cycle', payload: { kind: 'queueCycle' } },
      { id: 'act-2', label: 'Done', style: 'primary', payload: { kind: 'markDone' } },
      { id: 'act-3', label: 'Priority', payload: { kind: 'setFrontmatter', property: 'priority', value: 1 } },
      { id: 'act-4', label: 'Defer 1 day', payload: { kind: 'deferDuration', after: 'P1D' } },
    ]
    const graph = {
      ...validPhaseGraph,
      phases: [{ ...validPhaseGraph.phases[0], actions }],
    }
    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(true)
    if (result.success) {
      const parsedActions = result.graph.phases[0]?.actions
      expect(parsedActions).toHaveLength(4)
      expect(parsedActions?.[0]).toEqual({ id: 'act-1', label: 'Cycle', payload: { kind: 'queueCycle' } })
      expect(parsedActions?.[1]).toEqual({ id: 'act-2', label: 'Done', style: 'primary', payload: { kind: 'markDone' } })
      expect(parsedActions?.[2]).toEqual({ id: 'act-3', label: 'Priority', payload: { kind: 'setFrontmatter', property: 'priority', value: 1 } })
      expect(parsedActions?.[3]?.id).toBe('act-4')
      expect(parsedActions?.[3]?.payload.kind).toBe('deferDuration')
      if (parsedActions?.[3]?.payload.kind === 'deferDuration') {
        expect(parsedActions[3].payload.after).toEqual(Temporal.Duration.from('P1D'))
      }
    }
  })

  test('a malformed ISO 8601 duration string fails with a RoutineParseError, not a throw', () => {
    const graph = { ...validPhaseGraph, phases: [{ ...validPhaseGraph.phases[0], duration: '25 minutes' }] }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.message).toContain('Invalid ISO 8601 duration')
  })

  test('a malformed deferDuration action duration string fails with a RoutineParseError', () => {
    const graph = {
      ...validPhaseGraph,
      phases: [
        {
          ...validPhaseGraph.phases[0],
          actions: [{ id: 'act-bad', label: 'Bad Defer', payload: { kind: 'deferDuration', after: 'invalid-iso' } }],
        },
      ],
    }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.message).toContain('Invalid ISO 8601 duration')
  })

  test('malformed JSON in the fenced block fails with a RoutineParseError, not a throw', () => {
    const content = '---\nis-routine: true\n---\n\n```json\n{ not valid json\n```\n'

    const result = parseRoutineFile(content)

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.message).toContain('not valid JSON')
  })

  test('JSON that fails PhaseGraphSchema validation fails with issue detail', () => {
    const invalidGraph = { ...validPhaseGraph, phases: [] }

    const result = parseRoutineFile(routineFile(invalidGraph))

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.issues && result.error.issues.length > 0).toBe(true)
    expect(result.success === false && result.error.issues?.[0]?.path).toEqual(['phases'])
  })

  test('a transition referencing a nonexistent phase id fails referential-integrity validation', () => {
    const graph = {
      ...validPhaseGraph,
      transitions: [{ from: 'turn', to: 'ghost', guard: { kind: 'always' } }],
    }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.message).toContain('referential-integrity')
    expect(result.success === false && result.error.issues?.[0]?.message).toContain('"ghost"')
  })

  test('a duplicated phase id fails referential-integrity validation', () => {
    const graph = { ...validPhaseGraph, phases: [validPhaseGraph.phases[0], validPhaseGraph.phases[0]] }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.issues?.[0]?.message).toBe('Phase id "turn" is declared more than once.')
  })

  test('a reachable phase with no outgoing transitions (terminal node) parses and validates successfully', () => {
    const graph = { ...validPhaseGraph, transitions: [] }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(true)
  })

  test('a note body with zero fenced JSON blocks fails with a RoutineParseError', () => {
    const content = '---\nis-routine: true\n---\n\nNo code block here.\n'

    const result = parseRoutineFile(content)

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.message).toContain('no fenced JSON code block')
  })

  test('a note body with multiple fenced JSON blocks fails with a RoutineParseError', () => {
    const content = `---\nis-routine: true\n---\n\n\`\`\`json\n${JSON.stringify(validPhaseGraph)}\n\`\`\`\n\n\`\`\`json\n${JSON.stringify(validPhaseGraph)}\n\`\`\`\n`

    const result = parseRoutineFile(content)

    expect(result.success).toBe(false)
    expect(result.success === false && result.error.message).toContain('2 fenced JSON code blocks')
  })

  test('parses a phase with queryFilter', () => {
    const graph = {
      ...validPhaseGraph,
      phases: [
        {
          ...validPhaseGraph.phases[0],
          taskSourceId: 'inbox-queue',
          queryFilter: {
            property: 'status',
            value: 'inbox',
          },
        },
      ],
    }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(true)
    expect(result.success && result.graph.phases[0]?.queryFilter).toEqual({
      property: 'note.status',
      value: 'inbox',
    })
  })

  test.each(['P1Y', 'P1M', 'P1W', 'P1Y2M', 'P1WT30M'])(
    'rejects calendar unit duration %s on a phase countdown at routine load',
    (calendarDuration) => {
      const graph = {
        ...validPhaseGraph,
        phases: [{ ...validPhaseGraph.phases[0], duration: calendarDuration }],
      }

      const result = parseRoutineFile(routineFile(graph))

      expect(result.success).toBe(false)
      if (!result.success) {
        const issue = result.error.issues?.[0]
        expect(issue?.path).toEqual(['phases', 0, 'duration'])
        expect(issue?.message).toContain('duration')
        expect(issue?.message).toContain('PT25M')
      }
    },
  )

  test.each(['PT45S', 'PT25M', 'PT1H30M', 'P1D'])(
    'accepts fixed unit duration %s on a phase countdown at routine load',
    (fixedDuration) => {
      const graph = {
        ...validPhaseGraph,
        phases: [{ ...validPhaseGraph.phases[0], duration: fixedDuration }],
      }

      const result = parseRoutineFile(routineFile(graph))

      expect(result.success).toBe(true)
    },
  )

  test('accepts a manual phase with null duration at routine load', () => {
    const graph = {
      ...validPhaseGraph,
      phases: [{ ...validPhaseGraph.phases[0], duration: null, onCompletion: 'waitForManual' }],
    }

    const result = parseRoutineFile(routineFile(graph))

    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.graph.phases[0]?.duration).toBeNull()
    }
  })

  test.each(['P1Y', 'P1M', 'P1W'])(
    'accepts calendar unit duration %s in deferDuration queue item actions at routine load',
    (calendarDuration) => {
      const graph = {
        ...validPhaseGraph,
        phases: [
          {
            ...validPhaseGraph.phases[0],
            actions: [
              { id: 'defer-cal', label: 'Defer', payload: { kind: 'deferDuration', after: calendarDuration } },
            ],
          },
        ],
      }

      const result = parseRoutineFile(routineFile(graph))

      expect(result.success).toBe(true)
      if (result.success) {
        const action = result.graph.phases[0]?.actions[0]
        expect(action?.payload).toEqual({
          kind: 'deferDuration',
          after: Temporal.Duration.from(calendarDuration),
        })
      }
    },
  )
})
