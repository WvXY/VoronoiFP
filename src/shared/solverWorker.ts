// Both playback and Randomize use the same module, but never the same worker
// instance: only a streaming run owns a resumable optimizer checkpoint.
export function createSolverWorker() {
  return new Worker(new URL('../solver/worker.ts', import.meta.url), { type: 'module' })
}
