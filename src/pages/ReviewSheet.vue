<script setup lang="ts">
import { computed } from 'vue'
import { controls, scenarios } from '../domain/controls'
import { meta, numberLabel, rowTime } from '../core/workspace'
import {
  LATENCY_LIMIT_MS,
  boundarySessions,
  boundaryTally,
  formatMs,
  p95Duration,
  pendingRechecks,
  representativeness,
  resolveReviewRunId,
  rulerRows,
  sessionNumber,
  totalPendingRechecks,
} from '../domain/review'
import { useWorkspace, workspace } from '../store'

const app = useWorkspace()
const runs = computed(() => app.state.runs)
const retained = computed(() => runs.value.find(run => run.id === resolveReviewRunId(runs.value, app.state.reviewRunId)))
const retainedNumber = computed(() => retained.value ? sessionNumber(runs.value, retained.value.id) : 0)
const rows = computed(() => rulerRows(retained.value, app.state.items))
const pending = computed(() => totalPendingRechecks(runs.value))
const tally = computed(() => boundaryTally(runs.value))
const p95 = computed(() => p95Duration(runs.value))
const latencyTone = computed(() => p95.value === undefined ? 'neutral' : p95.value <= LATENCY_LIMIT_MS ? 'good' : 'warn')
const coverage = computed(() => representativeness(runs.value, retained.value))
const onlyBoundaryRun = computed(() => boundarySessions(runs.value).length === 1)
const boundaryCount = computed(() => boundarySessions(runs.value).length)
const scenarioDescription = computed(() => scenarios.find(item => item.name === retained.value?.scenario)?.description ?? '')
const schemeRows = computed(() => controls.map(field => ({
  key: field.key,
  label: field.label,
  unit: field.unit ?? '',
  value: retained.value ? numberLabel(Number(retained.value.parameters[field.key])) : '—',
})))

function coverageTone(item: { covered: boolean }) {
  return item.covered ? 'good' : 'warn'
}
function joinNames(names: string[]) {
  return names.length ? names.join('、') : '无'
}
function choose(event: Event) {
  workspace.selectReview((event.target as HTMLSelectElement).value)
}
</script>

<template>
  <section v-if="retained" class="panel review-sheet" data-testid="review-sheet" aria-labelledby="review-sheet-heading">
    <header class="review-head">
      <div>
        <span class="hero-kicker">课后讲评单</span>
        <h2 id="review-sheet-heading">留第 {{ retainedNumber }} 场给全班重讲</h2>
        <p>{{ retained.scenario }} · {{ rowTime(retained.at) }} · {{ scenarioDescription }}</p>
      </div>
      <StatusPill :tone="latencyTone">{{ p95 === undefined ? '尚未积累用时' : p95 <= LATENCY_LIMIT_MS ? '用时在教室上限内' : '用时超出教室上限' }}</StatusPill>
    </header>

    <dl class="review-stats">
      <div class="review-stat" data-testid="completed-sessions">
        <dt>完课场数</dt>
        <dd>{{ runs.length }}</dd>
        <small>每场按当时的六把尺各自入账</small>
      </div>
      <div class="review-stat" data-testid="pending-rechecks">
        <dt>待复测尺次</dt>
        <dd>{{ pending }}</dd>
        <small>{{ tally.length ? tally.map(item => `${item.name} ${item.count} 次`).join(' · ') : '暂无边界的尺' }}</small>
      </div>
      <div class="review-stat" data-testid="p95-latency">
        <dt>用时第 95 百分位</dt>
        <dd>{{ formatMs(p95) }}</dd>
        <small>从点下演算到结论和本单可读 · 教室上限 {{ LATENCY_LIMIT_MS }} ms</small>
      </div>
    </dl>

    <div class="review-columns">
      <div class="review-plan">
        <h3>当时的方案</h3>
        <p v-if="retained.scenario === scenarios[1]?.name">这是精细复验：门槛收紧，读值误差按每格计入，所以边界会露出来。</p>
        <p v-else>这是{{ retained.scenario }}：按当时的门槛判读，边界尺会另行标出。</p>
        <dl class="review-scheme">
          <div v-for="row in schemeRows" :key="row.key">
            <dt>{{ row.label }}</dt><dd>{{ row.value }} <small>{{ row.unit }}</small></dd>
          </div>
        </dl>
        <h3>为什么留这场</h3>
        <p v-if="pendingRechecks(retained)">
          全批 {{ runs.length }} 场里{{ onlyBoundaryRun ? '只有这一场' : `有 ${boundaryCount} 场` }}出现复测边界，
          本场共 {{ pendingRechecks(retained) }} 尺次。投影只放得下一场，重讲这场才能把
          <strong>{{ joinNames(rows.filter(row => row.status === 'boundary').map(row => row.name)) }}</strong>
          为什么没有当场判合格说清楚。
        </p>
        <p v-else>
          这一场六把尺都当场判了合格，没有复测边界。全批的待复测
          {{ pending ? '分布在别的场次，共 ' + pending + ' 尺次，建议换回那一场重讲。' : '为 0，可按这场复述整批门的门槛。' }}
        </p>
        <label class="field review-picker"><span>换一场重讲</span>
          <select :value="retained.id" data-testid="review-picker" @change="choose">
            <option v-for="run in runs" :key="run.id" :value="run.id">
              第 {{ sessionNumber(runs, run.id) }} 场 · {{ run.scenario }} · {{ rowTime(run.at) }}
            </option>
          </select>
        </label>
      </div>

      <div class="review-table-wrap">
        <h3>六把尺的各自结论</h3>
        <div class="table-scroll">
          <table aria-label="本场六把尺结论" data-testid="review-rulers">
            <thead><tr>
              <th scope="col">练习尺</th><th scope="col">正放<small>格</small></th><th scope="col">翻面<small>格</small></th>
              <th scope="col">每格<small>mm/m</small></th><th scope="col">零偏<small>mm/m</small></th><th scope="col">结论</th>
            </tr></thead>
            <tbody><tr v-for="row in rows" :key="row.id" data-testid="review-ruler">
              <th scope="row">{{ row.name }}</th>
              <td>{{ row.positive ?? '—' }}</td><td>{{ row.negative ?? '—' }}</td><td>{{ row.gain ?? '—' }}</td>
              <td>{{ row.bias === undefined ? '—' : (row.bias > 0 ? '+' : '') + numberLabel(row.bias) }}</td>
              <td><StatusPill :tone="row.tone">{{ row.value }}</StatusPill>
                <small class="ruler-detail">{{ row.reason }}</small></td>
            </tr></tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="review-coverage">
      <h3>这场能代表哪些班</h3>
      <ul>
        <li v-for="item in coverage" :key="item.scenario" :data-testid="'coverage-' + item.scenario">
          <StatusPill :tone="coverageTone(item)">{{ item.covered ? '可代表' : '不宜代表' }}</StatusPill>
          <div>
            <strong>{{ item.scenario }} · {{ item.count }} 场</strong>
            <p v-if="item.sameScheme">与本场同一方案，六把尺结论一致，重讲可直接对照。</p>
            <p v-else-if="item.covered">
              本场门槛{{ item.stricter ? '更严' : '相同或更宽' }}，本场判合格的 {{ joinNames(item.passNames) }} 在{{ item.scenario }}门槛下同样合格；
              <template v-if="item.boundaryPassed.length">本场落在边界的 {{ joinNames(item.boundaryPassed) }} 在{{ item.scenario }}门槛下会判合格，正好用来解释两套门槛的差别。</template>
              <template v-else>边界尺在{{ item.scenario }}门槛下仍需复测。</template>
            </p>
            <p v-else>本场没有覆盖到{{ item.scenario }}的放宽结论，重讲时需另补说明。</p>
          </div>
        </li>
      </ul>
      <p class="review-note">
        讲评中断后重新打开本页，完课场数、待复测尺次与留下的场次都会按同一份浏览器记录恢复；关掉投影那一页不会丢场。
      </p>
    </div>
  </section>
</template>
