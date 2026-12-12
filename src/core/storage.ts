import { meta } from './workspace'
import type { State } from './types'

const key = meta.slug + ':workspace:v1'

// The review sheet is a separate small record so restoring a lost or closed page never depends on
// replaying the whole history. It only stores a run id, so it can never invent a missing session.
const reviewKey = meta.slug + ':review:v1'

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    // Runs are stored newest-first. History saved before session numbers existed is numbered by
    // when each class actually ran, so a session keeps the number it was taught under.
    data.runs = withSessionNumbers(data.runs as State['runs'])
    return data as State
  } catch {
    return undefined
  }
}

function withSessionNumbers(runs: State['runs']): State['runs'] {
  if (runs.every(run => typeof run.seq === 'number')) return runs
  const ordered = runs
    .map((run, index) => ({ run, index, at: Date.parse(run.at) }))
    .sort((a, b) => (Number.isFinite(a.at) && Number.isFinite(b.at) ? a.at - b.at : b.index - a.index) || a.index - b.index)
  const seq = new Map(ordered.map((entry, position) => [entry.run, position + 1]))
  return runs.map(run => typeof run.seq === 'number' ? run : { ...run, seq: seq.get(run) ?? 0 })
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}

export function readReviewRunId(): string | undefined {
  try {
    const value = localStorage.getItem(reviewKey)
    return value || undefined
  } catch {
    return undefined
  }
}

export function writeReviewRunId(runId: string) {
  try {
    localStorage.setItem(reviewKey, runId)
  } catch {
    // A full browser store must not break the review sheet; the run list still offers a default.
  }
}
