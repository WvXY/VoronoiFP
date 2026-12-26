import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Box, Camera, Download, Image } from 'lucide-react'
import { download } from '../project/download.ts'
import { filename } from '../project/export.ts'
import { Modal } from '../shared/ui/overlays.tsx'
import { lighting, looks, type Look } from './lighting.ts'
import type { Capture, Scene } from './render.ts'
import { imageFile, imageSize, type RayQuality } from './export/image.ts'

type Props = {
  scene: Scene
  aspect: number
  capture: RefObject<Capture | null>
  close: () => void
}

export function ExportDialog({ scene, aspect, capture, close }: Props) {
  const [image, setImage] = useState(false)
  const [surroundings, include] = useState(false)
  const [edge, setEdge] = useState(1920)
  const [look, setLook] = useState(scene.look)
  const [trace, setTrace] = useState(!!scene.rayTracing)
  const [quality, setQuality] = useState<RayQuality>('standard')
  const rayTracing = trace && look !== 'blueprint'
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const job = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => job.current?.abort(), [])
  const layer = scene.section === 'Roof' ? 'Exterior' : scene.section
  function buttonLabel() {
    if (!busy) return image ? 'Render PNG' : 'Download GLB'
    if (!image) return 'Preparing model…'
    if (!rayTracing) return 'Rendering…'
    if (progress < 0) return 'Preparing Ultra textures…'
    return progress === 100 ? 'Encoding PNG…' : `Ray tracing ${progress}%`
  }
  function choose(isImage: boolean) {
    setError('')
    setImage(isImage)
  }
  async function save() {
    if (job.current) return
    const controller = new AbortController()
    const { signal } = controller
    job.current = controller
    setError('')
    setBusy(true)
    setProgress(rayTracing && quality === 'ultra' ? -1 : 0)
    try {
      const name = `${scene.house.plan.name} ${layer}`
      if (image) {
        const file = await imageFile(
          { ...scene, look, rayTracing, rayQuality: quality },
          imageSize(aspect, edge),
          capture.current,
          signal,
          setProgress,
        )
        signal.throwIfAborted()
        download(file, filename(`${name} ${lighting[look].label}${rayTracing ? ' ray traced' : ''}`, 'png'))
      } else {
        const { modelFile } = await import('./export/model.ts')
        signal.throwIfAborted()
        const file = await modelFile(scene, surroundings, signal)
        signal.throwIfAborted()
        download(file, filename(name, 'glb'))
      }
      close()
    } catch (e) {
      if (signal.aborted) return
      setError(e instanceof Error ? e.message : 'Could not create the file. Please try again.')
      setBusy(false)
    } finally {
      job.current = null
    }
  }
  return (
    <Modal title="Export & render" close={close}>
      <div className="modal-form house-export" aria-busy={busy}>
        <div className="house-modes" role="group" aria-label="Output type">
          <button aria-pressed={!image} disabled={busy} onClick={() => choose(false)}>
            <Box /> 3D model
          </button>
          <button aria-pressed={image} disabled={busy} onClick={() => choose(true)}>
            <Image /> Render image
          </button>
        </div>
        {image ? (
          <>
            <p>Render the current camera view without the toolbar, map or FPS badge.</p>
            <div className="render-settings">
              <label>
                Image style
                <select
                  className="field"
                  disabled={busy}
                  value={look}
                  onChange={(e) => setLook(e.target.value as Look)}
                >
                  {looks.map((key) => (
                    <option key={key} value={key}>
                      {lighting[key].label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Resolution
                <select
                  className="field"
                  disabled={busy}
                  value={edge}
                  onChange={(e) => setEdge(+e.target.value)}
                >
                  {[1280, 1920, 2560, 3840].map((size) => {
                    const { width, height } = imageSize(aspect, size)
                    return (
                      <option key={size} value={size}>
                        {width} × {height} px
                      </option>
                    )
                  })}
                </select>
              </label>
            </div>
            <label className="export-option">
              <input
                type="checkbox"
                checked={rayTracing}
                disabled={busy || look === 'blueprint'}
                onChange={(e) => setTrace(e.target.checked)}
              />
              Ray tracing{' '}
              {look === 'blueprint'
                ? '(unavailable in Blueprint)'
                : '· reflections and detailed shadows (slower)'}
            </label>
            {rayTracing && (
              <label>
                Ray tracing quality
                <select
                  className="field"
                  disabled={busy}
                  value={quality}
                  onChange={(e) => setQuality(e.target.value as RayQuality)}
                >
                  <option value="standard">Standard · 4 samples per pixel</option>
                  <option value="ultra">Ultra · 4K textures, 16 samples per pixel</option>
                </select>
              </label>
            )}
            {rayTracing && quality === 'ultra' && (
              <p>
                Ultra adds finer material detail and soft contact shadows. Large images can take several
                minutes and use more memory.
              </p>
            )}
            {busy && rayTracing && (
              <progress aria-label="Ray tracing" max="100" value={progress < 0 ? undefined : progress} />
            )}
          </>
        ) : (
          <>
            <p>
              Save the <strong>{layer}</strong> model in metres with the current furniture settings and
              generated materials embedded in one GLB file.
            </p>
            {scene.house.site && (
              <label className="export-option">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={surroundings}
                  onChange={(e) => include(e.target.checked)}
                />
                Include surroundings
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <button className="primary" onClick={save} disabled={busy}>
          {image ? <Camera /> : <Download />}
          <span aria-live="polite">{buttonLabel()}</span>
        </button>
        {image && busy && rayTracing && <button onClick={close}>Cancel render</button>}
      </div>
    </Modal>
  )
}
