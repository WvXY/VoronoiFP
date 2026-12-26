import { planAt, type Batch } from '../../solver/optimize.ts'
import type { Project } from './project.ts'

export function seekTarget(doc: Project, at: number) {
  const target = Math.max(0, Math.min(Math.round(at), doc.settings.iterations))
  return { target, goal: target >= doc.frames.length ? target : null }
}

export function replayTo(doc: Project, target: number): Project {
  return { ...doc, cursor: Math.min(target, doc.frames.length - 1) }
}

// A target inside the recording is a replay, beyond it a worker request.
// Only free playback wraps; even a seek to the last frame must stop there.
export function playbackTarget(doc: Project, goal: number | null, budget: number, loop: boolean) {
  const end = goal ?? doc.settings.iterations
  if (doc.cursor >= end) return loop && goal === null && end > 0 ? 0 : null
  const target = Math.min(end, doc.cursor + (goal === null ? Math.floor(budget) : 20))
  return doc.cursor + 1 < doc.frames.length ? Math.min(target, doc.frames.length - 1) : target
}

// Adam's moments always belong to the last recorded frame, even during replay.
export function checkpoint(doc: Project) {
  const start = doc.frames.length - 1
  return { plan: planAt(doc.plan, doc.frames[start]), settings: doc.settings, start, moments: doc.moments }
}

export function appendBatch(doc: Project, batch: Batch): Project | null {
  if (!batch.frames.every((frame) => Number.isFinite(frame.loss))) return null
  const frames = doc.frames.concat(batch.frames)
  return { ...doc, frames, cursor: frames.length - 1, moments: batch.moments }
}
