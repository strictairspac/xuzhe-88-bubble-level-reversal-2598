import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {"key": "bias", "label": "零偏容许量", "type": "number", "unit": "mm/m", "min": 0.01, "max": 10, "step": 0.01},
  {"key": "readingError", "label": "单次最大读值误差", "type": "number", "unit": "格", "min": 0, "max": 2, "step": 0.01},
  {"key": "surface", "label": "台面斜度检查线", "type": "number", "unit": "mm/m", "min": 0, "max": 10, "step": 0.01},
]

export const scenarios: Scenario[] = [
  {"name": "课堂演示", "description": "允许零偏 0.3 mm/m，观察每笔 0.02 格读值误差。", "values": {"bias": 0.3, "readingError": 0.02, "surface": 1.3}},
  {"name": "精细复验", "description": "将零偏门槛收紧至 0.18 mm/m，增加读值误差估量。", "values": {"bias": 0.18, "readingError": 0.08, "surface": 1.3}},
  {"name": "台面敏感检查", "description": "保留零偏门槛，降低台面斜度标记线。", "values": {"bias": 0.3, "readingError": 0.02, "surface": 0.4}},
]
