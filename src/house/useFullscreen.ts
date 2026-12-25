import { useEffect, useState, type RefObject } from 'react'

export function useFullscreen(workspace: RefObject<HTMLElement | null>) {
  const [fullscreen, setFullscreen] = useState(false)

  useEffect(() => {
    const element = workspace.current!
    // The browser can also end fullscreen via Escape or its own controls.
    function sync() {
      setFullscreen(document.fullscreenElement === element)
    }
    element.addEventListener('fullscreenchange', sync)
    return () => element.removeEventListener('fullscreenchange', sync)
  }, [workspace])

  function toggleFullscreen() {
    const element = workspace.current!
    if (document.fullscreenElement === element) {
      // Escape may already have started a browser-driven exit.
      document.exitFullscreen().catch(() => setFullscreen(document.fullscreenElement === element))
    } else if (fullscreen || !document.fullscreenEnabled) {
      setFullscreen(!fullscreen)
    } else {
      // Fill just the window if the browser or embedding page denies fullscreen.
      element.requestFullscreen().catch(() => setFullscreen(true))
    }
  }

  return { fullscreen, toggleFullscreen }
}
