import type { Plan } from '../solver/optimize.ts'
import type { Layout } from '../solver/straighten.ts'
import type { Report } from '../layout/checks.ts'

export type View = { title: string; plan: Plan; scene: Layout; report: Report }
