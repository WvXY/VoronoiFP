import { generate, type Search } from './search.ts'

self.onmessage = ({ data }: MessageEvent<Search>) => {
  const results = generate(data, (done, total) => self.postMessage({ done, total }))
  self.postMessage({ results })
}
