import { readPreference } from './preferences.ts'

// Floor plan and editor-backed 3D share one timeline. Door trials and study
// recordings have their own time bases (including live-follow mode).
export const playbackSpeeds = [0.25, 0.5, 1, 2, 4, 10]
export const playbackKey = 'voronoifp.playback.v1'
export const playbackDefaults = { speed: 1, loopOnEntry: true }

export function readPlaybackSettings(storage?: Pick<Storage, 'getItem'>) {
  const data = readPreference(playbackKey, storage)
  if (!data || typeof data !== 'object') return playbackDefaults
  const speed = 'speed' in data ? data.speed : undefined
  return {
    speed: typeof speed === 'number' && playbackSpeeds.includes(speed) ? speed : playbackDefaults.speed,
    loopOnEntry:
      'loopOnEntry' in data && typeof data.loopOnEntry === 'boolean'
        ? data.loopOnEntry
        : playbackDefaults.loopOnEntry,
  }
}
