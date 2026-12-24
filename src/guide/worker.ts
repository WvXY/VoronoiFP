import type { Plan, Settings } from '../solver/model.ts'
import { solve } from './solver.ts'

export type Job = { plan: Plan; settings: Settings }
self.onmessage = ({ data }: MessageEvent<Job>) => self.postMessage(solve(data.plan, data.settings))
