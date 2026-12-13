import { deriveHookEvents, engineReducer, initialEngineState } from './reducer'
import type { EngineAction, StampedEngineAction } from './reducer'
import type { EngineState } from '../domain/session/engine-state'
import type { PhaseGraph } from '../domain/phase/phase-graph'
import type { PhaseNode, PhaseId } from '../domain/phase/phase'
import { closePhaseInstance } from '../domain/session/session'
import type { PhaseInstance, PhaseInstanceId, Session } from '../domain/session/session'
import type { HookEvent, HookInvocationOutcome } from '../domain/hook/hook'
import { applyMutations } from '../domain/mutation/apply-mutations'
import type { ApplyMutationsResult } from '../domain/mutation/apply-mutations'
import { deriveActionMutations } from '../domain/action/derive-action-mutations'
import type { QueueItemAction } from '../domain/action/queue-item-action'
import type { TaskQueueItemId } from '../domain/queue/task-source'
import type { EngineDeps } from './engine-deps'
import { findPhaseById, hasQueueExhaustedTransition } from './phase-graph-query'
import { executeHandlers } from './handler-executor'
import type { HandlerContext } from './handler-executor'
import { isRewardPhase } from '../domain/reward/star-jar'
import { playFanfareChord } from './fanfare'

/** Result of resolving, invoking, and applying one fired handler's mutations. */
export interface HookEventApplication {
  readonly event: HookEvent
  readonly phase: PhaseNode
  readonly outcome: HookInvocationOutcome
}

/** Stamps `now` onto the instance-boundary action variants. */
function stampNow(action: EngineAction, now: Temporal.Instant): StampedEngineAction {
  switch (action.type) {
    case 'start':
    case 'tick':
    case 'finish-phase':
    case 'advance-phase':
    case 'stop':
    case 'record-item-completion':
    case 'set-queue-exhausted':
      return { ...action, now }
    default:
      return action
  }
}

function resolveInstance(prevState: EngineState, nextState: EngineState, phaseInstanceId: PhaseInstanceId, now: Temporal.Instant): PhaseInstance {
  if (nextState.session?.currentInstance?.id === phaseInstanceId) {
    return nextState.session.currentInstance
  }
  const closed = nextState.session?.history.find(instance => instance.id === phaseInstanceId)
  if (closed !== undefined) {
    return closed
  }
  const abandoning = prevState.session?.currentInstance
  if (abandoning !== null && abandoning !== undefined && abandoning.id === phaseInstanceId) {
    return closePhaseInstance(abandoning, now, 'abandoned')
  }
  throw new Error(`No PhaseInstance found for id "${phaseInstanceId}"`)
}

function resolveSession(prevState: EngineState, nextState: EngineState, now: Temporal.Instant): Session {
  if (nextState.session !== null) {
    return nextState.session
  }
  if (prevState.session === null) {
    throw new Error('No Session open while a handler event fired.')
  }
  return { ...prevState.session, endedAt: now }
}

/**
 * Holds the current EngineState and routes dispatched actions through the pure reducer.
 */
export class EngineStore {
  private state: EngineState
  private graph: PhaseGraph
  private listeners: ((state: EngineState) => void)[] = []
  private readonly deps: EngineDeps
  private pendingDispatch: Promise<unknown> = Promise.resolve()

  constructor(graph: PhaseGraph, deps: EngineDeps = {}) {
    this.graph = graph
    this.state = initialEngineState(graph)
    this.deps = deps
    this.syncTrackerFrontmatter()
  }

  public getState(): EngineState {
    return this.state
  }

  public subscribe(listener: (state: EngineState) => void): () => void {
    this.listeners.push(listener)
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener)
    }
  }

  private now(): Temporal.Instant {
    return this.deps.clock !== undefined ? this.deps.clock() : Temporal.Now.instant()
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.pendingDispatch.then(fn)
    this.pendingDispatch = result.then(() => undefined, () => undefined)
    return result
  }

  public dispatch(action: EngineAction): Promise<readonly HookEventApplication[]> {
    return this.enqueue(() => this.runDispatch(action))
  }

  public executeAction(action: QueueItemAction, targetPath?: string): Promise<ApplyMutationsResult | null> {
    return this.enqueue(() => this.runExecuteAction(action, targetPath))
  }

  public reorderQueueItem(itemId: TaskQueueItemId, position: 'front' | 'back'): Promise<ApplyMutationsResult | null> {
    return this.enqueue(() => this.runReorderQueueItem(itemId, position))
  }

  private async runExecuteAction(action: QueueItemAction, targetPath?: string): Promise<ApplyMutationsResult | null> {
    const { port } = this.deps
    const filePath = targetPath ?? this.state.activeFilePath
    if (port === undefined || filePath === null) {
      return null
    }
    const mutations = deriveActionMutations(action, filePath, this.now())
    if (mutations.length === 0) {
      return null
    }
    const result = await applyMutations(port, mutations)
    this.syncTrackerFrontmatter()
    return result
  }

  private async runReorderQueueItem(itemId: TaskQueueItemId, position: 'front' | 'back'): Promise<ApplyMutationsResult | null> {
    const { port } = this.deps
    if (port === undefined) {
      return null
    }
    return applyMutations(port, [{ kind: 'queueReorder', itemId, position }])
  }

  public async syncQueueExhausted(): Promise<readonly HookEventApplication[]> {
    const { taskSourceRegistry } = this.deps
    if (taskSourceRegistry === undefined) {
      return []
    }
    const phase = findPhaseById(this.graph, this.state.currentPhaseId)
    if (phase === undefined || phase.taskSourceId === null) {
      return []
    }
    const source = taskSourceRegistry.resolve(phase.taskSourceId)
    const exhausted = source !== undefined && source.getQueue().length === 0
    return this.dispatch({ type: 'set-queue-exhausted', exhausted })
  }

  private hasQueueExhaustedTransition(phaseId: PhaseId): boolean {
    return hasQueueExhaustedTransition(this.graph, phaseId)
  }

  private async runDispatch(action: EngineAction): Promise<readonly HookEventApplication[]> {
    this.syncTrackerFrontmatter(action)
    const now = this.now()

    let effectiveAction = action
    if (action.type !== 'set-queue-exhausted' && action.type !== 'stop' && this.deps.taskSourceRegistry !== undefined) {
      const phase = findPhaseById(this.graph, this.state.currentPhaseId)
      if (phase !== undefined && phase.taskSourceId !== null) {
        const source = this.deps.taskSourceRegistry.resolve(phase.taskSourceId)
        const exhausted = source !== undefined && source.getQueue().length === 0

        if (exhausted && this.state.status === 'running' && this.hasQueueExhaustedTransition(this.state.currentPhaseId)) {
          effectiveAction = { type: 'set-queue-exhausted', exhausted: true }
        }
        else if (exhausted !== this.state.queueExhausted) {
          this.applyState(engineReducer(this.state, { type: 'set-queue-exhausted', exhausted, now }, this.graph, this.deps))
        }
      }
    }

    const stamped = stampNow(effectiveAction, now)
    return this.applyAction(effectiveAction, stamped, now)
  }

  private async applyAction(
    action: EngineAction,
    stamped: StampedEngineAction,
    now: Temporal.Instant,
  ): Promise<readonly HookEventApplication[]> {
    const prevState = this.state
    const isEarlyExhaustionExit = stamped.type === 'set-queue-exhausted'
      && stamped.exhausted
      && prevState.status === 'running'
      && this.hasQueueExhaustedTransition(prevState.currentPhaseId)

    const nextState = engineReducer(prevState, stamped, this.graph, this.deps)
    this.applyState(nextState)
    this.syncItemTouch()

    const { hookRegistry, port, notificationPort, frontmatterReader } = this.deps

    if (notificationPort !== undefined && isEarlyExhaustionExit) {
      notificationPort.notifyInApp('Routine Flow: Blitz completed early — all tasks finished')
    }

    const isEnteringRewardPhase = prevState.currentPhaseId !== nextState.currentPhaseId
      && nextState.status !== 'ended'
      && isRewardPhase(findPhaseById(this.graph, nextState.currentPhaseId))

    if (isEnteringRewardPhase) {
      const rewardPhase = findPhaseById(this.graph, nextState.currentPhaseId)
      const phaseLabel = rewardPhase?.label ?? rewardPhase?.name ?? 'prize break'
      if (notificationPort !== undefined) {
        notificationPort.notifyInApp(`Routine Flow: Reward threshold reached! Enjoy your ${phaseLabel.toLowerCase()}`)
        if (rewardPhase?.notification?.systemNotification === true) {
          notificationPort.notifySystem('Routine Flow', `Reward threshold reached! Enjoy your ${phaseLabel.toLowerCase()}`)
        }
      }
      if (this.deps.audioCuePort !== undefined) {
        this.deps.audioCuePort.playFanfare()
      }
      else {
        playFanfareChord()
      }
    }
    else if (notificationPort !== undefined && prevState.currentPhaseId !== nextState.currentPhaseId && nextState.status !== 'ended') {
      const newPhase = findPhaseById(this.graph, nextState.currentPhaseId)
      if (newPhase !== undefined) {
        notificationPort.notifyInApp(`Routine Flow: ${newPhase.name} phase started`)
        if (newPhase.notification?.systemNotification === true) {
          notificationPort.notifySystem('Routine Flow', `${newPhase.name} phase started`)
        }
      }
    }

    let applications: readonly HookEventApplication[] = []
    for (const { event, phase, phaseInstanceId } of deriveHookEvents(prevState, this.state, action, this.graph)) {
      const handlers = phase.handlers[event] ?? []
      if (handlers.length === 0) {
        continue
      }
      const instance = resolveInstance(prevState, this.state, phaseInstanceId, now)
      const session = resolveSession(prevState, this.state, now)
      const handlerContext: HandlerContext = {
        phase,
        instance,
        session,
        activeFilePath: this.state.activeFilePath,
        now,
      }

      const effects = await executeHandlers(handlers, handlerContext, {
        hookRegistry,
        frontmatterReader,
        taskSourceRegistry: this.deps.taskSourceRegistry,
        trackerFilePath: this.resolveConfiguredTrackerFilePath(),
      })

      for (const effect of effects) {
        if (effect.kind === 'fileMutation' && port !== undefined) {
          const result = await applyMutations(port, effect.mutations)
          const outcome: HookInvocationOutcome = { stage: 'applied', mutations: effect.mutations, result }
          this.applyState(engineReducer(this.state, { type: 'record-hook-outcome', phaseInstanceId, event, outcome }, this.graph, this.deps))
          this.syncTrackerFrontmatter()
          applications = [...applications, { event, phase, outcome }]
        }
        else if (effect.kind === 'invocationFailed') {
          const outcome: HookInvocationOutcome = { stage: 'invocationFailed', cause: effect.cause }
          this.applyState(engineReducer(this.state, { type: 'record-hook-outcome', phaseInstanceId, event, outcome }, this.graph, this.deps))
          applications = [...applications, { event, phase, outcome }]
        }
        else if (effect.kind === 'notification' && notificationPort !== undefined) {
          notificationPort.notifyInApp(effect.notification.body ?? `${phase.name} phase event`)
          if (effect.notification.system) {
            notificationPort.notifySystem(effect.notification.title ?? 'Routine Flow', effect.notification.body ?? `${phase.name} phase event`)
          }
        }
      }
    }

    const phaseChanged = prevState.currentPhaseId !== this.state.currentPhaseId
    if (this.deps.taskSourceRegistry !== undefined && (phaseChanged || action.type === 'start')) {
      const activePhase = findPhaseById(this.graph, this.state.currentPhaseId)
      if (activePhase !== undefined && activePhase.taskSourceId !== null) {
        const source = this.deps.taskSourceRegistry.resolve(activePhase.taskSourceId)
        const exhausted = source !== undefined && source.getQueue().length === 0
        if (exhausted !== this.state.queueExhausted) {
          this.applyState({ ...this.state, queueExhausted: exhausted })
        }
        if (exhausted && this.state.status === 'running' && this.hasQueueExhaustedTransition(this.state.currentPhaseId)) {
          const autoAdvanceApps = await this.runDispatch({ type: 'set-queue-exhausted', exhausted: true })
          applications = [...applications, ...autoAdvanceApps]
        }
      }
    }

    return applications
  }

  private applyState(nextState: EngineState): void {
    if (nextState !== this.state) {
      this.state = nextState
      for (const listener of this.listeners) {
        listener(this.state)
      }
    }
  }

  private syncTrackerFrontmatter(action?: EngineAction): void {
    const { frontmatterReader } = this.deps
    if (frontmatterReader === undefined) {
      return
    }
    const trackerPath = this.resolveTrackerFilePath(action)
    let frontmatter: Readonly<Record<string, unknown>> | undefined
    try {
      const read = frontmatterReader.readAll(trackerPath ?? '')
      frontmatter = read ?? undefined
    }
    catch {
      frontmatter = undefined
    }
    this.applyState(engineReducer(this.state, { type: 'set-tracker-frontmatter', trackerFrontmatter: frontmatter }, this.graph, this.deps))
  }

  private resolveConfiguredTrackerFilePath(): string | null {
    if (this.deps.trackerFilePath !== undefined) {
      return this.deps.trackerFilePath
    }
    if (this.graph.trackerFilePath !== undefined) {
      return this.graph.trackerFilePath
    }
    for (const transition of this.graph.transitions) {
      if ((transition.from === this.state.currentPhaseId || transition.fromPhaseId === this.state.currentPhaseId) && transition.guard.kind === 'custom') {
        const params = transition.guard.params
        if (typeof params?.trackerFilePath === 'string') {
          return params.trackerFilePath
        }
        if (typeof params?.trackerFile === 'string') {
          return params.trackerFile
        }
      }
    }
    for (const transition of this.graph.transitions) {
      if (transition.guard.kind === 'custom') {
        const params = transition.guard.params
        if (typeof params?.trackerFilePath === 'string') {
          return params.trackerFilePath
        }
        if (typeof params?.trackerFile === 'string') {
          return params.trackerFile
        }
      }
    }
    return null
  }

  private resolveTrackerFilePath(action?: EngineAction): string | null {
    const configured = this.resolveConfiguredTrackerFilePath()
    if (configured !== null) {
      return configured
    }
    if (action?.type === 'start' && action.filePath !== undefined) {
      return action.filePath
    }
    if (action?.type === 'set-active-file') {
      return action.filePath
    }
    return this.state.activeFilePath
  }

  private syncItemTouch(): void {
    const { taskSourceRegistry } = this.deps
    const currentInstance = this.state.session?.currentInstance
    if (taskSourceRegistry === undefined || this.state.activeFilePath === null || currentInstance === null || currentInstance === undefined) {
      return
    }
    const phase = findPhaseById(this.graph, this.state.currentPhaseId)
    const source = phase !== undefined && phase.taskSourceId !== null ? taskSourceRegistry.resolve(phase.taskSourceId) : undefined
    const item = source?.getQueue().find(candidate => candidate.sourcePath === this.state.activeFilePath)
    if (item === undefined) {
      return
    }
    this.applyState(engineReducer(this.state, {
      type: 'record-item-touch',
      item: {
        id: item.id,
        sourcePath: item.sourcePath,
        displayName: item.displayName,
        status: 'viewed',
        completedAt: null,
      },
    }, this.graph, this.deps))
  }

  public setGraph(graph: PhaseGraph) {
    this.graph = graph
    this.state = initialEngineState(graph)
    this.syncTrackerFrontmatter()
    for (const listener of this.listeners) {
      listener(this.state)
    }
  }

  public getGraph(): PhaseGraph {
    return this.graph
  }
}
