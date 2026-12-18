<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { getUser } from '../auth'
import {
  CURRENCY_OPTIONS,
  DECLARATION_STATUS_LABELS,
  eventOptionsForRole,
  eventTypeLabel
} from '../constants'
import { formatAmount, formatDate, formatDateTime, formatQuantity, shortHash } from '../utils'
import { toast } from '../toast'
import AppModal from '../components/AppModal.vue'
import StatusPill from '../components/StatusPill.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'

const route = useRoute()
const router = useRouter()
const user = getUser() || {}

const loading = ref(true)
const refreshing = ref(false)
const error = ref('')
const batch = ref(null)
const verification = ref(null)

const eventModalOpen = ref(false)
const eventSaving = ref(false)
const eventError = ref('')
const eventOptions = computed(() => eventOptionsForRole(user.role))
const eventForm = reactive({ eventType: '', title: '', location: '', remark: '' })

const declarationModalOpen = ref(false)
const declarationSaving = ref(false)
const declarationError = ref('')
const declarationForm = reactive({
  portCode: '',
  declaredValue: '',
  currency: 'CNY',
  clientName: ''
})

const inspectionTarget = ref(null)
const inspectionSaving = ref(false)
const inspectionError = ref('')
const inspectionForm = reactive({ passed: true, note: '' })

const releaseTarget = ref(null)
const releasing = ref(false)

const isRegulator = computed(() => user.role === 'REGULATOR')
const canAppendEvent = computed(
  () => eventOptions.value.length > 0 && batch.value && batch.value.status !== 'REJECTED'
)

const activeDeclaration = computed(() => {
  if (!batch.value) return null
  return (
    batch.value.declarations.find((item) =>
      ['DECLARED', 'INSPECTING', 'PASSED'].includes(item.status)
    ) || null
  )
})

const canSubmitDeclarationRole = computed(() => ['EXPORTER', 'REGULATOR'].includes(user.role))
const canDeclare = computed(
  () =>
    canSubmitDeclarationRole.value &&
    batch.value &&
    ['REGISTERED', 'IN_TRANSIT'].includes(batch.value.status) &&
    !activeDeclaration.value
)

const declarationBlockReason = computed(() => {
  if (!canSubmitDeclarationRole.value) return ''
  if (!batch.value) return ''
  if (!['REGISTERED', 'IN_TRANSIT'].includes(batch.value.status)) {
    return '仅「已登记 / 运输中」状态的批次可以提交报关单'
  }
  if (activeDeclaration.value) return '该批次存在进行中的报关单，请先完成查验放行'
  return ''
})

const verifyState = computed(() => {
  if (!verification.value) return { tone: 'na', label: '待核验', detail: '' }
  if (!verification.value.chainAvailable) {
    return { tone: 'fail', label: '链节点不可用', detail: '暂时无法读取链上存证，请稍后重新核验。' }
  }
  if (verification.value.allOk) {
    return { tone: 'ok', label: '存证核验通过', detail: '链下记录与链上区块哈希、签名全部一致。' }
  }
  return { tone: 'fail', label: '存证核验异常', detail: '部分记录与链上数据不一致，请检查核验明细。' }
})

async function load(silent = false) {
  if (silent) refreshing.value = true
  else loading.value = true
  error.value = ''
  try {
    const data = await api.batch(route.params.id)
    batch.value = data.batch
    verification.value = data.verification
  } catch (err) {
    error.value = err.message
    if (err.status !== 401) toast.error(err.message)
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function refreshVerification() {
  if (!batch.value) return
  try {
    const data = await api.verifyBatch(batch.value.id)
    verification.value = data
    toast.success('核验结果已刷新')
  } catch (err) {
    toast.error(err.message)
  }
}

function openEventModal() {
  const first = eventOptions.value[0]
  eventForm.eventType = first ? String(first.type) : ''
  eventForm.title = first ? first.label : ''
  eventForm.location = ''
  eventForm.remark = ''
  eventError.value = ''
  eventModalOpen.value = true
}

function onEventTypeChange() {
  const option = eventOptions.value.find((item) => String(item.type) === String(eventForm.eventType))
  if (option) eventForm.title = option.label
}

async function saveEvent() {
  eventError.value = ''
  if (eventForm.eventType === '') {
    eventError.value = '请选择事件类型'
    return
  }
  if (!eventForm.title.trim()) {
    eventError.value = '请填写事件标题'
    return
  }
  if (eventForm.title.trim().length > 64) {
    eventError.value = '事件标题不能超过 64 个字符'
    return
  }
  if (eventForm.remark.length > 500) {
    eventError.value = '备注不能超过 500 个字符'
    return
  }
  eventSaving.value = true
  try {
    await api.addBatchEvent(batch.value.id, {
      eventType: Number(eventForm.eventType),
      title: eventForm.title.trim(),
      location: eventForm.location.trim() || undefined,
      remark: eventForm.remark.trim() || undefined
    })
    toast.success('溯源事件已上链存证')
    eventModalOpen.value = false
    await load(true)
  } catch (err) {
    eventError.value = err.message
  } finally {
    eventSaving.value = false
  }
}

function openDeclarationModal() {
  declarationForm.portCode = batch.value ? batch.value.portCode : ''
  declarationForm.declaredValue = ''
  declarationForm.currency = 'CNY'
  declarationForm.clientName = user.displayName || user.username || ''
  declarationError.value = ''
  declarationModalOpen.value = true
}

async function submitDeclaration() {
  declarationError.value = ''
  if (!declarationForm.portCode.trim()) {
    declarationError.value = '请填写申报口岸代码'
    return
  }
  const value = Number(declarationForm.declaredValue)
  if (!Number.isFinite(value) || value < 0) {
    declarationError.value = '申报价值必须为非负数'
    return
  }
  if (!/^[A-Za-z]{3}$/.test(declarationForm.currency)) {
    declarationError.value = '币种必须为 3 位字母'
    return
  }
  declarationSaving.value = true
  try {
    await api.createCustoms({
      batchId: batch.value.id,
      portCode: declarationForm.portCode.trim().toUpperCase(),
      declaredValue: value,
      currency: declarationForm.currency.toUpperCase(),
      clientName: declarationForm.clientName.trim() || undefined
    })
    toast.success('报关单已提交并完成链上存证')
    declarationModalOpen.value = false
    await load(true)
  } catch (err) {
    declarationError.value = err.message
  } finally {
    declarationSaving.value = false
  }
}

function openInspection(declaration) {
  inspectionTarget.value = declaration
  inspectionForm.passed = true
  inspectionForm.note = ''
  inspectionError.value = ''
}

async function submitInspection() {
  inspectionError.value = ''
  if (inspectionForm.note.length > 500) {
    inspectionError.value = '查验备注不能超过 500 个字符'
    return
  }
  inspectionSaving.value = true
  try {
    await api.inspectCustoms(inspectionTarget.value.id, {
      passed: inspectionForm.passed,
      note: inspectionForm.note.trim()
    })
    toast.success(inspectionForm.passed ? '查验通过，结论已上链' : '查验不通过，结论已上链')
    inspectionTarget.value = null
    await load(true)
  } catch (err) {
    inspectionError.value = err.message
  } finally {
    inspectionSaving.value = false
  }
}

async function confirmRelease() {
  if (!releaseTarget.value) return
  releasing.value = true
  try {
    await api.releaseCustoms(releaseTarget.value.id)
    toast.success('通关放行完成，证书已签发上链')
    releaseTarget.value = null
    await load(true)
  } catch (err) {
    toast.error(err.message)
  } finally {
    releasing.value = false
  }
}

async function copyText(text) {
  if (!text) return
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const input = document.createElement('textarea')
      input.value = text
      input.style.position = 'fixed'
      input.style.opacity = '0'
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    toast.success('已复制到剪贴板')
  } catch (err) {
    toast.error('复制失败，请手动选择文本')
  }
}

function openPublicTrace() {
  if (!batch.value) return
  window.open(`/trace/${encodeURIComponent(batch.value.traceCode)}`, '_blank')
}

watch(
  () => route.params.id,
  () => load(),
  { immediate: true }
)
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <button class="back-link" type="button" @click="router.push('/batches')">← 返回批次列表</button>
        <h2>批次详情</h2>
        <p class="page-desc">查看批次全部流通事件、报关单证与链上存证核验结果。</p>
      </div>
      <div v-if="batch" class="page-actions">
        <button class="btn btn-outline btn-sm" type="button" :disabled="refreshing" @click="load(true)">
          {{ refreshing ? '刷新中…' : '刷新' }}
        </button>
        <button class="btn btn-outline btn-sm" type="button" @click="openPublicTrace">
          公开溯源页
        </button>
      </div>
    </header>

    <ErrorAlert v-if="error" :message="error" @retry="load()" />
    <LoadingBlock v-else-if="loading" text="正在加载批次详情…" />

    <template v-else-if="batch">
      <section class="card detail-hero">
        <div class="detail-hero-main">
          <span class="product-badge">
            <img v-if="batch.product && batch.product.imageUrl" :src="batch.product.imageUrl" :alt="batch.product.name" />
            <span v-else>{{ (batch.product && batch.product.name ? batch.product.name : '批').slice(0, 1) }}</span>
          </span>
          <div class="detail-hero-text">
            <div class="hero-title-row">
              <h2>{{ batch.batchNo }}</h2>
              <StatusPill :status="batch.status" />
            </div>
            <p>
              {{ batch.product ? batch.product.name : '未关联商品' }}
              <span v-if="batch.product && batch.product.sku"> · {{ batch.product.sku }}</span>
            </p>
            <div class="trace-code-row">
              <span class="trace-label">公众溯源码</span>
              <code>{{ batch.traceCode }}</code>
              <button class="mini-btn" type="button" @click="copyText(batch.traceCode)">复制</button>
            </div>
          </div>
        </div>
        <div class="detail-hero-actions">
          <button v-if="canAppendEvent" class="btn btn-primary" type="button" @click="openEventModal">
            + 追加溯源事件
          </button>
          <button
            v-if="canSubmitDeclarationRole"
            class="btn btn-outline"
            type="button"
            :disabled="!canDeclare"
            :title="declarationBlockReason"
            @click="openDeclarationModal"
          >
            提交报关单
          </button>
          <p v-if="declarationBlockReason" class="hint-line">{{ declarationBlockReason }}</p>
          <p v-if="eventOptions.length === 0" class="hint-line">
            当前角色仅可查看批次，业务事件的录入由出口商、物流或监管角色完成。
          </p>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">批次信息</h3>
            <p class="card-sub">基础信息与链上登记凭据</p>
          </div>
          <span class="mono small muted" :title="batch.txHash">登记 tx {{ shortHash(batch.txHash, 8) }}</span>
        </div>
        <div class="info-grid">
          <div class="info-item">
            <span>商品品类</span>
            <strong>{{ batch.product ? batch.product.category : '—' }}</strong>
          </div>
          <div class="info-item">
            <span>品牌</span>
            <strong>{{ batch.product && batch.product.brand ? batch.product.brand : '—' }}</strong>
          </div>
          <div class="info-item">
            <span>批次数量</span>
            <strong>{{ formatQuantity(batch.quantity, batch.unit) }}</strong>
          </div>
          <div class="info-item">
            <span>生产日期</span>
            <strong>{{ formatDate(batch.productionDate) }}</strong>
          </div>
          <div class="info-item">
            <span>有效期至</span>
            <strong>{{ formatDate(batch.expiryDate) }}</strong>
          </div>
          <div class="info-item">
            <span>贸易流向</span>
            <strong>{{ batch.originCountry }} → {{ batch.destCountry }}</strong>
          </div>
          <div class="info-item">
            <span>申报口岸</span>
            <strong class="mono">{{ batch.portCode }}</strong>
          </div>
          <div class="info-item">
            <span>登记人</span>
            <strong>{{ batch.createdBy ? batch.createdBy.displayName : '—' }}</strong>
          </div>
          <div class="info-item">
            <span>登记时间</span>
            <strong>{{ formatDateTime(batch.createdAt) }}</strong>
          </div>
          <div class="info-item">
            <span>上链区块</span>
            <strong>#{{ batch.blockIndex }}</strong>
          </div>
          <div class="info-item span-2">
            <span>批次交易哈希</span>
            <strong class="mono break">{{ batch.txHash || '—' }}</strong>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">存证核验</h3>
            <p class="card-sub">重算哈希、验证签名并比对链上区块</p>
          </div>
          <button class="btn btn-outline btn-sm" type="button" @click="refreshVerification">
            重新核验
          </button>
        </div>

        <div class="verify-banner" :class="`verify-${verifyState.tone}`">
          <span class="verify-icon">{{ verifyState.tone === 'ok' ? '✓' : verifyState.tone === 'fail' ? '!' : '…' }}</span>
          <div>
            <strong>{{ verifyState.label }}</strong>
            <p>{{ verifyState.detail }}</p>
          </div>
          <div v-if="verification" class="verify-metrics">
            <span>区块 {{ verification.blockCount || 0 }}</span>
            <span>链高度 {{ verification.height }}</span>
            <span>检查项 {{ verification.checks ? verification.checks.length : 0 }}</span>
          </div>
        </div>

        <div v-if="verification && verification.checks && verification.checks.length" class="check-list">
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
        <div v-else class="inline-empty">暂无核验明细</div>
      </section>

      <div class="detail-columns">
        <section class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">溯源事件时间线</h3>
              <p class="card-sub">共 {{ batch.events.length }} 条链上事件</p>
            </div>
          </div>
          <EmptyState
            v-if="batch.events.length === 0"
            title="暂无溯源事件"
            description="登记事件后，将按序号展示完整流通履历。"
          />
          <div v-else class="timeline">
            <article v-for="event in batch.events" :key="event.id" class="timeline-item">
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
                  <span>事件编号 #{{ event.seq }}</span>
                  <button
                    class="hash-link"
                    type="button"
                    :title="event.txHash"
                    @click="copyText(event.txHash)"
                  >
                    tx {{ shortHash(event.txHash, 8) }}
                  </button>
                  <span class="pill pill-ghost">区块 #{{ event.blockIndex }}</span>
                </div>
              </div>
            </article>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">报关与证书</h3>
              <p class="card-sub">共 {{ batch.declarations.length }} 张报关单</p>
            </div>
          </div>
          <EmptyState
            v-if="batch.declarations.length === 0"
            title="暂无报关单"
            description="批次进入申报环节后，报关与查验结论会展示在此。"
          />
          <div v-else class="declaration-list">
            <article v-for="declaration in batch.declarations" :key="declaration.id" class="declaration-card">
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
                  <span>口岸</span>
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

              <p v-if="declaration.inspectionNote" class="inspection-note">
                查验备注：{{ declaration.inspectionNote }}
              </p>

              <div class="declaration-hashes">
                <span class="mono" :title="declaration.declarationHash">
                  报关哈希 {{ shortHash(declaration.declarationHash, 6) }}
                </span>
                <span v-if="declaration.inspectionHash" class="mono" :title="declaration.inspectionHash">
                  查验哈希 {{ shortHash(declaration.inspectionHash, 6) }}
                </span>
              </div>

              <div v-if="declaration.certificate" class="certificate-box">
                <span class="cert-title">通关证书</span>
                <strong>{{ declaration.certificate.certNo }}</strong>
                <small>
                  签发 {{ formatDateTime(declaration.certificate.issuedAt) }} · 有效期至
                  {{ formatDate(declaration.certificate.validUntil) }}
                </small>
              </div>

              <div v-if="isRegulator" class="declaration-actions">
                <button
                  v-if="['DECLARED', 'INSPECTING'].includes(declaration.status)"
                  class="btn btn-outline btn-sm"
                  type="button"
                  @click="openInspection(declaration)"
                >
                  录入查验
                </button>
                <button
                  v-if="declaration.status === 'PASSED' && !declaration.certificate"
                  class="btn btn-primary btn-sm"
                  type="button"
                  @click="releaseTarget = declaration"
                >
                  通关放行
                </button>
                <span v-if="declaration.certificate" class="muted small">
                  {{ DECLARATION_STATUS_LABELS[declaration.status] || declaration.status }} · 已签发证书
                </span>
              </div>
            </article>
          </div>
        </section>
      </div>
    </template>

    <AppModal
      :open="eventModalOpen"
      title="追加溯源事件"
      subtitle="事件将按当前角色权限签名并上链"
      width="600px"
      @close="eventModalOpen = false"
    >
      <form class="form-grid" @submit.prevent="saveEvent">
        <div class="field span-2">
          <label>事件类型 <em>*</em></label>
          <select v-model="eventForm.eventType" class="select" @change="onEventTypeChange">
            <option value="">请选择事件类型</option>
            <option v-for="option in eventOptions" :key="option.type" :value="String(option.type)">
              {{ option.type }} · {{ option.label }}
            </option>
          </select>
        </div>
        <div class="field span-2">
          <label>事件标题 <em>*</em></label>
          <input v-model="eventForm.title" class="input" type="text" maxlength="64" placeholder="简要描述本次事件" />
        </div>
        <div class="field span-2">
          <label>发生地点</label>
          <input v-model="eventForm.location" class="input" type="text" maxlength="128" placeholder="如 海口港冷链仓库" />
        </div>
        <div class="field span-2">
          <label>备注</label>
          <textarea
            v-model="eventForm.remark"
            class="textarea"
            rows="3"
            maxlength="500"
            placeholder="补充温度、单证、交接人等信息"
          ></textarea>
        </div>
        <div v-if="eventError" class="alert alert-error span-2">
          <span class="alert-icon">!</span>
          <div class="alert-content">{{ eventError }}</div>
        </div>
      </form>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="eventModalOpen = false">取消</button>
        <button class="btn btn-primary" type="button" :disabled="eventSaving" @click="saveEvent">
          <span v-if="eventSaving" class="spinner small"></span>
          {{ eventSaving ? '上链中…' : '保存并上链' }}
        </button>
      </template>
    </AppModal>

    <AppModal
      :open="declarationModalOpen"
      title="提交报关单"
      subtitle="报关信息将签名并写入联盟链"
      width="600px"
      @close="declarationModalOpen = false"
    >
      <form class="form-grid" @submit.prevent="submitDeclaration">
        <div class="field">
          <label>申报口岸代码 <em>*</em></label>
          <input v-model="declarationForm.portCode" class="input" type="text" maxlength="16" placeholder="如 CNHKN" />
        </div>
        <div class="field">
          <label>申报价值 <em>*</em></label>
          <input v-model="declarationForm.declaredValue" class="input" type="number" min="0" step="0.01" placeholder="如 86000" />
        </div>
        <div class="field">
          <label>币种 <em>*</em></label>
          <select v-model="declarationForm.currency" class="select">
            <option v-for="currency in CURRENCY_OPTIONS" :key="currency" :value="currency">
              {{ currency }}
            </option>
          </select>
        </div>
        <div class="field">
          <label>申报客户</label>
          <input v-model="declarationForm.clientName" class="input" type="text" maxlength="128" placeholder="境外收货企业名称" />
        </div>
        <div v-if="declarationError" class="alert alert-error span-2">
          <span class="alert-icon">!</span>
          <div class="alert-content">{{ declarationError }}</div>
        </div>
      </form>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="declarationModalOpen = false">取消</button>
        <button class="btn btn-primary" type="button" :disabled="declarationSaving" @click="submitDeclaration">
          <span v-if="declarationSaving" class="spinner small"></span>
          {{ declarationSaving ? '提交中…' : '提交并上链' }}
        </button>
      </template>
    </AppModal>

    <AppModal
      :open="Boolean(inspectionTarget)"
      title="录入查验结论"
      :subtitle="inspectionTarget ? `报关单 ${inspectionTarget.declarationNo}` : ''"
      width="560px"
      @close="inspectionTarget = null"
    >
      <form class="form-grid" @submit.prevent="submitInspection">
        <div class="field span-2">
          <label>查验结果 <em>*</em></label>
          <div class="radio-group">
            <label class="radio-card" :class="{ active: inspectionForm.passed }">
              <input v-model="inspectionForm.passed" type="radio" :value="true" />
              <span>
                <strong>查验通过</strong>
                <small>单证与货物核验一致，进入放行环节</small>
              </span>
            </label>
            <label class="radio-card" :class="{ active: !inspectionForm.passed }">
              <input v-model="inspectionForm.passed" type="radio" :value="false" />
              <span>
                <strong>查验不通过</strong>
                <small>批次将被标记为查验不通过</small>
              </span>
            </label>
          </div>
        </div>
        <div class="field span-2">
          <label>查验备注</label>
          <textarea
            v-model="inspectionForm.note"
            class="textarea"
            rows="3"
            maxlength="500"
            placeholder="记录抽检结论、单证核对情况等"
          ></textarea>
        </div>
        <div v-if="inspectionError" class="alert alert-error span-2">
          <span class="alert-icon">!</span>
          <div class="alert-content">{{ inspectionError }}</div>
        </div>
      </form>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="inspectionTarget = null">取消</button>
        <button class="btn btn-primary" type="button" :disabled="inspectionSaving" @click="submitInspection">
          <span v-if="inspectionSaving" class="spinner small"></span>
          {{ inspectionSaving ? '上链中…' : '提交结论' }}
        </button>
      </template>
    </AppModal>

    <AppModal
      :open="Boolean(releaseTarget)"
      title="通关放行"
      subtitle="放行后将自动签发一年期通关证书"
      width="460px"
      @close="releaseTarget = null"
    >
      <p class="confirm-text">
        确认对报关单
        <strong>{{ releaseTarget ? releaseTarget.declarationNo : '' }}</strong>
        执行通关放行？系统将签发证书并写入联盟链。
      </p>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="releaseTarget = null">取消</button>
        <button class="btn btn-primary" type="button" :disabled="releasing" @click="confirmRelease">
          {{ releasing ? '放行中…' : '确认放行' }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
