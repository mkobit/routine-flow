import { test, expect, describe } from 'bun:test'
import { resolveActiveFilePath } from '../../src/timer/queue-advance'

describe('resolveActiveFilePath', () => {
  test('a null activeFilePath stays null', () => {
    expect(resolveActiveFilePath(null, ['a.md', 'b.md'])).toBeNull()
  })

  test('a path still present in the queue is unchanged', () => {
    expect(resolveActiveFilePath('b.md', ['a.md', 'b.md'])).toBe('b.md')
  })

  test('a path absent from the queue resolves to the first remaining entry', () => {
    expect(resolveActiveFilePath('gone.md', ['a.md', 'b.md'])).toBe('a.md')
  })

  test('a path absent from an empty queue resolves to null', () => {
    expect(resolveActiveFilePath('gone.md', [])).toBeNull()
  })

  test('renaming the active second task to a new path in the queue preserves that task', () => {
    expect(
      resolveActiveFilePath('b.md', ['a.md', 'b-renamed.md'], {
        oldPath: 'b.md',
        newPath: 'b-renamed.md',
      }),
    ).toBe('b-renamed.md')
  })

  test('moving the active task outside the eligible queue falls back to the first remaining entry or null', () => {
    expect(
      resolveActiveFilePath('b.md', ['a.md'], {
        oldPath: 'b.md',
        newPath: 'archive/b.md',
      }),
    ).toBe('a.md')

    expect(
      resolveActiveFilePath('b.md', [], {
        oldPath: 'b.md',
        newPath: 'archive/b.md',
      }),
    ).toBeNull()
  })

  test('renaming a non-active task leaves activeFilePath unchanged', () => {
    expect(
      resolveActiveFilePath('b.md', ['a-renamed.md', 'b.md'], {
        oldPath: 'a.md',
        newPath: 'a-renamed.md',
      }),
    ).toBe('b.md')
  })
})
