<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { eventTypeLabel } from '../constants'
import { formatAmount, formatDate, formatDateTime, formatQuantity, shortHash } from '../utils'
import StatusPill from '../components/StatusPill.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import EmptyState from '../components/EmptyState.vue'

const route = useRoute()
const router = useRouter()

const searchCode = ref('')
const loading = ref(false)
const error = ref('')
const trace = ref(null)
const notFound = ref(false)

const currentCode = computed(() => (route.params.traceCode ? String(route.params.traceCode) : ''))
const batch = computed(() => (trace.value ? trace.value.batch : null))
const events = computed(() => (trace.value ? trace.value.events || [] : []))
const declarations = computed(() => (trace.value ? trace.value.declarations || [] : []))
const verification = computed(() => (trace.value ? trace.value.verification : null))

const verifyState = computed(() => {
  if (!verification.value) return { tone: 'na', label: '待核验', detail: '' }
  if (!verification.value.chainAvailable) {
    return {
      tone: 'fail',
      label: '链节点暂不可用',
      detail: '暂时无法读取链上存证，请稍后再试。'
    }
  }
  if (verification.value.allOk) {
    return {
      tone: 'ok',
      label: '链上存证核验通过',
      detail: '该批次全部记录均可在联盟链上完成哈希与签名校验。'
    }
  }
  return {
    tone: 'fail',
    label: '存证核验存在异常',
    detail: '部分记录未能与链上数据匹配，请谨慎参考。'
  }
})

async function fetchTrace(code) {
  if (!code) {
    trace.value = null
    error.value = ''
    notFound.value = false
    return
  }
  loading.value = true
  error.value = ''
  notFound.value = false
  try {
    trace.value = await api.publicTrace(code)
  } catch (err) {
    trace.value = null
    if (err.status === 404) {
      notFound.value = true
      error.value = err.message
    } else {
      error.value = err.message
    }
  } finally {
    loading.value = false
  }
}

function submitSearch() {
  const code = searchCode.value.trim()
  if (!code) {
    error.value = '请输入商品包装上的溯源码'
    return
  }
  if (code.toUpperCase() === currentCode.value.toUpperCase()) {
    fetchTrace(code)
  } else {
    router.push(`/trace/${encodeURIComponent(code)}`)
  }
}

watch(
  currentCode,
  (code) => {
    searchCode.value = code
    fetchTrace(code)
  },
  { immediate: true }
)
</script>

<template>
  <div class="trace-page">
    <header class="trace-topbar">
      <router-link to="/trace" class="brand">
        <span class="brand-mark">链</span>
        <span class="brand-text">
          <strong>自贸链溯</strong>
          <small>公众溯源查询</small>
        </span>
      </router-link>
      <div class="trace-topbar-right">
        <span class="trace-tag">无需登录 · 链上验证</span>
        <router-link to="/login" class="btn btn-outline btn-sm">工作台登录</router-link>
      </div>
    </header>

    <main class="trace-main">
      <section class="trace-search-hero">
        <div class="trace-hero-text">
            <h1>输入溯源码，查证跨境商品全程履历</h1>
          <p>
            每一批商品从生产、入库、运输到报关放行，关键节点均由联盟链三方节点签名存证，
            公开可验证、不可篡改。
          </p>
        </div>
        <form class="trace-search" @submit.prevent="submitSearch">
          <input
            v-model="searchCode"
            class="input trace-input"
            type="search"
            placeholder="请输入溯源码，如 FTMWSZ9AMQ94O"
            aria-label="溯源码"
          />
          <button class="btn btn-primary btn-lg" type="submit" :disabled="loading">
            {{ loading ? '查询中…' : '立即查询' }}
          </button>
        </form>
        <p class="trace-search-hint">溯源码通常印制在商品外包装标签上，以 FT 开头。</p>
      </section>

      <div v-if="!currentCode && !loading" class="trace-guide">
        <article>
          <span>01</span>
          <h3>查找溯源码</h3>
          <p>在商品包装标签上找到以 FT 开头的公开溯源码。</p>
        </article>
        <article>
          <span>02</span>
          <h3>查询链上记录</h3>
          <p>系统读取联盟链上的批次登记与流通事件存证。</p>
        </article>
        <article>
          <span>03</span>
          <h3>核验签名哈希</h3>
          <p>自动比对载荷哈希与节点签名，给出核验结论。</p>
        </article>
      </div>

      <LoadingBlock v-if="loading" text="正在从联盟链读取溯源信息…" />

      <div v-else-if="error" class="trace-error">
        <div class="trace-error-mark">!</div>
        <h3>{{ notFound ? '未找到该溯源码' : '查询失败' }}</h3>
        <p>{{ error }}</p>
        <p v-if="notFound" class="muted small">请核对溯源码是否完整，或联系商品销售方确认。</p>
      </div>

      <template v-else-if="batch">
        <section class="trace-product-card">
          <div class="trace-product-media">
            <img
              v-if="batch.product && batch.product.imageUrl"
              :src="batch.product.imageUrl"
              :alt="batch.product.name"
            />
            <span v-else>{{ (batch.product && batch.product.name ? batch.product.name : '商').slice(0, 1) }}</span>
          </div>
          <div class="trace-product-main">
            <div class="trace-product-title">
              <h2>{{ batch.product ? batch.product.name : '跨境商品' }}</h2>
              <StatusPill :status="batch.status" />
            </div>
            <p class="trace-product-sub">
              <span v-if="batch.product && batch.product.sku">SKU {{ batch.product.sku }}</span>
              <span v-if="batch.product && batch.product.category">{{ batch.product.category }}</span>
              <span v-if="batch.product && batch.product.brand">品牌 {{ batch.product.brand }}</span>
            </p>
            <div class="trace-code-row">
              <span>溯源码</span>
              <code>{{ batch.traceCode }}</code>
              <span class="dot-sep">·</span>
              <span>批次号</span>
              <code>{{ batch.batchNo }}</code>
            </div>
          </div>
          <div class="trace-product-facts">
            <div>
              <span>批次数量</span>
              <strong>{{ formatQuantity(batch.quantity, batch.unit) }}</strong>
            </div>
            <div>
              <span>生产日期</span>
              <strong>{{ formatDate(batch.productionDate) }}</strong>
            </div>
            <div>
              <span>有效期至</span>
              <strong>{{ formatDate(batch.expiryDate) }}</strong>
            </div>
            <div>
              <span>贸易流向</span>
              <strong>{{ batch.originCountry }} → {{ batch.destCountry }}</strong>
            </div>
            <div>
              <span>申报口岸</span>
              <strong class="mono">{{ batch.portCode }}</strong>
            </div>
            <div>
              <span>商品原产地</span>
              <strong>{{ batch.product ? batch.product.origin : '—' }}</strong>
            </div>
          </div>
        </section>

        <section class="trace-verify" :class="`verify-${verifyState.tone}`">
          <div class="verify-banner">
            <span class="verify-icon">{{ verifyState.tone === 'ok' ? '✓' : verifyState.tone === 'fail' ? '!' : '…' }}</span>
            <div>
              <strong>{{ verifyState.label }}</strong>
              <p>{{ verifyState.detail }}</p>
            </div>
            <div v-if="verification" class="verify-metrics">
              <span>区块 {{ verification.blockCount || 0 }}</span>
              <span>链高度 {{ verification.height }}</span>
              <span>{{ verification.checks ? verification.checks.length : 0 }} 项检查</span>
            </div>
          </div>
          <div v-if="verification && verification.checks && verification.checks.length" class="trace-checks">
            <div
              v-for="(check, index) in verification.checks"
              :key="`${check.name}-${index}`"
              class="check-item"
              :class="check.ok ? 'check-ok' : 'check-fail'"
            >
              <span class="check-mark">{{ check.ok ? '✓' : '×' }}</span>
              <div>
                <strong>{{ check.name }}</strong>
                <small>{{ check.reason }}</small>
              </div>
            </div>
          </div>
        </section>

        <div class="trace-columns">
          <section class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">流通时间线</h3>
                <p class="card-sub">共 {{ events.length }} 条链上事件</p>
              </div>
            </div>
            <EmptyState v-if="events.length === 0" title="暂无流通事件" description="该批次尚未录入溯源事件。" />
            <div v-else class="timeline">
              <article v-for="event in events" :key="event.id" class="timeline-item">
                <div class="timeline-marker">
                  <span>{{ Number(event.seq) + 1 }}</span>
                </div>
                <div class="timeline-card">
                  <div class="timeline-head">
                    <div class="timeline-title">
                      <span class="pill pill-event">{{ eventTypeLabel(event.eventType) }}</span>
                      <strong>{{ event.title }}</strong>
                    </div>
                    <time>{{ formatDateTime(event.occurredAt) }}</time>
                  </div>
                  <p v-if="event.location || event.remark" class="timeline-desc">
                    <span v-if="event.location">地点：{{ event.location }}</span>
                    <span v-if="event.remark">备注：{{ event.remark }}</span>
                  </p>
                  <div class="timeline-meta">
                    <span>
                      操作方：
                      {{ event.operator ? event.operator.name : '—' }}
                      <template v-if="event.operator && event.operator.partyCode">
                        （{{ event.operator.partyCode }}）
                      </template>
                    </span>
                    <span class="mono" :title="event.txHash">tx {{ shortHash(event.txHash, 8) }}</span>
                    <span class="pill pill-ghost">区块 #{{ event.blockIndex }}</span>
                  </div>
                </div>
              </article>
            </div>
          </section>

          <section class="card">
            <div class="card-head">
              <div>
                <h3 class="card-title">报关与通关证书</h3>
                <p class="card-sub">共 {{ declarations.length }} 张报关单</p>
              </div>
            </div>
            <EmptyState
              v-if="declarations.length === 0"
              title="暂无报关记录"
              description="该批次尚未进入申报环节。"
            />
            <div v-else class="declaration-list">
              <article v-for="declaration in declarations" :key="declaration.id" class="declaration-card">
                <header class="declaration-head">
                  <div>
                    <strong>{{ declaration.declarationNo }}</strong>
                    <small class="muted">{{ formatDateTime(declaration.createdAt) }}</small>
                  </div>
                  <StatusPill kind="declaration" :status="declaration.status" />
                </header>
                <div class="declaration-grid">
                  <div>
                    <span>申报客户</span>
                    <strong>{{ declaration.clientName || '—' }}</strong>
                  </div>
                  <div>
                    <span>申报价值</span>
                    <strong>{{ formatAmount(declaration.declaredValue, declaration.currency) }}</strong>
                  </div>
                  <div>
                    <span>申报口岸</span>
                    <strong class="mono">{{ declaration.portCode }}</strong>
                  </div>
                  <div>
                    <span>查验结论</span>
                    <strong :class="declaration.inspectionResult === 'PASS' ? 'text-ok' : declaration.inspectionResult === 'FAIL' ? 'text-danger' : 'muted'">
                      {{
                        declaration.inspectionResult === 'PASS'
                          ? '查验合格'
                          : declaration.inspectionResult === 'FAIL'
                            ? '查验不合格'
                            : '待查验'
                      }}
                    </strong>
                  </div>
                </div>
                <div v-if="declaration.certificate" class="certificate-box">
                  <span class="cert-title">通关证书</span>
                  <strong>{{ declaration.certificate.certNo }}</strong>
                  <small>
                    签发 {{ formatDateTime(declaration.certificate.issuedAt) }} · 有效期至
                    {{ formatDate(declaration.certificate.validUntil) }}
                  </small>
                </div>
              </article>
            </div>
          </section>
        </div>
      </template>
    </main>

    <footer class="trace-footer">
      <span>自贸链溯 · 基于 JS 联盟链的跨境商品溯源与存证平台</span>
      <span>数据上链 · 三方共识 · 公开可验</span>
    </footer>
  </div>
</template>
