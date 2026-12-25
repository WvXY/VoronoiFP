// This stable, deferred script runs before either hashed Vite entry. A stale
// document can lose its entire module graph before React has a chance to run.
;(() => {
  const entry = document.querySelector('script[type="module"][src]')
  const url = new URL(location.href)
  const key = '_vfp_retry'
  const retried = url.searchParams.has(key)
  if (retried) {
    url.searchParams.delete(key)
    history.replaceState(history.state, '', url)
  }

  entry?.addEventListener(
    'error',
    () => {
      const status = document.getElementById('startup')
      if (!status) return
      // Retry a fresh document once, preserving the workspace/chapter fragment.
      // Never depend on localStorage or reload a running editor with unsaved work.
      if (!retried) {
        url.searchParams.set(key, String(Date.now()))
        location.replace(url)
        return
      }
      status.textContent = 'VoronoiFP could not load. Check your connection and try again. '
      const retry = document.createElement('button')
      retry.textContent = 'Reload'
      retry.onclick = () => location.reload()
      status.append(retry)
    },
    { once: true },
  )
})()
