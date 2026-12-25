// The viewer draws on demand. Count intervals between completed draws, not
// display refreshes, and stop sampling when the camera comes to rest.
export function frameRate(report: (fps: number | null) => void) {
  let start = 0,
    last = -Infinity,
    intervals = 0
  let idle: ReturnType<typeof setTimeout> | undefined
  function frame(now: number) {
    if (now - last >= 1000) {
      start = now
      intervals = 0
    } else intervals++
    last = now
    if (now - start >= 300) {
      report(Math.round((intervals * 1000) / (now - start)))
      start = now
      intervals = 0
      clearTimeout(idle)
      idle = setTimeout(() => report(null), 1000)
    }
  }
  return { frame, dispose: () => clearTimeout(idle) }
}
