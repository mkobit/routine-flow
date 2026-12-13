/**
 * Resolves what EngineState.activeFilePath should be after a task queue's
 * entries change. Unchanged if still present in the queue (or already
 * null); otherwise the first remaining entry, or null if the queue is
 * empty. Operates on plain file paths, not BasesEntry/TaskSource, so it
 * needs no Obsidian types and no mocking to test.
 */
export function resolveActiveFilePath(
  activeFilePath: string | null,
  queueFilePaths: readonly string[],
  renamedPath?: { readonly oldPath: string, readonly newPath: string },
): string | null {
  if (activeFilePath === null) {
    return null
  }
  const candidatePath = renamedPath !== undefined && activeFilePath === renamedPath.oldPath
    ? renamedPath.newPath
    : activeFilePath
  if (queueFilePaths.includes(candidatePath)) {
    return candidatePath
  }
  return queueFilePaths[0] ?? null
}
