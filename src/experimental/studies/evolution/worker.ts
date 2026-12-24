import { breed, type Job } from './model.ts'

self.onmessage = ({ data }: MessageEvent<Job>) => self.postMessage(breed(data))
