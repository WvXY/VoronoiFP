import { generate, type Choice, type Search } from './search.ts'

export type SearchReply = { done: number; total: number } | { results: Choice[] }

function reply(data: SearchReply) {
  self.postMessage(data)
}

self.onmessage = ({ data }: MessageEvent<Search>) => {
  const results = generate(data, (done, total) => reply({ done, total }))
  reply({ results })
}
