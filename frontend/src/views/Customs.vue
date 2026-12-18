<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { getUser } from '../auth'
import { DECLARATION_STATUS_OPTIONS } from '../constants'
import { formatAmount, formatDateTime, formatDate, shortHash } from '../utils'
import { toast } from '../toast'
import AppModal from '../components/AppModal.vue'
import PaginationBar from '../components/PaginationBar.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import StatusPill from '../components/StatusPill.vue'
import PageHeader from '../components/PageHeader.vue'

const router = useRouter()
const user = getUser() || {}
const isRegulator = computed(() => user.role === 'REGULATOR')

const filters = reactive({ keyword: '', status: '', page: 1, pageSize: 10 })
const list = ref([])
const pagination = reactive({ total: 0, page: 1, pageSize: 10, totalPages: 1 })
const loading = ref(true)
const error = ref('')

const detailOpen = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const detail = ref(null)

const inspectionTarget = ref(null)
const inspectionSaving = ref(false)
const inspectionError = ref('')
const inspectionForm = reactive({ passed: true, note: '' })

const releaseTarget = ref(null)
const releasing = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.customsList({
      page: filters.page,
      pageSize: filters.pageSize,
      keyword: filters.keyword.trim(),
      status: filters.status
    })
    list.value = data.list || []
    Object.assign(pagination, data.pagination || {})
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

function search() {
  filters.page = 1
  load()
}

function resetFilters() {
  filters.keyword = ''
  filters.status = ''
  filters.page = 1
  load()
}

function changePage(page) {
  filters.page = page
  load()
}

async function loadDetail(id) {
  detailLoading.value = true
  detailError.value = ''
  try {
    detail.value = await api.customsDetail(id)
  } catch (err) {
    detailError.value = err.message
  } finally {
    detailLoading.value = false
  }
}

async function openDetail(row) {
  detailOpen.value = true
  detail.value = row
  await loadDetail(row.id)
}

function closeDetail() {
  detailOpen.value = false
  detail.value = null
  detailError.value = ''
}

function openInspection(row) {
  inspectionTarget.value = row
  inspectionForm.passed = true
  inspectionForm.note = ''
  inspectionError.value = ''
}

async function refreshAfterAction() {
  await load()
  if (detailOpen.value && detail.value) await loadDetail(detail.value.id)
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
    await refreshAfterAction()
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
    await refreshAfterAction()
  } catch (err) {
    toast.error(err.message)
  } finally {
    releasing.value = false
  }
}

function goBatch(batchId) {
  closeDetail()
  if (batchId) router.push(`/batches/${batchId}`)
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="通关监管" description="报关申报、查验结论、通关放行与证书签发" />

    <section class="card toolbar-card">
      <form class="toolbar" @submit.prevent="search">
        <div class="search-group">
          <input
            v-model="filters.keyword"
            class="input"
            type="search"
            placeholder="搜索报关单号 / 批次号 / 商品名称"
          />
          <select v-model="filters.status" class="select" @change="search">
            <option value="">全部状态</option>
            <option
              v-for="option in DECLARATION_STATUS_OPTIONS"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
          <button class="btn btn-primary" type="submit">搜索</button>
          <button class="btn btn-ghost" type="button" @click="resetFilters">重置</button>
        </div>
        <span class="muted small">共 {{ pagination.total }} 张报关单</span>
      </form>
    </section>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在加载报关单…" />

    <template v-else>
      <section class="card table-card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>报关单号</th>
                <th>批次 / 商品</th>
                <th>申报客户</th>
                <th>口岸</th>
                <th>申报价值</th>
                <th>状态</th>
                <th>证书</th>
                <th>申报时间</th>
                <th class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in list" :key="item.id">
                <td>
                  <div class="stack">
                    <strong class="cell-strong">{{ item.declarationNo }}</strong>
                    <small class="mono cell-muted">{{ shortHash(item.declarationHash, 6) }}</small>
                  </div>
                </td>
                <td>
                  <div class="stack">
                    <span>{{ item.batch ? item.batch.batchNo : '—' }}</span>
                    <small class="cell-muted">{{ item.batch && item.batch.product ? item.batch.product.name : '' }}</small>
                  </div>
                </td>
                <td>{{ item.clientName || '—' }}</td>
                <td><span class="mono">{{ item.portCode }}</span></td>
                <td class="nowrap">{{ formatAmount(item.declaredValue, item.currency) }}</td>
                <td><StatusPill kind="declaration" :status="item.status" /></td>
                <td>
                  <span v-if="item.certificate" class="mono small">{{ item.certificate.certNo }}</span>
                  <span v-else class="muted small">未签发</span>
                </td>
                <td class="nowrap muted">{{ formatDateTime(item.createdAt) }}</td>
                <td class="text-right">
                  <div class="cell-actions">
                    <button class="link-btn" type="button" @click="openDetail(item)">详情</button>
                    <button
                      v-if="isRegulator && ['DECLARED', 'INSPECTING'].includes(item.status)"
                      class="link-btn"
                      type="button"
                      @click="openInspection(item)"
                    >
                      查验
                    </button>
                    <button
                      v-if="isRegulator && item.status === 'PASSED' && !item.certificate"
                      class="link-btn"
                      type="button"
                      @click="releaseTarget = item"
                    >
                      放行
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="list.length === 0"
          title="暂无报关单"
          :description="filters.keyword || filters.status ? '没有找到匹配的报关单，请调整筛选条件。' : '出口商提交报关后，货单会出现在这里。'"
        />
        <PaginationBar v-if="list.length > 0" :pagination="pagination" @change="changePage" />
      </section>
    </template>

    <AppModal
      :open="detailOpen"
      title="报关单详情"
      subtitle="申报、查验与放行的完整存证信息"
      width="760px"
      @close="closeDetail"
    >
      <LoadingBlock v-if="detailLoading" text="正在加载报关单详情…" />
      <ErrorAlert v-else-if="detailError" :message="detailError" @retry="loadDetail(detail.id)" />
      <template v-else-if="detail">
        <div class="detail-head-line">
          <div>
            <h3>{{ detail.declarationNo }}</h3>
            <p class="muted small">申报时间 {{ formatDateTime(detail.createdAt) }}</p>
          </div>
          <StatusPill kind="declaration" :status="detail.status" />
        </div>

        <div class="info-grid compact">
          <div class="info-item">
            <span>关联批次</span>
            <strong>
              <button class="link-btn" type="button" @click="goBatch(detail.batch && detail.batch.id)">
                {{ detail.batch ? detail.batch.batchNo : '—' }}
              </button>
            </strong>
          </div>
          <div class="info-item">
            <span>商品名称</span>
            <strong>{{ detail.batch && detail.batch.product ? detail.batch.product.name : '—' }}</strong>
          </div>
          <div class="info-item">
            <span>申报客户</span>
            <strong>{{ detail.clientName || '—' }}</strong>
          </div>
          <div class="info-item">
            <span>申报口岸</span>
            <strong class="mono">{{ detail.portCode }}</strong>
          </div>
          <div class="info-item">
            <span>申报价值</span>
            <strong>{{ formatAmount(detail.declaredValue, detail.currency) }}</strong>
          </div>
          <div class="info-item">
            <span>查验结论</span>
            <strong :class="detail.inspectionResult === 'PASS' ? 'text-ok' : detail.inspectionResult === 'FAIL' ? 'text-danger' : 'muted'">
              {{
                detail.inspectionResult === 'PASS'
                  ? '查验合格'
                  : detail.inspectionResult === 'FAIL'
                    ? '查验不合格'
                    : '待查验'
              }}
            </strong>
          </div>
          <div class="info-item span-2">
            <span>报关哈希</span>
            <strong class="mono break">{{ detail.declarationHash || '—' }}</strong>
          </div>
          <div v-if="detail.inspectionHash" class="info-item span-2">
            <span>查验哈希</span>
            <strong class="mono break">{{ detail.inspectionHash }}</strong>
          </div>
          <div v-if="detail.inspectionNote" class="info-item span-2">
            <span>查验备注</span>
            <strong>{{ detail.inspectionNote }}</strong>
          </div>
        </div>

        <div v-if="detail.certificate" class="certificate-box wide">
          <span class="cert-title">通关证书</span>
          <strong>{{ detail.certificate.certNo }}</strong>
          <small>
            签发方 {{ detail.certificate.issuedBy || '海关监管' }} · 签发时间
            {{ formatDateTime(detail.certificate.issuedAt) }} · 有效期至
            {{ formatDate(detail.certificate.validUntil) }}
          </small>
          <small class="mono break">证书哈希 {{ detail.certificate.certHash || '—' }}</small>
        </div>

        <div v-if="isRegulator" class="modal-inline-actions">
          <button
            v-if="['DECLARED', 'INSPECTING'].includes(detail.status)"
            class="btn btn-outline btn-sm"
            type="button"
            @click="openInspection(detail)"
          >
            录入查验结论
          </button>
          <button
            v-if="detail.status === 'PASSED' && !detail.certificate"
            class="btn btn-primary btn-sm"
            type="button"
            @click="releaseTarget = detail"
          >
            通关放行
          </button>
        </div>
      </template>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="closeDetail">关闭</button>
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
                <small>报关单与批次将被标记为查验不通过</small>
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
