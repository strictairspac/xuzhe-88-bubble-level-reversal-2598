import type { Finding, Item, Snapshot } from '../core/types'
import { evaluate } from './analysis'

// The classroom projection must show one session's conclusion and its review sheet within this budget.
export const LATENCY_LIMIT_MS = 250

// A ruler that lands on the re-test boundary counts once per session it happens in.
export function isBoundary(finding: Finding): boolean {
  if (finding.status) return finding.status === 'boundary'
  return finding.value === '边界需复测'
}

export function pendingRechecks(run: Snapshot | undefined): number {
  if (!run) return 0
  return run.result.findings.filter(isBoundary).length
}

export function totalPendingRechecks(runs: Snapshot[]): number {
  return runs.reduce((total, run) => total + pendingRechecks(run), 0)
}

// How many sessions actually showed a re-test boundary. The 47th session keeps its place even when
// a later classroom session is saved in another page.
export function boundarySessions(runs: Snapshot[]): Snapshot[] {
  return runs.filter(run => pendingRechecks(run) > 0)
}

export function boundaryTally(runs: Snapshot[]): { name: string; count: number }[] {
  const tally = new Map<string, number>()
  for (const run of runs) {
    for (const finding of run.result.findings) {
      if (isBoundary(finding)) tally.set(finding.title, (tally.get(finding.title) ?? 0) + 1)
    }
  }
  return [...tally.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'))
}

// `runs` is stored newest-first. Session numbers come from the saved sequence when available,
// so a session keeps its number even after another page appends later sessions.
export function sessionNumber(runs: Snapshot[], id: string): number {
  const index = runs.findIndex(run => run.id === id)
  if (index < 0) return 0
  const run = runs[index]
  if (typeof run.seq === 'number') return run.seq
  return runs.length - index
}

export function runDurations(runs: Snapshot[]): number[] {
  return runs
    .map(run => run.durationMs)
    .filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0)
}

// Nearest-rank percentile, the usual classroom reading of "第 95 百分位".
export function percentile(values: number[], p: number): number | undefined {
  if (!values.length) return undefined
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.ceil((p / 100) * sorted.length)
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))]
}

export function p95Duration(runs: Snapshot[]): number | undefined {
  return percentile(runDurations(runs), 95)
}

export function formatMs(value: number | undefined): string {
  if (value === undefined) return '—'
  return `${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(value)} ms`
}

// Keep the session that shows the re-test boundary: those are the rulers the class must discuss.
export function defaultReviewRunId(runs: Snapshot[]): string {
  const withBoundary = runs.find(run => pendingRechecks(run) > 0)
  return (withBoundary ?? runs[0])?.id ?? ''
}

export function resolveReviewRunId(runs: Snapshot[], stored: string | undefined): string {
  if (stored && runs.some(run => run.id === stored)) return stored
  return defaultReviewRunId(runs)
}

export function scenarioCounts(runs: Snapshot[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const run of runs) counts.set(run.scenario, (counts.get(run.scenario) ?? 0) + 1)
  return counts
}

export type RulerRow = {
  id: string
  name: string
  positive?: number
  negative?: number
  gain?: number
  bias?: number
  slope?: number
  lower?: number
  upper?: number
  threshold?: number
  value: string
  status: Finding['status']
  tone: Finding['tone']
  detail: string
  // Why the teacher could not call this ruler a pass on the spot.
  reason: string
}

const mm = (value: number) => `${Number(value.toFixed(3))} mm/m`

export function rulerRows(run: Snapshot | undefined, items: Item[] = []): RulerRow[] {
  if (!run) return []
  const readings = new Map((run.readings ?? []).map(reading => [reading.id, reading]))
  // Older saved sessions may only carry input labels ("name · id"); fall back to the record list
  // so the review sheet still shows the six rulers' numbers.
  const byId = new Map(items.map(item => [item.id, item]))
  const readingOf = (id: string) => {
    const saved = readings.get(id)
    if (saved) return saved
    const item = byId.get(id)
    if (!item) return undefined
    const positive = Number(item.values.positive)
    const negative = Number(item.values.negative)
    const gain = Number(item.values.gain)
    if (![positive, negative, gain].every(Number.isFinite)) return undefined
    return { id, name: item.name, positive, negative, gain }
  }
  const threshold = Number(run.parameters.bias)
  const readingError = Number(run.parameters.readingError)
  return run.result.findings.map(finding => {
    const reading = readingOf(finding.id)
    const span = reading ? readingError * reading.gain : undefined
    const bias = reading ? (reading.positive + reading.negative) / 2 * reading.gain : undefined
    const slope = reading ? (reading.positive - reading.negative) / 2 * reading.gain : undefined
    const lower = bias === undefined || span === undefined ? undefined : Math.max(0, Math.abs(bias) - span)
    const upper = bias === undefined || span === undefined ? undefined : Math.abs(bias) + span
    const status = finding.status ?? (isBoundary(finding) ? 'boundary' : finding.tone === 'good' ? 'pass' : 'fail')
    let reason = finding.detail
    if (lower !== undefined && upper !== undefined) {
      const range = `${Number(lower.toFixed(3))}–${Number(upper.toFixed(3))} mm/m`
      if (status === 'boundary') reason = `绝对零偏 ${range} 跨过门槛 ${mm(threshold)}：下界未超、上界已超，当场不能判合格，列入待复测。`
      else if (status === 'pass') reason = `绝对零偏 ${range}，上界未超过门槛 ${mm(threshold)}，可当场判合格。`
      else reason = `绝对零偏 ${range}，下界已超过门槛 ${mm(threshold)}，当场判超限。`
    }
    return {
      id: finding.id,
      name: finding.title,
      positive: reading?.positive,
      negative: reading?.negative,
      gain: reading?.gain,
      bias,
      slope,
      lower,
      upper,
      threshold,
      value: finding.value,
      status,
      tone: finding.tone,
      detail: finding.detail,
      reason,
    }
  })
}

export type Coverage = {
  scenario: string
  count: number
  sameScheme: boolean
  // The retained session's zero-bias threshold is no looser than that scenario's.
  stricter: boolean
  // Every ruler this session passes also passes in that scenario.
  covered: boolean
  // Rulers on this session's boundary that pass under that scenario's threshold.
  boundaryPassed: string[]
  passNames: string[]
}

function schemeOf(run: Snapshot): string {
  return JSON.stringify(run.parameters, Object.keys(run.parameters).sort())
}

function statuses(run: Snapshot): Map<string, Finding['status'] | 'other'> {
  const map = new Map<string, Finding['status'] | 'other'>()
  for (const finding of run.result.findings) {
    map.set(finding.id, finding.status ?? (isBoundary(finding) ? 'boundary' : finding.tone === 'good' ? 'pass' : 'other'))
  }
  return map
}

// Which classes the retained session can speak for. For each scenario that was taught, re-read this
// session's six rulers under the scheme those classes actually used. Checking every ruler (not just
// one sample run) keeps the answer exact even if a class left a ruler out.
export function representativeness(runs: Snapshot[], retained: Snapshot | undefined): Coverage[] {
  if (!retained || !retained.readings?.length) return []
  const retainedStatus = statuses(retained)
  const passNames = retained.result.findings.filter(finding => retainedStatus.get(finding.id) === 'pass').map(finding => finding.title)
  const retainedScheme = schemeOf(retained)
  const items: Item[] = retained.readings.map(reading => ({
    id: reading.id,
    name: reading.name,
    group: '',
    values: { positive: reading.positive, negative: reading.negative, gain: reading.gain },
    note: '',
  }))
  const out: Coverage[] = []
  for (const [scenario, count] of scenarioCounts(runs)) {
    // The most recent session of that scenario shows the parameters the class actually used.
    const reference = runs.find(run => run.scenario === scenario)
    if (!reference) continue
    const result = evaluate(items, reference.parameters)
    const under = new Map(result.findings.map(finding => [finding.id, finding.status ?? (isBoundary(finding) ? 'boundary' : finding.tone === 'good' ? 'pass' : 'fail')]))
    const covered = retained.result.findings.every(finding => retainedStatus.get(finding.id) !== 'pass' || under.get(finding.id) === 'pass')
    const boundaryPassed = retained.result.findings
      .filter(finding => isBoundary(finding) && under.get(finding.id) === 'pass')
      .map(finding => finding.title)
    out.push({
      scenario,
      count,
      sameScheme: schemeOf(reference) === retainedScheme,
      stricter: Number(retained.parameters.bias) <= Number(reference.parameters.bias) + 1e-9,
      covered,
      boundaryPassed,
      passNames,
    })
  }
  return out
}
