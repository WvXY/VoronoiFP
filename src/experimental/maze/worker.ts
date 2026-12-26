import { optimize } from './graph.ts'
import type { Maze, Difficulty } from './types.ts'

export type Request = { maze: Maze; target: Difficulty }
self.onmessage = ({ data }: MessageEvent<Request>) => {
  self.postMessage(optimize(data.maze, data.target))
}
