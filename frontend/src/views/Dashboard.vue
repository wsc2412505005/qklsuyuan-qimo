<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { ROLE_LABELS } from '../constants'
import { formatDateTime, formatDate, shortHash } from '../utils'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import StatusPill from '../components/StatusPill.vue'
import PageHeader from '../components/PageHeader.vue'
import StatTile from '../components/StatTile.vue'

const router = useRouter()
const loading = ref(true)
const error = ref('')
const data = ref(null)
const refreshedAt = ref('')

const statCards = computed(() => {
  const counts = data.value ? data.value.counts : {}
  return [
    {
      key: 'products',
      label: '商品档案',
      value: counts.products || 0,
      hint: '已建档跨境商品',
      tone: 'teal',
      path: 'M12 2l9 5-9 5-9-5 9-5zm-9 8l9 5 9-5v6l-9 5-9-5v-6z'
    },
    {
      key: 'batches',
      label: '溯源批次',
      value: counts.batches || 0,
      hint: '已登记商品批次',
      tone: 'blue',
      path: 'M4 5h16v4H4V5zm0 6h16v8H4v-8zm3 3h5v2H7v-2z'
    },
    {
      key: 'events',
      label: '溯源事件',
      value: counts.events || 0,
      hint: '链上流转记录',
      tone: 'indigo',
      path: 'M3 12h4l3-7 4 14 3-7h4v2h-2.6L15 22l-4-14-1.6 4H3v-2z'
    },
    {
      key: 'declarations',
      label: '报关单证',
      value: counts.declarations || 0,
      hint: '申报 / 查验 / 放行',
      tone: 'amber',
      path: 'M6 2h8l4 4v16H6V2zm7 1v4h4M9 12h6v2H9v-2zm0 4h6v2H9v-2z'
    },
    {
      key: 'certificates',
      label: '通关证书',
      value: counts.certificates || 0,
      hint: '已签发链上证书',
      tone: 'emerald',
      path: 'M12 2l8 4v6c0 5-3.6 9-8 10-4.4-1-8-5-8-10V6l8-4zm-1 12l5-5-1.4-1.4L11 11.2 8.9 9.1 7.5 10.5 11 14z'
    }
  ]
})

const chain = computed(() =>
  data.value && data.value.chain
    ? data.value.chain
    : { height: 0, online: 0, total: 0, nodes: [] }
)

const chainNodes = computed(() => chain.value.nodes || [])

const recentEvents = computed(() => (data.value && data.value.recentEvents) || [])
const recentBatches = computed(() => (data.value && data.value.recentBatches) || [])
const batchStatus = computed(() => (data.value && data.value.batchStatus) || [])
const declarationStatus = computed(() => (data.value && data.value.declarationStatus) || [])

const batchStatusTotal = computed(() =>
  batchStatus.value.reduce((sum, item) => sum + Number(item.count || 0), 0)
)
const declarationStatusTotal = computed(() =>
  declarationStatus.value.reduce((sum, item) => sum + Number(item.count || 0), 0)
)

function percent(count, total) {
  if (!total) return 0
  return Math.max(4, Math.round((Number(count || 0) / total) * 100))
}

function roleLabel(role) {
  return ROLE_LABELS[role] || role
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    data.value = await api.dashboard()
    refreshedAt.value = formatDateTime(new Date())
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function openBatch(id) {
  if (id) router.push(`/batches/${id}`)
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="数据看板" description="商品、批次、链上事件与通关业务实时概览">
      <template #actions>
        <span v-if="refreshedAt" class="muted small">更新于 {{ refreshedAt }}</span>
        <button class="btn btn-outline btn-sm" type="button" :disabled="loading" @click="load">
          刷新数据
        </button>
      </template>
    </PageHeader>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在加载看板数据…" />

    <template v-else-if="data">
      <section class="stat-grid">
        <StatTile
          v-for="card in statCards"
          :key="card.key"
          :label="card.label"
          :value="card.value"
          :hint="card.hint"
        />
      </section>

      <section class="dashboard-grid">
        <article class="card chain-card">
          <div class="card-head">
            <div>
              <h3 class="card-title">联盟链概览</h3>
              <p class="card-sub">三方节点实时状态与链高度</p>
            </div>
            <router-link to="/nodes" class="link small">节点详情 →</router-link>
          </div>
          <div class="chain-summary">
            <div class="chain-height">
              <span>当前链高度</span>
              <strong>{{ chain.height }}</strong>
              <small>个区块</small>
            </div>
            <div class="chain-metrics">
              <div>
                <span>在线节点</span>
                <strong>{{ chain.online }} / {{ chain.total }}</strong>
              </div>
              <div>
                <span>存证状态</span>
                <strong :class="chain.online === chain.total && chain.total > 0 ? 'text-ok' : 'text-warn'">
                  {{ chain.online === chain.total && chain.total > 0 ? '全部在线' : '部分离线' }}
                </strong>
              </div>
            </div>
          </div>
          <ul class="node-mini-list">
            <li v-for="node in chainNodes" :key="node.nodeId">
              <span class="dot" :class="node.status === 'ONLINE' ? 'dot-online' : 'dot-offline'"></span>
              <div class="node-mini-main">
                <strong>{{ node.name }}</strong>
                <small>{{ roleLabel(node.role) }} · {{ node.partyCode }}</small>
              </div>
              <div class="node-mini-meta">
                <span>高度 {{ node.height }}</span>
                <span>{{ node.latencyMs }} ms</span>
              </div>
            </li>
          </ul>
        </article>

        <article class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">业务状态分布</h3>
              <p class="card-sub">批次与报关单状态构成</p>
            </div>
          </div>
          <div class="status-section">
            <h4>批次状态</h4>
            <div v-if="batchStatus.length === 0" class="inline-empty">暂无批次数据</div>
            <div v-for="item in batchStatus" :key="item.status" class="bar-item">
              <div class="bar-head">
                <StatusPill :status="item.status" :label="item.label" />
                <span>{{ item.count }} 个</span>
              </div>
              <div class="bar-track">
                <span
                  class="bar-fill"
                  :style="{ width: percent(item.count, batchStatusTotal) + '%' }"
                ></span>
              </div>
            </div>
          </div>
          <div class="status-section">
            <h4>报关状态</h4>
            <div v-if="declarationStatus.length === 0" class="inline-empty">暂无报关数据</div>
            <div v-for="item in declarationStatus" :key="item.status" class="bar-item">
              <div class="bar-head">
                <StatusPill kind="declaration" :status="item.status" :label="item.label" />
                <span>{{ item.count }} 单</span>
              </div>
              <div class="bar-track">
                <span
                  class="bar-fill alt"
                  :style="{ width: percent(item.count, declarationStatusTotal) + '%' }"
                ></span>
              </div>
            </div>
          </div>
        </article>
      </section>

      <section class="dashboard-grid bottom">
        <article class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">最近溯源事件</h3>
              <p class="card-sub">按发生时间倒序展示最新链上事件</p>
            </div>
            <router-link to="/batches" class="link small">全部批次 →</router-link>
          </div>
          <EmptyState
            v-if="recentEvents.length === 0"
            title="暂无溯源事件"
            description="登记批次并录入流通事件后，这里会展示最新动态。"
          />
          <ul v-else class="feed-list">
            <li v-for="event in recentEvents" :key="event.id">
              <span class="feed-dot"></span>
              <div class="feed-main">
                <strong>{{ event.title }}</strong>
                <small>
                  {{ event.batchNo }} · {{ event.eventCode }} · {{ formatDateTime(event.occurredAt) }}
                </small>
              </div>
              <div class="feed-side">
                <span class="mono small">{{ shortHash(event.txHash, 6) }}</span>
                <button class="link-btn" type="button" @click="openBatch(event.batchId)">
                  查看批次
                </button>
              </div>
            </li>
          </ul>
        </article>

        <article class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">最近登记批次</h3>
              <p class="card-sub">最新进入联盟链的跨境批次</p>
            </div>
            <router-link to="/batches" class="link small">批次列表 →</router-link>
          </div>
          <EmptyState
            v-if="recentBatches.length === 0"
            title="暂无批次"
            description="出口商登记批次后，会在此展示最新记录。"
          />
          <ul v-else class="feed-list">
            <li v-for="batch in recentBatches" :key="batch.id">
              <span
                class="status-dot"
                :class="`status-${String(batch.status || '').toLowerCase().replace(/_/g, '-')}`"
              ></span>
              <div class="feed-main">
                <strong>{{ batch.productName || '未命名商品' }}</strong>
                <small>{{ batch.batchNo }} · 溯源码 {{ batch.traceCode }}</small>
              </div>
              <div class="feed-side">
                <StatusPill :status="batch.status" />
                <small class="muted">{{ formatDate(batch.createdAt) }}</small>
                <button class="link-btn" type="button" @click="openBatch(batch.id)">详情</button>
              </div>
            </li>
          </ul>
        </article>
      </section>
    </template>
  </div>
</template>
