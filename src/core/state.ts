import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, readReviewRunId, writeReviewRunId, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import type { Item, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator' }
  // The session this page just saved; used to attach the measured classroom wait without touching
  // a session another open page may have saved at the same time.
  let lastRunId = ''
  if (!current.reviewRunId) {
    const storedReview = readReviewRunId()
    if (storedReview) current = { ...current, reviewRunId: storedReview }
  }
  const observers = new Set<() => void>()

  // Another tab on the same classroom computer may have saved a session after this page was opened.
  // Every write starts from the freshest stored state so two open workbench pages cannot erase each other.
  function latest(): State {
    return readState() ?? current
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  // Keep this page's chosen demo identity; everything else comes from the shared store.
  function withRole(state: State): State {
    return { ...state, role: current.role }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== null && !event.key.endsWith(':workspace:v1')) return
      const stored = readState()
      if (!stored) return
      current = withRole(stored)
      for (const refresh of observers) refresh()
    })
  }

  function nextSeq(runs: Snapshot[]): number {
    return Math.max(0, ...runs.map(run => run.seq ?? 0)) + 1
  }

  function insertRun(runs: Snapshot[], run: Snapshot): Snapshot[] {
    return [...runs, run].sort((a, b) => (b.seq ?? 0) - (a.seq ?? 0))
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    // Re-read the shared store when a page is opened or focused, so history restored after a
    // closed projection page still shows every session saved by either teacher.
    sync() {
      const stored = readState()
      if (stored) {
        if (!stored.reviewRunId) {
          const storedReview = readReviewRunId()
          if (storedReview) stored.reviewRunId = storedReview
        }
        current = withRole(stored)
      }
      for (const refresh of observers) refresh()
    },
    role(role: Role) {
      return commit({ ...latest(), role })
    },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const base = latest()
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) {
        return commit(withRole({ ...base, items: [...base.items, { ...item, id: crypto.randomUUID() }] }))
      }
      return commit(withRole({ ...base, items: base.items.map(existing => existing.id === item.id ? item : existing) }))
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const base = latest()
      return commit(withRole({ ...base, items: base.items.filter(item => item.id !== id) }))
    },
    run(parameters: Parameters, scenario: string, selected: string[]): string {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const base = latest()
      const items = base.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      const started = typeof performance === 'undefined' ? 0 : performance.now()
      try {
        // The conclusion and the review sheet are derived from this result, so the elapsed time
        // through evaluation is the session's useful compute time.
        const result = evaluate(items, parameters)
        const durationMs = Math.round(((typeof performance === 'undefined' ? 0 : performance.now()) - started) * 100) / 100
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          seq: nextSeq(base.runs),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          readings: items.map(item => ({
            id: item.id,
            name: item.name,
            positive: Number(item.values.positive),
            negative: Number(item.values.negative),
            gain: Number(item.values.gain),
          })),
          durationMs,
          result,
        }
        const saveError = commit(withRole({ ...base, runs: insertRun(base.runs, run) }))
        if (!saveError) lastRunId = run.id
        return saveError
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    // Refine the measured time once the conclusion and review sheet have rendered. The initial
    // duration is already saved with the run, so closing the page immediately after the conclusion
    // still leaves a complete session record.
    refineDuration(elapsedMs: number) {
      if (!Number.isFinite(elapsedMs) || !lastRunId) return ''
      const base = latest()
      const run = base.runs.find(row => row.id === lastRunId)
      if (!run || (run.durationMs ?? 0) >= elapsedMs) return ''
      const durationMs = Math.round(elapsedMs * 100) / 100
      return commit(withRole({ ...base, runs: base.runs.map(row => row.id === run.id ? { ...row, durationMs } : row) }))
    },
    selectReview(runId: string) {
      const base = latest()
      if (!base.runs.some(run => run.id === runId)) return '这场演算已经不在历史里。'
      writeReviewRunId(runId)
      return commit(withRole({ ...base, reviewRunId: runId }))
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const base = latest()
      if (!base.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (base.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...base.handoffs]
      return commit(withRole({ ...base, handoffs }))
    },
  }
}

export const workspace = createWorkspace()
