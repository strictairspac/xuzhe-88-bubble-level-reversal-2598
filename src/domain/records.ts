import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {"key": "positive", "label": "尺正向气泡中心", "type": "number", "unit": "格", "min": -50, "max": 50, "step": 0.01},
  {"key": "negative", "label": "翻面后气泡中心", "type": "number", "unit": "格", "min": -50, "max": 50, "step": 0.01},
  {"key": "gain", "label": "每格对应斜度", "type": "number", "unit": "mm/m", "min": 0.01, "max": 20, "step": 0.01},
]

export const seedRecords: Item[] = [
  {"id": "LV01", "name": "A 尺 靠窗台", "group": "窗侧", "values": {"positive": 1.5, "negative": -0.7, "gain": 0.5}, "note": "尺上正向标记保持自己的坐标。"},
  {"id": "LV02", "name": "B 尺 口沿台", "group": "窗侧", "values": {"positive": 2.2, "negative": -1.8, "gain": 0.5}, "note": "同一两端轮廓标线，翻面后写回。"},
  {"id": "LV03", "name": "C 尺 窄格泡", "group": "中心", "values": {"positive": 1.25, "negative": -1.15, "gain": 0.2}, "note": "高灵敏泡，避免误把格数跨量具比较。"},
  {"id": "LV04", "name": "D 尺 工具台", "group": "中心", "values": {"positive": -0.2, "negative": 1.1, "gain": 0.4}, "note": "台面向反方向倾斜。"},
  {"id": "LV05", "name": "E 尺 演示条", "group": "走廊", "values": {"positive": 0.6, "negative": 0.2, "gain": 0.5}, "note": "台面近水平，零偏占读数主要部分。"},
  {"id": "LV06", "name": "F 尺 长臂泡", "group": "走廊", "values": {"positive": -1.5, "negative": 1.32, "gain": 0.3}, "note": "翻面前轻放，核对读数稳定。"},
]
