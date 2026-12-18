<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '../api'
import { getUser } from '../auth'
import { formatDateTime } from '../utils'
import { toast } from '../toast'
import AppModal from '../components/AppModal.vue'
import PaginationBar from '../components/PaginationBar.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import PageHeader from '../components/PageHeader.vue'

const user = getUser()
const canWrite = computed(() => ['ADMIN', 'EXPORTER'].includes(user && user.role))

const filters = reactive({ keyword: '', page: 1, pageSize: 10 })
const list = ref([])
const pagination = reactive({ total: 0, page: 1, pageSize: 10, totalPages: 1 })
const loading = ref(true)
const error = ref('')

const modalOpen = ref(false)
const editing = ref(null)
const saving = ref(false)
const formError = ref('')
const form = reactive({
  sku: '',
  name: '',
  category: '',
  brand: '',
  origin: '',
  spec: '',
  unit: '件',
  imageUrl: '',
  description: ''
})

const deleteTarget = ref(null)
const deleting = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.products({
      page: filters.page,
      pageSize: filters.pageSize,
      keyword: filters.keyword.trim()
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
  filters.page = 1
  load()
}

function changePage(page) {
  filters.page = page
  load()
}

function resetForm() {
  Object.assign(form, {
    sku: '',
    name: '',
    category: '',
    brand: '',
    origin: '',
    spec: '',
    unit: '件',
    imageUrl: '',
    description: ''
  })
  formError.value = ''
}

function openCreate() {
  editing.value = null
  resetForm()
  modalOpen.value = true
}

function openEdit(product) {
  editing.value = product
  resetForm()
  Object.assign(form, {
    sku: product.sku || '',
    name: product.name || '',
    category: product.category || '',
    brand: product.brand || '',
    origin: product.origin || '',
    spec: product.spec || '',
    unit: product.unit || '件',
    imageUrl: product.imageUrl || '',
    description: product.description || ''
  })
  modalOpen.value = true
}

async function save() {
  formError.value = ''
  if (!form.sku.trim() || form.sku.trim().length < 2) {
    formError.value = 'SKU 至少 2 个字符'
    return
  }
  if (!form.name.trim()) {
    formError.value = '请填写商品名称'
    return
  }
  if (!form.category.trim()) {
    formError.value = '请填写商品品类'
    return
  }
  if (!form.origin.trim()) {
    formError.value = '请填写商品原产地'
    return
  }
  const payload = {
    sku: form.sku.trim(),
    name: form.name.trim(),
    category: form.category.trim(),
    brand: form.brand.trim() || null,
    origin: form.origin.trim(),
    spec: form.spec.trim() || null,
    unit: form.unit.trim() || '件',
    imageUrl: form.imageUrl.trim() || null,
    description: form.description.trim() || null
  }
  saving.value = true
  try {
    if (editing.value) {
      await api.updateProduct(editing.value.id, payload)
      toast.success('商品信息已更新')
    } else {
      await api.createProduct(payload)
      toast.success('商品创建成功')
      filters.page = 1
    }
    modalOpen.value = false
    await load()
  } catch (err) {
    formError.value = err.message
  } finally {
    saving.value = false
  }
}

function askDelete(product) {
  deleteTarget.value = product
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  deleting.value = true
  try {
    await api.deleteProduct(deleteTarget.value.id)
    toast.success('商品已删除')
    deleteTarget.value = null
    if (list.value.length === 1 && filters.page > 1) filters.page -= 1
    await load()
  } catch (err) {
    toast.error(err.message)
  } finally {
    deleting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="商品管理" description="维护跨境商品档案，作为批次登记与链上存证的基础数据">
      <template #actions>
        <button v-if="canWrite" class="btn btn-primary" type="button" @click="openCreate">
          + 新增商品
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
            placeholder="搜索商品名称 / SKU / 品类"
          />
          <button class="btn btn-primary" type="submit">搜索</button>
          <button class="btn btn-ghost" type="button" @click="resetFilters">重置</button>
        </div>
        <span class="muted small">共 {{ pagination.total }} 个商品档案</span>
      </form>
    </section>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在加载商品数据…" />

    <template v-else>
      <section class="card table-card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>商品</th>
                <th>SKU</th>
                <th>品类 / 品牌</th>
                <th>原产地</th>
                <th>规格 / 单位</th>
                <th>更新时间</th>
                <th class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in list" :key="item.id">
                <td>
                  <div class="entity-cell">
                    <span class="thumb">
                      <img v-if="item.imageUrl" :src="item.imageUrl" :alt="item.name" />
                      <span v-else>{{ (item.name || '商').slice(0, 1) }}</span>
                    </span>
                    <div>
                      <strong class="cell-strong">{{ item.name }}</strong>
                      <small class="cell-muted">{{ item.description || '暂无描述' }}</small>
                    </div>
                  </div>
                </td>
                <td><span class="mono">{{ item.sku }}</span></td>
                <td>
                  <div class="stack">
                    <span>{{ item.category }}</span>
                    <small class="cell-muted">{{ item.brand || '—' }}</small>
                  </div>
                </td>
                <td>{{ item.origin }}</td>
                <td>{{ item.spec || '—' }} / {{ item.unit || '件' }}</td>
                <td class="nowrap muted">{{ formatDateTime(item.updatedAt || item.createdAt) }}</td>
                <td class="text-right">
                  <div v-if="canWrite" class="cell-actions">
                    <button class="link-btn" type="button" @click="openEdit(item)">编辑</button>
                    <button class="link-btn danger" type="button" @click="askDelete(item)">删除</button>
                  </div>
                  <span v-else class="muted small">只读</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="list.length === 0"
          title="暂无商品档案"
          :description="filters.keyword ? '没有找到匹配的商品，换个关键词试试。' : '请先创建商品，再登记溯源批次。'"
          :action-text="canWrite ? '新增商品' : ''"
          @action="openCreate"
        />
        <PaginationBar v-if="list.length > 0" :pagination="pagination" @change="changePage" />
      </section>
    </template>

    <AppModal
      :open="modalOpen"
      :title="editing ? '编辑商品' : '新增商品'"
      subtitle="商品基础信息将写入批次登记存证"
      width="640px"
      @close="modalOpen = false"
    >
      <form class="form-grid" @submit.prevent="save">
        <div class="field">
          <label>SKU <em>*</em></label>
          <input
            v-model="form.sku"
            class="input"
            type="text"
            maxlength="64"
            placeholder="如 SKU-001"
            :disabled="Boolean(editing)"
          />
          <small v-if="editing" class="field-help">SKU 创建后不可修改</small>
        </div>
        <div class="field">
          <label>商品名称 <em>*</em></label>
          <input v-model="form.name" class="input" type="text" maxlength="128" placeholder="如 海南金钻凤梨" />
        </div>
        <div class="field">
          <label>品类 <em>*</em></label>
          <input v-model="form.category" class="input" type="text" maxlength="64" placeholder="如 热带水果" />
        </div>
        <div class="field">
          <label>品牌</label>
          <input v-model="form.brand" class="input" type="text" maxlength="128" placeholder="如 琼海优选" />
        </div>
        <div class="field">
          <label>原产地 <em>*</em></label>
          <input v-model="form.origin" class="input" type="text" maxlength="128" placeholder="如 海南省琼海市" />
        </div>
        <div class="field">
          <label>规格</label>
          <input v-model="form.spec" class="input" type="text" maxlength="128" placeholder="如 5kg/箱" />
        </div>
        <div class="field">
          <label>计量单位</label>
          <input v-model="form.unit" class="input" type="text" maxlength="20" placeholder="如 箱" />
        </div>
        <div class="field">
          <label>图片地址</label>
          <input v-model="form.imageUrl" class="input" type="url" maxlength="512" placeholder="https://…" />
        </div>
        <div class="field span-2">
          <label>商品描述</label>
          <textarea
            v-model="form.description"
            class="textarea"
            rows="3"
            maxlength="1000"
            placeholder="补充商品特点、冷链要求等信息"
          ></textarea>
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
          {{ saving ? '保存中…' : '保存商品' }}
        </button>
      </template>
    </AppModal>

    <AppModal
      :open="Boolean(deleteTarget)"
      title="删除商品"
      subtitle="删除后不可恢复"
      width="440px"
      @close="deleteTarget = null"
    >
      <p class="confirm-text">
        确定要删除商品
        <strong>{{ deleteTarget ? deleteTarget.name : '' }}</strong>
        吗？已登记批次的商品将无法删除。
      </p>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="deleteTarget = null">取消</button>
        <button class="btn btn-danger" type="button" :disabled="deleting" @click="confirmDelete">
          {{ deleting ? '删除中…' : '确认删除' }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
