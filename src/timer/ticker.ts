/** The subset of the interval timer API TimerTicker needs, swappable in tests without touching the real `window`. */
export interface TickerTimers {
  readonly setInterval: (callback: () => void, delayMs: number) => number
  readonly clearInterval: (id: number) => void
}

const windowTimers: TickerTimers = {
  setInterval: (callback, delayMs) => window.setInterval(callback, delayMs),
  clearInterval: id => window.clearInterval(id),
}

export interface TimerTickerOptions {
  readonly timers?: TickerTimers
  readonly now?: () => Temporal.Instant
  readonly getSpeedMultiplier?: () => number
}

export class TimerTicker {
  private readonly dispatch: (action: { type: 'tick', elapsed?: Temporal.Duration }) => void
  private intervalId: number | null = null
  private lastTickAt: Temporal.Instant | null = null
  private readonly timers: TickerTimers
  private readonly now: () => Temporal.Instant
  private readonly getSpeedMultiplier: () => number

  constructor(
    dispatch: (action: { type: 'tick', elapsed?: Temporal.Duration }) => void,
    options: TimerTickerOptions = {},
  ) {
    this.dispatch = dispatch
    this.timers = options.timers ?? windowTimers
    this.now = options.now ?? (() => Temporal.Now.instant())
    this.getSpeedMultiplier = options.getSpeedMultiplier ?? (() => 1)
  }

  public start() {
    if (this.intervalId !== null) {
      return
    }
    const speedMultiplier = Math.max(1, this.getSpeedMultiplier())
    const delayMs = Math.max(10, Math.round(1000 / speedMultiplier))
    this.lastTickAt = this.now()
    this.intervalId = this.timers.setInterval(() => {
      const current = this.now()
      const realElapsedMs = Math.max(0, current.since(this.lastTickAt ?? current).total({ unit: 'milliseconds' }))
      this.lastTickAt = current
      const scaledMs = Math.round(realElapsedMs * Math.max(1, this.getSpeedMultiplier()))
      this.dispatch({ type: 'tick', elapsed: Temporal.Duration.from({ milliseconds: scaledMs }) })
    }, delayMs)
  }

  public stop() {
    if (this.intervalId !== null) {
      this.timers.clearInterval(this.intervalId)
      this.intervalId = null
    }
    this.lastTickAt = null
  }

  public restart() {
    if (this.intervalId !== null) {
      this.stop()
      this.start()
    }
  }
}
