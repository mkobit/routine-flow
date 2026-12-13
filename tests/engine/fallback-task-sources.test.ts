import { describe, expect, test } from 'bun:test'
import { TaskSourceIdSchema } from '../../src/domain/queue/task-source'
import { FallbackTaskSourceManager } from '../../src/adapters/obsidian/bases/fallback-task-sources'
import { createTaskSourceRegistry } from '../../src/timer/task-source-registry'
import { resolveActiveFilePath } from '../../src/timer/queue-advance'
import { EngineStore } from '../../src/timer/store'
import { PhaseGraphSchema } from '../../src/domain/phase/phase-graph'
import { PhaseSchema } from '../../src/domain/phase/phase'
import { HookNameSchema, HookReferenceSchema } from '../../src/domain/hook/hook-reference'
import type { HookContext, HookRegistry } from '../../src/domain/hook/hook'

const focusId = TaskSourceIdSchema.parse('focus-queue')
const breakId = TaskSourceIdSchema.parse('break-queue')

describe('FallbackTaskSourceManager', () => {
  test('retainIfUnprovided registers fallback when no live view is registered, and skips when another scope is still registered', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)
    const liveScope = { view: 'live' }

    // Another live view still provides focusId -> retainIfUnprovided is a no-op.
    registry.register(focusId, { getQueue: () => [] }, liveScope)
    manager.retainIfUnprovided(focusId, {
      entries: [{ path: 'tasks/a.md', basename: 'a', frontmatter: undefined }],
    })
    expect(registry.resolve(focusId)?.getQueue()).toEqual([])

    // Unregistering the live view leaves focusId unprovided -> retainIfUnprovided registers fallback.
    registry.unregisterScope(liveScope)
    manager.retainIfUnprovided(focusId, {
      entries: [{ path: 'tasks/a.md', basename: 'a', frontmatter: undefined }],
    })
    expect(registry.resolve(focusId)?.getQueue().map(i => i.sourcePath)).toEqual(['tasks/a.md'])
  })

  test('clearForSource removes fallback when a live view re-registers', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [{ path: 'tasks/a.md', basename: 'a', frontmatter: undefined }],
    })
    expect(registry.resolve(focusId)?.getQueue()).toHaveLength(1)

    manager.clearForSource(focusId)
    expect(registry.resolve(focusId)).toBeUndefined()
  })

  test('clearAll clears all tracked fallback sources when routine stops', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [{ path: 'tasks/a.md', basename: 'a', frontmatter: undefined }],
    })
    manager.retainIfUnprovided(breakId, {
      entries: [{ path: 'tasks/b.md', basename: 'b', frontmatter: undefined }],
    })

    manager.clearAll()

    expect(registry.resolve(focusId)).toBeUndefined()
    expect(registry.resolve(breakId)).toBeUndefined()
  })

  test('handleFileChanged updates routine-status, routine-priority, routine-time-spent, and extraProperties, and ignores unrelated files', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [
        { path: 'tasks/a.md', basename: 'a', frontmatter: { 'routine-priority': 1, 'estimate': '10m' } },
        { path: 'tasks/b.md', basename: 'b', frontmatter: { 'routine-priority': 2, 'estimate': '5m' } },
      ],
      extraPropertiesLens: ['estimate'],
    })

    const unrelatedChanged = manager.handleFileChanged('notes/unrelated.md', { 'routine-status': 'done' })
    expect(unrelatedChanged).toBe(false)

    const changed = manager.handleFileChanged('tasks/a.md', {
      'routine-status': 'done',
      'routine-priority': 10,
      'routine-time-spent': 'PT15M',
      'estimate': '20m',
    })
    expect(changed).toBe(true)

    const queue = registry.resolve(focusId)?.getQueue() ?? []
    // Priority 10 sorts after priority 2.
    expect(queue.map(i => i.sourcePath)).toEqual(['tasks/b.md', 'tasks/a.md'])
    const updatedA = queue[1]
    expect(updatedA?.cycleStatus).toBe('done')
    expect(updatedA?.timeSpent.toString()).toBe('PT15M')
    expect(updatedA?.extraProperties).toEqual({ estimate: '20m' })
  })

  test('handleFileDeleted removes matching entry and ignores unrelated files', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [
        { path: 'tasks/a.md', basename: 'a', frontmatter: undefined },
        { path: 'tasks/b.md', basename: 'b', frontmatter: undefined },
      ],
    })

    expect(manager.handleFileDeleted('tasks/missing.md')).toBe(false)
    expect(manager.handleFileDeleted('tasks/a.md')).toBe(true)

    const queue = registry.resolve(focusId)?.getQueue() ?? []
    expect(queue.map(i => i.sourcePath)).toEqual(['tasks/b.md'])
  })

  test('handleFileRenamed updates path and basename and ignores unrelated files', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [
        { path: 'tasks/a.md', basename: 'a', frontmatter: { 'routine-status': 'active' } },
      ],
    })

    expect(manager.handleFileRenamed('tasks/missing.md', 'tasks/new.md', 'new')).toBe(false)
    expect(manager.handleFileRenamed('tasks/a.md', 'tasks/renamed.md', 'renamed')).toBe(true)

    const queue = registry.resolve(focusId)?.getQueue() ?? []
    expect(queue).toHaveLength(1)
    expect(queue[0]?.sourcePath).toBe('tasks/renamed.md')
    expect(queue[0]?.displayName).toBe('renamed')
    expect(queue[0]?.cycleStatus).toBe('active')
  })

  test('preserves preserveInputOrder across retainIfUnprovided and handleFileChanged', () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [
        { path: 'tasks/b.md', basename: 'b', frontmatter: { 'routine-priority': 10 } },
        { path: 'tasks/a.md', basename: 'a', frontmatter: { 'routine-priority': -5 } },
      ],
      preserveInputOrder: true,
    })

    expect(registry.resolve(focusId)?.getQueue().map(i => i.sourcePath)).toEqual([
      'tasks/b.md',
      'tasks/a.md',
    ])

    const changed = manager.handleFileChanged('tasks/b.md', { 'routine-priority': 99 })
    expect(changed).toBe(true)
    expect(registry.resolve(focusId)?.getQueue().map(i => i.sourcePath)).toEqual([
      'tasks/b.md',
      'tasks/a.md',
    ])
  })

  test('renaming the active second task in a fallback source preserves it and passes newPath to completion hooks', async () => {
    const registry = createTaskSourceRegistry()
    const manager = new FallbackTaskSourceManager(registry)

    manager.retainIfUnprovided(focusId, {
      entries: [
        { path: 'tasks/a.md', basename: 'a', frontmatter: undefined },
        { path: 'tasks/b.md', basename: 'b', frontmatter: undefined },
      ],
    })

    let recordedContexts: readonly HookContext[] = []
    const hookRegistry: HookRegistry = {
      resolve: name => name === 'record'
        ? async (context) => {
          recordedContexts = [...recordedContexts, context]
          return []
        }
        : undefined,
    }

    const graph = PhaseGraphSchema.parse({
      id: 'rename-test',
      name: 'Rename test',
      phases: [
        PhaseSchema.parse({
          id: 'focus',
          label: 'Focus',
          kind: 'focus',
          duration: Temporal.Duration.from({ seconds: 10 }),
          taskSourceId: focusId,
          completionPolicy: null,
          notification: null,
          logTarget: { kind: 'activeItem' },
          onEnter: null,
          onComplete: HookReferenceSchema.parse({ name: HookNameSchema.parse('record'), params: {} }),
          onSkip: null,
          onExit: null,
        }),
        PhaseSchema.parse({
          id: 'break',
          label: 'Break',
          kind: 'break',
          duration: Temporal.Duration.from({ seconds: 5 }),
          taskSourceId: null,
          completionPolicy: null,
          notification: null,
          logTarget: { kind: 'activeItem' },
          onEnter: null,
          onComplete: null,
          onSkip: null,
          onExit: null,
        }),
      ],
      transitions: [
        { fromPhaseId: 'focus', toPhaseId: 'break', condition: { kind: 'always' } },
        { fromPhaseId: 'break', toPhaseId: 'focus', condition: { kind: 'always' } },
      ],
    })

    const store = new EngineStore(graph, { taskSourceRegistry: registry, hookRegistry })
    await store.dispatch({ type: 'start', filePath: 'tasks/b.md' })

    const renamed = manager.handleFileRenamed('tasks/b.md', 'tasks/b-renamed.md', 'b-renamed')
    expect(renamed).toBe(true)

    const queuePaths = registry.resolve(focusId)?.getQueue().map(i => i.sourcePath) ?? []
    const resolved = resolveActiveFilePath(store.getState().activeFilePath, queuePaths, {
      oldPath: 'tasks/b.md',
      newPath: 'tasks/b-renamed.md',
    })
    expect(resolved).toBe('tasks/b-renamed.md')

    await store.dispatch({ type: 'set-active-file', filePath: resolved })
    await store.dispatch({ type: 'finish-phase' })

    expect(recordedContexts).toHaveLength(1)
    expect(recordedContexts[0]?.activeFilePath).toBe('tasks/b-renamed.md')
  })
})
