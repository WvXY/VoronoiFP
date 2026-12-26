export type RaySettings = {
  textureSize: 2048 | 4096
  samplesPerPixel: number
  contactShadows: boolean
}

const presets = {
  standard: { textureSize: 2048, samplesPerPixel: 4, contactShadows: false },
  ultra: { textureSize: 4096, samplesPerPixel: 16, contactShadows: true },
} as const

export type RayQuality = keyof typeof presets | RaySettings
export const maxSamples = 64

export function raySettings(quality: RayQuality = 'standard'): RaySettings {
  if (typeof quality === 'string') return presets[quality]
  const count = Math.round(quality.samplesPerPixel)
  return {
    ...quality,
    samplesPerPixel: Number.isFinite(count)
      ? Math.max(1, Math.min(maxSamples, count))
      : presets.standard.samplesPerPixel,
  }
}
