import { test, expect, describe } from 'bun:test'
import { TimerTicker } from '../../src/timer/ticker'
import type { TickerTimers } from '../../src/timer/ticker'

interface RecordedCall {
  readonly callback: () => void
  readonly delayMs: number
  readonly id: number
}

/** A fake TickerTimers that records calls instead of touching real interval timers. */
function fakeTimers(): { timers: TickerTimers, calls: () => readonly RecordedCall[], cleared: () => readonly number[] } {
  let calls: RecordedCall[] = []
  let cleared: number[] = []
  let nextId = 1
  const timers: TickerTimers = {
    setInterval: (callback, delayMs) => {
      const id = nextId
      nextId += 1
      calls = [...calls, { callback, delayMs, id }]
      return id
    },
    clearInterval: (id) => {
      cleared = [...cleared, id]
    },
  }
  return { timers, calls: () => calls, cleared: () => cleared }
}

function fakeClock(startIso = '2026-01-01T00:00:00Z') {
  let current = Temporal.Instant.from(startIso)
  return {
    now: () => current,
    advanceMs: (ms: number) => {
      current = current.add({ milliseconds: ms })
    },
  }
}

describe('TimerTicker', () => {
  test('start() registers a 1-second interval', () => {
    const { timers, calls } = fakeTimers()
    new TimerTicker(() => {}, { timers }).start()

    expect(calls().length).toBe(1)
    expect(calls()[0]?.delayMs).toBe(1000)
  })

  test('start() is idempotent -- a second call while running registers no additional interval', () => {
    const { timers, calls } = fakeTimers()
    const ticker = new TimerTicker(() => {}, { timers })

    ticker.start()
    ticker.start()

    expect(calls().length).toBe(1)
  })

  test('the registered interval firing dispatches a tick action with elapsed duration from the controlled clock', () => {
    const { timers, calls } = fakeTimers()
    const clock = fakeClock()
    let dispatched: { type: 'tick', elapsed?: Temporal.Duration }[] = []
    const ticker = new TimerTicker((action) => {
      dispatched = [...dispatched, action]
    }, { timers, now: clock.now })
    ticker.start()

    clock.advanceMs(1000)
    calls()[0]?.callback()

    expect(dispatched).toHaveLength(1)
    expect(dispatched[0]?.type).toBe('tick')
    expect(dispatched[0]?.elapsed?.total({ unit: 'milliseconds' })).toBe(1000)
  })

  test('dispatches fractional and delayed callback elapsed durations accurately', () => {
    const { timers, calls } = fakeTimers()
    const clock = fakeClock()
    let dispatched: { type: 'tick', elapsed?: Temporal.Duration }[] = []
    const ticker = new TimerTicker((action) => {
      dispatched = [...dispatched, action]
    }, { timers, now: clock.now })
    ticker.start()

    clock.advanceMs(1500)
    calls()[0]?.callback()

    clock.advanceMs(8000)
    calls()[0]?.callback()

    expect(dispatched.map(a => a.elapsed?.total({ unit: 'milliseconds' }))).toEqual([1500, 8000])
  })

  test('clamps backward clock jumps to 0ms', () => {
    const { timers, calls } = fakeTimers()
    const clock = fakeClock()
    let dispatched: { type: 'tick', elapsed?: Temporal.Duration }[] = []
    const ticker = new TimerTicker((action) => {
      dispatched = [...dispatched, action]
    }, { timers, now: clock.now })
    ticker.start()

    clock.advanceMs(-2500)
    calls()[0]?.callback()

    expect(dispatched).toHaveLength(1)
    expect(dispatched[0]?.elapsed?.total({ unit: 'milliseconds' })).toBe(0)
  })

  test('stop() clears the running interval', () => {
    const { timers, calls, cleared } = fakeTimers()
    const ticker = new TimerTicker(() => {}, { timers })
    ticker.start()

    ticker.stop()

    expect(cleared()).toEqual([calls()[0]!.id])
  })

  test('stop() before start() is a no-op', () => {
    const { timers, cleared } = fakeTimers()

    new TimerTicker(() => {}, { timers }).stop()

    expect(cleared()).toEqual([])
  })

  test('stop() is idempotent -- a second call clears nothing further', () => {
    const { timers, cleared } = fakeTimers()
    const ticker = new TimerTicker(() => {}, { timers })
    ticker.start()

    ticker.stop()
    ticker.stop()

    expect(cleared().length).toBe(1)
  })

  test('start() after stop() registers a fresh interval and does not count paused time', () => {
    const { timers, calls } = fakeTimers()
    const clock = fakeClock()
    let dispatched: { type: 'tick', elapsed?: Temporal.Duration }[] = []
    const ticker = new TimerTicker((action) => {
      dispatched = [...dispatched, action]
    }, { timers, now: clock.now })
    ticker.start()
    ticker.stop()

    // 5 minutes pass while stopped/paused
    clock.advanceMs(300_000)
    ticker.start()

    clock.advanceMs(1000)
    calls()[1]?.callback()

    expect(calls().length).toBe(2)
    expect(calls()[1]?.id).not.toBe(calls()[0]?.id)
    expect(dispatched).toHaveLength(1)
    expect(dispatched[0]?.elapsed?.total({ unit: 'milliseconds' })).toBe(1000)
  })

  test('getSpeedMultiplier scales interval delay and elapsed duration (2x, 10x, 60x) and restart() picks up changes', () => {
    const { timers, calls } = fakeTimers()
    const clock = fakeClock()
    let speed = 2
    let dispatched: { type: 'tick', elapsed?: Temporal.Duration }[] = []
    const ticker = new TimerTicker((action) => {
      dispatched = [...dispatched, action]
    }, {
      timers,
      now: clock.now,
      getSpeedMultiplier: () => speed,
    })

    ticker.start()
    expect(calls()[0]?.delayMs).toBe(500)
    clock.advanceMs(500)
    calls()[0]?.callback()
    expect(dispatched.at(-1)?.elapsed?.total({ unit: 'milliseconds' })).toBe(1000)

    speed = 10
    ticker.restart()
    expect(calls()[1]?.delayMs).toBe(100)
    clock.advanceMs(100)
    calls()[1]?.callback()
    expect(dispatched.at(-1)?.elapsed?.total({ unit: 'milliseconds' })).toBe(1000)

    speed = 60
    ticker.restart()
    expect(calls()[2]?.delayMs).toBe(17)
    clock.advanceMs(17)
    calls()[2]?.callback()
    expect(dispatched.at(-1)?.elapsed?.total({ unit: 'milliseconds' })).toBe(1020)
  })
})
