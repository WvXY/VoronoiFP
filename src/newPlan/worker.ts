import { createStart } from './start.ts'
import type { Start } from './program.ts'

self.onmessage = ({ data }: MessageEvent<Start>) => self.postMessage(createStart(data))
