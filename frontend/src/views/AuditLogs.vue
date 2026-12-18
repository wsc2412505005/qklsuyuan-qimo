<script setup>
import { onMounted, reactive, ref } from 'vue'
import { api } from '../api'
import {
  AUDIT_ACTION_LABELS,
  AUDIT_MODULES,
  AUDIT_MODULE_LABELS
} from '../constants'
import { formatDateTime } from '../utils'
import PaginationBar from '../components/PaginationBar.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import StatusPill from '../components/StatusPill.vue'
import PageHeader from '../components/PageHeader.vue'

const filters = reactive({ module: '', page: 1, pageSize: 15 })
const list = ref([])
const pagination = reactive({ total: 0, page: 1, pageSize: 15, totalPages: 1 })
const loading = ref(true)
const error = ref('')
const refreshedAt = ref('')

function actionLabel(action) {
  return AUDIT_ACTION_LABELS[action] || action
}

function actionTone(action) {
  if (action === 'LOGIN') return 'ok'
  if (action === 'LOGIN_FAILED' || action === 'DELETE') return 'danger'
  if (action === 'CREATE') return 'info'
  if (action === 'UPDATE') return 'warn'
  return 'neutral'
}

function moduleLabel(module) {
  return AUDIT_MODULE_LABELS[module] || module || '—'
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.audits({
      page: filters.page,
      pageSize: filters.pageSize,
      module: filters.module
    })
    list.value = data.list || []
    Object.assign(pagination, data.pagination || {})
    refreshedAt.value = formatDateTime(new Date())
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

function changePage(page) {
  filters.page = page
  load()
}

onMounted(load)
</script>

<template>
  <div class="page">
    <PageHeader title="审计日志" description="登录、账号、商品、批次与通关操作审计记录">
      <template #actions>
        <span v-if="refreshedAt" class="muted small">更新于 {{ refreshedAt }}</span>
        <button class="btn btn-outline btn-sm" type="button" :disabled="loading" @click="load">
          刷新日志
        </button>
      </template>
    </PageHeader>

    <section class="card toolbar-card">
      <form class="toolbar" @submit.prevent="search">
        <div class="search-group">
          <select v-model="filters.module" class="select" @change="search">
            <option v-for="option in AUDIT_MODULES" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
          <button class="btn btn-primary" type="submit">筛选</button>
        </div>
        <span class="muted small">共 {{ pagination.total }} 条审计记录</span>
      </form>
    </section>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在加载审计日志…" />

    <template v-else>
      <section class="card table-card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>账号</th>
                <th>动作</th>
                <th>模块</th>
                <th>详情</th>
                <th>IP 地址</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in list" :key="item.id">
                <td class="nowrap muted">{{ formatDateTime(item.createdAt) }}</td>
                <td><strong class="cell-strong">{{ item.username }}</strong></td>
                <td>
                  <StatusPill :label="actionLabel(item.action)" :tone="actionTone(item.action)" />
                </td>
                <td>{{ moduleLabel(item.module) }}</td>
                <td class="detail-cell">{{ item.detail || '—' }}</td>
                <td><span class="mono small">{{ item.ip || '—' }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="list.length === 0"
          title="暂无审计日志"
          description="系统操作发生后，将自动记录账号、动作与来源 IP。"
        />
        <PaginationBar v-if="list.length > 0" :pagination="pagination" @change="changePage" />
      </section>
    </template>
  </div>
</template>
