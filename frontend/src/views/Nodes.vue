<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { ROLE_LABELS } from '../constants'
import { blockSigner, blockType, formatDateTime, shortHash } from '../utils'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import PageHeader from '../components/PageHeader.vue'

const router = useRouter()
const loading = ref(true)
const error = ref('')
const nodesError = ref('')
const blocksError = ref('')
const nodes = ref([])
const summary = ref({ total: 0, online: 0, height: 0 })
const blocks = ref([])
const lastUpdated = ref('')

const onlineNodes = computed(() => nodes.value.filter((item) => item.status === 'ONLINE'))
const offlineNodes = computed(() => nodes.value.filter((item) => item.status === 'OFFLINE'))

function roleLabel(role) {
  return ROLE_LABELS[role] || role
}

async function load() {
  loading.value = true
  error.value = ''
  nodesError.value = ''
  blocksError.value = ''
  const [nodeResult, blockResult] = await Promise.allSettled([
    api.nodes(),
    api.chainBlocks(8)
  ])
  if (nodeResult.status === 'fulfilled') {
    nodes.value = nodeResult.value.nodes || []
    summary.value = nodeResult.value.summary || { total: 0, online: 0, height: 0 }
  } else {
    error.value = nodeResult.reason ? nodeResult.reason.message : '节点状态加载失败'
  }
  if (blockResult.status === 'fulfilled') {
    blocks.value = blockResult.value.list || []
    if (!summary.value.height && blockResult.value.height) summary.value.height = blockResult.value.height
  } else {
    blocksError.value = blockResult.reason ? blockResult.reason.message : '区块数据加载失败'
  }
  lastUpdated.value = formatDateTime(new Date())
  loading.value = false
}

function openBlock(block) {
  router.push({ path: '/explorer', query: { id: String(block.index) } })
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="联盟节点" description="出口商、物流与监管三方节点运行状态与链高度">
      <template #actions>
        <span v-if="lastUpdated" class="muted small">更新于 {{ lastUpdated }}</span>
        <button class="btn btn-outline btn-sm" type="button" :disabled="loading" @click="load">
          刷新状态
        </button>
      </template>
    </PageHeader>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在探测联盟节点状态…" />

    <template v-else>
      <section class="chain-hero">
        <div class="chain-hero-main">
          <p>联盟链当前高度</p>
          <strong>{{ summary.height }}</strong>
          <span>个区块 · {{ onlineNodes.length }} / {{ summary.total }} 节点在线</span>
        </div>
        <div class="chain-hero-side">
          <div>
            <span>在线节点</span>
            <strong class="text-ok">{{ onlineNodes.length }}</strong>
          </div>
          <div>
            <span>离线节点</span>
            <strong :class="offlineNodes.length ? 'text-danger' : ''">{{ offlineNodes.length }}</strong>
          </div>
          <div>
            <span>网络状态</span>
            <strong :class="onlineNodes.length === summary.total && summary.total > 0 ? 'text-ok' : 'text-warn'">
              {{ onlineNodes.length === summary.total && summary.total > 0 ? '运行正常' : '存在异常' }}
            </strong>
          </div>
        </div>
      </section>

      <section class="node-grid">
        <article
          v-for="node in nodes"
          :key="node.nodeId"
          class="node-card"
          :class="{ offline: node.status !== 'ONLINE' }"
        >
          <header class="node-card-head">
            <div class="node-identity">
              <span class="node-mark">{{ node.name ? node.name.slice(0, 1) : '节' }}</span>
              <div>
                <strong>{{ node.name }}</strong>
                <small>{{ roleLabel(node.role) }} · {{ node.nodeId }}</small>
              </div>
            </div>
            <span class="node-state" :class="node.status === 'ONLINE' ? 'online' : 'offline'">
              <span class="dot" :class="node.status === 'ONLINE' ? 'dot-online' : 'dot-offline'"></span>
              {{ node.status === 'ONLINE' ? '在线' : '离线' }}
            </span>
          </header>

          <div class="node-metrics">
            <div>
              <span>区块高度</span>
              <strong>{{ node.height }}</strong>
            </div>
            <div>
              <span>响应延迟</span>
              <strong>{{ node.latencyMs }} ms</strong>
            </div>
            <div>
              <span>邻居节点</span>
              <strong>{{ node.peerCount }}</strong>
            </div>
          </div>

          <div class="node-detail">
            <span>业务方编码</span>
            <strong class="mono">{{ node.partyCode }}</strong>
          </div>
          <div class="node-detail">
            <span>节点地址</span>
            <strong class="mono">{{ node.url }}</strong>
          </div>

          <div v-if="node.status !== 'ONLINE'" class="node-error">
            节点不可达：{{ node.error || '连接超时或服务未启动' }}
          </div>
        </article>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">最近区块</h3>
            <p class="card-sub">从联盟链读取的最新 8 个区块</p>
          </div>
          <router-link to="/explorer" class="link small">进入链上浏览器 →</router-link>
        </div>

        <ErrorAlert v-if="blocksError" :message="blocksError" @retry="load" />
        <EmptyState
          v-else-if="blocks.length === 0"
          title="暂无区块数据"
          description="链节点暂未返回区块，请确认节点已启动。"
        />
        <div v-else class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>高度</th>
                <th>区块哈希</th>
                <th>交易类型</th>
                <th>签名方</th>
                <th>出块时间</th>
                <th class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="block in blocks" :key="block.hash">
                <td><strong class="cell-strong">#{{ block.index }}</strong></td>
                <td><span class="mono" :title="block.hash">{{ shortHash(block.hash, 8) }}</span></td>
                <td><span class="pill pill-ghost">{{ blockType(block) }}</span></td>
                <td class="mono small">{{ blockSigner(block) }}</td>
                <td class="nowrap muted">{{ formatDateTime(block.timestamp) }}</td>
                <td class="text-right">
                  <button class="link-btn" type="button" @click="openBlock(block)">查看</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
