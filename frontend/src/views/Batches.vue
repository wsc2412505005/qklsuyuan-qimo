<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { getUser } from '../auth'
import { BATCH_STATUS_OPTIONS } from '../constants'
import { formatDate, formatDateTime, formatQuantity } from '../utils'
import { toast } from '../toast'
import AppModal from '../components/AppModal.vue'
import PaginationBar from '../components/PaginationBar.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import StatusPill from '../components/StatusPill.vue'
import PageHeader from '../components/PageHeader.vue'

const router = useRouter()
const user = getUser()
const canCreate = computed(() => ['ADMIN', 'EXPORTER'].includes(user && user.role))

const filters = reactive({ keyword: '', status: '', page: 1, pageSize: 10 })
const list = ref([])
const pagination = reactive({ total: 0, page: 1, pageSize: 10, totalPages: 1 })
const loading = ref(true)
const error = ref('')

const modalOpen = ref(false)
const saving = ref(false)
const formError = ref('')
const productLoading = ref(false)
const products = ref([])

function todayString() {
  const now = new Date()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

const form = reactive({
  productId: '',
  quantity: '',
  unit: '',
  productionDate: todayString(),
  expiryDate: '',
  originCountry: '中国',
  destCountry: '新加坡',
  portCode: 'CNHKN'
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.batches({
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

async function openCreate() {
  Object.assign(form, {
    productId: '',
    quantity: '',
    unit: '',
    productionDate: todayString(),
    expiryDate: '',
    originCountry: '中国',
    destCountry: '新加坡',
    portCode: 'CNHKN'
  })
  formError.value = ''
  modalOpen.value = true
  productLoading.value = true
  try {
    const data = await api.products({ page: 1, pageSize: 100 })
    products.value = data.list || []
  } catch (err) {
    formError.value = err.message
  } finally {
    productLoading.value = false
  }
}

function onProductChange() {
  const product = products.value.find((item) => item.id === form.productId)
  if (product && product.unit) form.unit = product.unit
}

async function save() {
  formError.value = ''
  if (!form.productId) {
    formError.value = '请选择商品'
    return
  }
  const quantity = Number(form.quantity)
  if (!Number.isFinite(quantity) || quantity <= 0) {
    formError.value = '批次数量必须大于 0'
    return
  }
  if (!form.productionDate) {
    formError.value = '请选择生产日期'
    return
  }
  if (!form.originCountry.trim() || !form.destCountry.trim() || !form.portCode.trim()) {
    formError.value = '请完整填写原产国、目的国与口岸代码'
    return
  }
  const payload = {
    productId: form.productId,
    quantity,
    unit: form.unit.trim() || undefined,
    productionDate: form.productionDate,
    expiryDate: form.expiryDate || undefined,
    originCountry: form.originCountry.trim(),
    destCountry: form.destCountry.trim(),
    portCode: form.portCode.trim().toUpperCase()
  }
  saving.value = true
  try {
    const data = await api.createBatch(payload)
    toast.success('批次已登记并完成链上存证')
    modalOpen.value = false
    filters.page = 1
    await load()
    if (data && data.batch && data.batch.id) {
      router.push(`/batches/${data.batch.id}`)
    }
  } catch (err) {
    formError.value = err.message
  } finally {
    saving.value = false
  }
}

function openPublicTrace(traceCode) {
  if (!traceCode) return
  window.open(`/trace/${encodeURIComponent(traceCode)}`, '_blank')
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="批次溯源" description="登记跨境商品批次，追溯从生产到签收的链上履历">
      <template #actions>
        <button v-if="canCreate" class="btn btn-primary" type="button" @click="openCreate">
          + 登记批次
        </button>
      </template>
    </PageHeader>

    <section class="card toolbar-card">
      <form class="toolbar" @submit.prevent="search">
        <div class="search-group">
          <input
            v-model="filters.keyword"
            class="input"
            type="search"
            placeholder="搜索批次号 / 溯源码 / 商品名称"
          />
          <select v-model="filters.status" class="select" @change="search">
            <option value="">全部状态</option>
            <option v-for="option in BATCH_STATUS_OPTIONS" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <button class="btn btn-primary" type="submit">搜索</button>
          <button class="btn btn-ghost" type="button" @click="resetFilters">重置</button>
        </div>
        <span class="muted small">共 {{ pagination.total }} 个批次</span>
      </form>
    </section>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在加载批次数据…" />

    <template v-else>
      <section class="card table-card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>批次 / 溯源码</th>
                <th>商品</th>
                <th>状态</th>
                <th>数量</th>
                <th>流向</th>
                <th>口岸</th>
                <th>存证</th>
                <th>登记时间</th>
                <th class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in list" :key="item.id">
                <td>
                  <div class="stack">
                    <strong class="cell-strong">{{ item.batchNo }}</strong>
                    <small class="mono cell-muted">{{ item.traceCode }}</small>
                  </div>
                </td>
                <td>
                  <div class="stack">
                    <span>{{ item.product ? item.product.name : '—' }}</span>
                    <small class="mono cell-muted">{{ item.product ? item.product.sku : '' }}</small>
                  </div>
                </td>
                <td><StatusPill :status="item.status" /></td>
                <td class="nowrap">{{ formatQuantity(item.quantity, item.unit) }}</td>
                <td class="nowrap">{{ item.originCountry }} → {{ item.destCountry }}</td>
                <td><span class="mono">{{ item.portCode }}</span></td>
                <td class="nowrap">
                  <span class="count-chip">{{ item.eventCount }} 事件</span>
                  <span class="count-chip">{{ item.declarationCount }} 报关</span>
                </td>
                <td class="nowrap muted">{{ formatDateTime(item.createdAt) }}</td>
                <td class="text-right">
                  <div class="cell-actions">
                    <button class="link-btn" type="button" @click="router.push(`/batches/${item.id}`)">
                      详情
                    </button>
                    <button class="link-btn" type="button" @click="openPublicTrace(item.traceCode)">
                      溯源
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="list.length === 0"
          title="暂无批次记录"
          :description="filters.keyword || filters.status ? '没有找到匹配的批次，请调整筛选条件。' : '登记首个跨境商品批次，开启链上溯源。'"
          :action-text="canCreate ? '登记批次' : ''"
          @action="openCreate"
        />
        <PaginationBar v-if="list.length > 0" :pagination="pagination" @change="changePage" />
      </section>
    </template>

    <AppModal
      :open="modalOpen"
      title="登记批次"
      subtitle="提交后批次信息将签名并写入联盟链"
      width="700px"
      @close="modalOpen = false"
    >
      <form class="form-grid" @submit.prevent="save">
        <div class="field span-2">
          <label>选择商品 <em>*</em></label>
          <select v-model="form.productId" class="select" :disabled="productLoading" @change="onProductChange">
            <option value="">{{ productLoading ? '商品加载中…' : '请选择商品' }}</option>
            <option v-for="product in products" :key="product.id" :value="product.id">
              {{ product.name }} · {{ product.sku }}
            </option>
          </select>
          <small v-if="!productLoading && products.length === 0" class="field-help warn">
            暂无可选商品，请先在「商品管理」中新增商品。
          </small>
        </div>
        <div class="field">
          <label>批次数量 <em>*</em></label>
          <input v-model="form.quantity" class="input" type="number" min="1" step="1" placeholder="如 120" />
        </div>
        <div class="field">
          <label>计量单位</label>
          <input v-model="form.unit" class="input" type="text" maxlength="20" placeholder="如 箱" />
        </div>
        <div class="field">
          <label>生产日期 <em>*</em></label>
          <input v-model="form.productionDate" class="input" type="date" />
        </div>
        <div class="field">
          <label>有效期至</label>
          <input v-model="form.expiryDate" class="input" type="date" />
        </div>
        <div class="field">
          <label>原产国 <em>*</em></label>
          <input v-model="form.originCountry" class="input" type="text" maxlength="64" placeholder="如 中国" />
        </div>
        <div class="field">
          <label>目的国 <em>*</em></label>
          <input v-model="form.destCountry" class="input" type="text" maxlength="64" placeholder="如 新加坡" />
        </div>
        <div class="field">
          <label>口岸代码 <em>*</em></label>
          <input v-model="form.portCode" class="input" type="text" maxlength="16" placeholder="如 CNHKN" />
        </div>
        <div v-if="formError" class="alert alert-error span-2">
          <span class="alert-icon">!</span>
          <div class="alert-content">{{ formError }}</div>
        </div>
      </form>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="modalOpen = false">取消</button>
        <button class="btn btn-primary" type="button" :disabled="saving" @click="save">
          <span v-if="saving" class="spinner small"></span>
          {{ saving ? '登记中…' : '登记并上链' }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
