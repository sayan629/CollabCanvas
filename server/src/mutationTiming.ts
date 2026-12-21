import { performance } from 'node:perf_hooks'

type Sample = { marks: Record<string, number> }
const samples = new Map<string, Sample>()
let enabled = false
export function enableMutationTiming(value: boolean) { enabled = value; if (!value) samples.clear() }
export function markMutation(id: string | undefined, stage: string) {
  if (!enabled || typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return
  const sample = samples.get(id) ?? { marks: {} }
  sample.marks[stage] = performance.now()
  samples.set(id, sample)
  if (samples.size > 5000) samples.delete(samples.keys().next().value!)
}
export function readMutationTiming(id: string) { return samples.get(id)?.marks ?? null }
