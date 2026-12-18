<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api'
import { blockSigner, blockType, formatDateTime, prettyJson, shortHash } from '../utils'
import AppModal from '../components/AppModal.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'

const route = useRoute()

const loading = ref(true)
const error = ref('')
const blocks = ref([])
const chainHeight = ref(0)
const limit = ref(20)

const query = ref('')
const queryError = ref('')
const queryLoading = ref(false)

const detailOpen = ref(false)
const selected = ref(null)

const payload = computed(() => {
  if (!selected.value || !selected.value.data) return null
  if (typeof selected.value.data === 'string') return selected.value.data
  return selected.value.data.payload !== undefined ? selected.value.data.payload : selected.value.data
})

const payloadText = computed(() => prettyJson(payload.value))
const signature = computed(() =>
  selected.value && selected.value.data && typeof selected.value.data === 'object'
    ? selected.value.data.signature
    : ''
)
const payloadHash = computed(() =>
  selected.value && selected.value.data && typeof selected.value.data === 'object'
    ? selected.value.data.payloadHash
    : ''
)
const publicKey = computed(() =>
  selected.value && selected.value.data && typeof selected.value.data === 'object'
    ? selected.value.data.publicKey
    : ''
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.chainBlocks(limit.value)
    blocks.value = data.list || []
    chainHeight.value = data.height || 0
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function openBlock(block) {
  selected.value = block
  detailOpen.value = true
}

async function runSearch(identifier) {
  const value = String(identifier || '').trim()
  if (!value) {
    queryError.value = '请输入区块高度或 64 位区块哈希'
    return
  }
  queryError.value = ''
  queryLoading.value = true
  try {
    const identifier = /^[0-9a-fA-F]{64}$/.test(value) ? value.toLowerCase() : value
    const block = await api.chainBlock(identifier)
    selected.value = block
    detailOpen.value = true
  } catch (err) {
    queryError.value = err.status === 400 ? '区块标识不合法，请输入区块高度或 64 位哈希' : err.message
  } finally {
    queryLoading.value = false
  }
}

function submitSearch() {
  runSearch(query.value)
}

function changeLimit() {
  load()
}

watch(
  () => route.query.id,
  (id) => {
    if (id) {
      query.value = String(id)
      runSearch(String(id))
    } else {
      load()
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h2>链上浏览器</h2>
        <p class="page-desc">浏览联盟链区块，按高度或哈希查询交易存证与签名信息。</p>
      </div>
      <div class="page-actions">
        <label class="inline-field">
          <span class="muted small">显示条数</span>
          <select v-model.number="limit" class="select select-sm" @change="changeLimit">
            <option :value="10">10</option>
            <option :value="20">20</option>
            <option :value="50">50</option>
          </select>
        </label>
        <button class="btn btn-outline btn-sm" type="button" :disabled="loading" @click="load">
          刷新
        </button>
      </div>
    </header>

    <section class="card search-card">
      <form class="explorer-search" @submit.prevent="submitSearch">
        <div class="field grow">
          <label>区块高度 / 区块哈希</label>
          <input
            v-model="query"
            class="input"
            type="text"
            placeholder="例如 12 或 64 位 SHA256 哈希"
          />
        </div>
        <button class="btn btn-primary" type="submit" :disabled="queryLoading">
          <span v-if="queryLoading" class="spinner small"></span>
          {{ queryLoading ? '查询中…' : '查询区块' }}
        </button>
      </form>
      <p v-if="queryError" class="field-help error">{{ queryError }}</p>
      <div class="explorer-meta">
        <span>当前链高度 <strong>{{ chainHeight }}</strong></span>
        <span>已加载 <strong>{{ blocks.length }}</strong> 个区块</span>
      </div>
    </section>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在读取联盟链区块…" />

    <template v-else>
      <section class="card table-card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>高度</th>
                <th>区块哈希</th>
                <th>交易类型</th>
                <th>签名方</th>
                <th>Nonce</th>
                <th>出块时间</th>
                <th class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="block in blocks" :key="block.hash">
                <td><strong class="cell-strong">#{{ block.index }}</strong></td>
                <td><span class="mono" :title="block.hash">{{ shortHash(block.hash, 10) }}</span></td>
                <td><span class="pill pill-ghost">{{ blockType(block) }}</span></td>
                <td class="mono small">{{ blockSigner(block) }}</td>
                <td class="muted">{{ block.nonce }}</td>
                <td class="nowrap muted">{{ formatDateTime(block.timestamp) }}</td>
                <td class="text-right">
                  <button class="link-btn" type="button" @click="openBlock(block)">查看详情</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="blocks.length === 0"
          title="暂无区块"
          description="链节点暂未返回区块数据，请确认联盟节点已启动。"
        />
      </section>
    </template>

    <AppModal
      :open="detailOpen"
      title="区块详情"
      :subtitle="selected ? `区块高度 #${selected.index}` : ''"
      width="820px"
      @close="detailOpen = false"
    >
      <template v-if="selected">
        <div class="detail-head-line">
          <div>
            <h3>#{{ selected.index }}</h3>
            <p class="muted small">出块时间 {{ formatDateTime(selected.timestamp) }}</p>
          </div>
          <span class="pill pill-ghost">{{ blockType(selected) }}</span>
        </div>

        <div class="info-grid compact">
          <div class="info-item span-2">
            <span>区块哈希</span>
            <strong class="mono break">{{ selected.hash }}</strong>
          </div>
          <div class="info-item span-2">
            <span>前序区块哈希</span>
            <strong class="mono break">{{ selected.previousHash }}</strong>
          </div>
          <div class="info-item">
            <span>Nonce</span>
            <strong>{{ selected.nonce }}</strong>
          </div>
          <div class="info-item">
            <span>签名方</span>
            <strong class="mono">{{ blockSigner(selected) }}</strong>
          </div>
          <div v-if="payloadHash" class="info-item span-2">
            <span>交易载荷哈希</span>
            <strong class="mono break">{{ payloadHash }}</strong>
          </div>
          <div v-if="signature" class="info-item span-2">
            <span>数字签名</span>
            <strong class="mono break">{{ signature }}</strong>
          </div>
          <div v-if="publicKey" class="info-item span-2">
            <span>签名公钥</span>
            <strong class="mono break">{{ publicKey }}</strong>
          </div>
        </div>

        <div class="section-label">交易载荷（payload）</div>
        <pre class="code-block">{{ payloadText }}</pre>
      </template>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="detailOpen = false">关闭</button>
      </template>
    </AppModal>
  </div>
</template>
