import type { Finding, Item, Parameters, PlotBlock, PlotPath, Result, Tone } from '../core/types'

type Reversal = { item: Item; bias: number; slope: number; uncertainty: number; tone: Tone }
const epsilon = 1e-9
const slopeValue = (value: number) => `${Number(value.toFixed(3))} mm/m`
const signed = (value: number) => (value > epsilon ? '+' : '') + slopeValue(value)

function decomposition(rows: Reversal[], limit: number): Result['plot']['layout'] {
  if (!rows.length) return undefined
  const scale = Math.max(.1, limit, ...rows.map(row => Math.max(Math.abs(row.bias), Math.abs(row.slope)) + row.uncertainty))
  const width = 200
  const x = (value: number) => 100 + value / scale * 84
  const height = rows.length * 32
  const paths: PlotPath[] = [
    { points: [[x(0), 0], [x(0), height]], tone: 'neutral' },
    { points: [[x(-limit), 0], [x(-limit), height]], tone: 'warn' },
    { points: [[x(limit), 0], [x(limit), height]], tone: 'warn' },
  ]
  const blocks: PlotBlock[] = []
  for (const [index, row] of rows.entries()) {
    const y = index * 32 + 6
    paths.push(
      { points: [[x(row.bias - row.uncertainty), y], [x(row.bias + row.uncertainty), y]], tone: row.tone },
      { points: [[x(row.slope - row.uncertainty), y + 12], [x(row.slope + row.uncertainty), y + 12]], tone: 'neutral' },
    )
    blocks.push(
      { x: x(row.bias) - 1.5, y: y - 4, width: 3, height: 8, label: '零偏', tone: row.tone },
      { x: x(row.slope) - 1.5, y: y + 8, width: 3, height: 8, label: '台面', tone: 'neutral' },
    )
  }
  return { width, height, paths, blocks }
}

export function evaluate(items: Item[], p: Parameters): Result {
  const tolerance = Number(p.bias)
  const uncertainty = Number(p.readingError)
  const surface = Number(p.surface)
  const plot: Result['plot'] = { title: '各尺零偏与台面斜度的分离', unit: 'mm/m', variant: 'range', marks: [] }
  if (!(Number.isFinite(tolerance + uncertainty + surface) && tolerance >= 0 && uncertainty >= 0 && surface >= 0)) {
    return { headline: '请核对翻面门槛', summary: '零偏、单格最大读值误差与台面检查线均须为非负值。', metrics: [], findings: [], plot }
  }
  const rows: Reversal[] = []
  const findings: Finding[] = []
  let accepted = 0
  let definite = 0
  let surfaceRisk = 0
  for (const item of items) {
    const positive = Number(item.values.positive)
    const negative = Number(item.values.negative)
    const gain = Number(item.values.gain)
    if (!(Number.isFinite(positive + negative + gain) && gain > 0)) {
      findings.push({ id: item.id, title: item.name, value: '读值待复核', detail: '正反读值须为有效数值，格值灵敏度须大于零。', tone: 'warn' })
      continue
    }
    const bias = (positive + negative) / 2 * gain
    const slope = (positive - negative) / 2 * gain
    const span = uncertainty * gain
    const upper = Math.abs(bias) + span
    const lower = Math.max(0, Math.abs(bias) - span)
    const pass = upper <= tolerance + epsilon
    const fail = lower > tolerance + epsilon
    const tone: Tone = pass ? 'good' : 'warn'
    if (pass) accepted++
    if (fail) definite++
    if (Math.abs(slope) + span > surface + epsilon) surfaceRisk++
    rows.push({ item, bias, slope, uncertainty: span, tone })
    plot.marks.push({ label: item.name, value: Math.abs(bias), limit: tolerance, group: item.group })
    findings.push({
      id: item.id, title: item.name, value: pass ? '零偏在限内' : fail ? '零偏超限' : '边界需复测', tone,
      status: pass ? 'pass' : fail ? 'fail' : 'boundary',
      detail: `零偏 ${signed(bias)}±${slopeValue(span)}，台面 ${signed(slope)}±${slopeValue(span)}。绝对零偏范围 ${lower.toFixed(3)}–${upper.toFixed(3)} mm/m。`,
    })
  }

  const review = rows.length - accepted
  const maxBias = Math.max(0, ...rows.map(row => Math.abs(row.bias) + row.uncertainty))
  return {
    headline: !rows.length ? '等待有效正反读值' : review ? '零偏有量具需复验' : surfaceRisk ? '仪器零偏在限内，台面需复核' : rows.length < items.length ? '零偏在限内，仍有读值待复核' : '全部量具零偏在限内',
    summary: `图示每行先画尺自身零偏，再画台面斜度，两者共用有正负的尺度。警示竖线为零偏门槛。误差范围按两次读数叠加的最坏边界计算。`,
    metrics: [
      { label: '零偏通过', value: `${accepted} / ${rows.length}`, detail: `${definite} 把确定超限，${review - definite} 把误差边界相交` },
      { label: '最大零偏上界', value: rows.length ? slopeValue(maxBias) : '—', detail: `允许 ${slopeValue(tolerance)}` },
      { label: '台面提示', value: `${surfaceRisk} 处`, detail: `绝对台面斜度上界超过 ${slopeValue(surface)}` },
    ],
    findings,
    plot: { ...plot, layout: decomposition(rows, tolerance) },
  }
}
