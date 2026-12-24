// A request may yield several progress messages, but exactly one completion.
// The streaming optimizer has its own checkpoint lifecycle and does not use this.
export function createWorkerTask<Request, Reply>(create: () => Worker) {
  let current: Worker | undefined

  function cancel() {
    const worker = current
    if (!worker) return
    current = undefined
    worker.onmessage = worker.onerror = worker.onmessageerror = null
    worker.terminate()
  }

  function run(request: Request, receive: (data: Reply) => 'done' | 'continue', fail: () => void) {
    cancel()
    try {
      const worker = create()
      current = worker
      worker.onerror = worker.onmessageerror = () => {
        if (current !== worker) return
        cancel()
        fail()
      }
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (current !== worker) return
        let keep = false
        try {
          keep = receive(data) === 'continue'
        } finally {
          // A completion callback may have started a different job.
          if (!keep && current === worker) cancel()
        }
      }
      worker.postMessage(request)
    } catch {
      cancel()
      fail()
    }
  }
  return { run, cancel }
}
