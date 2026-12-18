<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { api } from '../api'
import { getUser } from '../auth'
import { ROLE_LABELS, ROLE_OPTIONS } from '../constants'
import { formatDateTime } from '../utils'
import { toast } from '../toast'
import AppModal from '../components/AppModal.vue'
import PaginationBar from '../components/PaginationBar.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingBlock from '../components/LoadingBlock.vue'
import ErrorAlert from '../components/ErrorAlert.vue'
import StatusPill from '../components/StatusPill.vue'
import PageHeader from '../components/PageHeader.vue'

const currentUser = getUser() || {}

const filters = reactive({ keyword: '', page: 1, pageSize: 10 })
const list = ref([])
const pagination = reactive({ total: 0, page: 1, pageSize: 10, totalPages: 1 })
const loading = ref(true)
const error = ref('')
const parties = ref([])

const createOpen = ref(false)
const creating = ref(false)
const createError = ref('')
const createForm = reactive({
  username: '',
  password: '',
  displayName: '',
  role: 'EXPORTER',
  partyId: ''
})

const statusTarget = ref(null)
const statusSaving = ref(false)

const passwordTarget = ref(null)
const passwordSaving = ref(false)
const passwordError = ref('')
const passwordForm = reactive({ password: '', confirm: '' })

const partyMap = computed(() =>
  Object.fromEntries(parties.value.map((item) => [item.id, item]))
)

const roleOptions = ROLE_OPTIONS

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api.users({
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

async function loadParties() {
  try {
    parties.value = await api.parties()
  } catch (err) {
    parties.value = []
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

function roleLabel(role) {
  return ROLE_LABELS[role] || role
}

function partyLabel(partyId) {
  const party = partyMap.value[partyId]
  return party ? party.name : partyId ? partyId : '—'
}

function openCreate() {
  Object.assign(createForm, {
    username: '',
    password: '',
    displayName: '',
    role: 'EXPORTER',
    partyId: ''
  })
  createError.value = ''
  onRoleChange()
  createOpen.value = true
}

function onRoleChange() {
  if (createForm.role === 'ADMIN') {
    createForm.partyId = ''
    return
  }
  const party = parties.value.find((item) => item.role === createForm.role)
  createForm.partyId = party ? party.id : ''
}

async function submitCreate() {
  createError.value = ''
  if (createForm.username.trim().length < 3 || createForm.username.trim().length > 32) {
    createError.value = '账号长度需在 3~32 个字符之间'
    return
  }
  if (createForm.password.length < 6) {
    createError.value = '密码至少 6 位'
    return
  }
  if (!createForm.displayName.trim()) {
    createError.value = '请填写姓名'
    return
  }
  creating.value = true
  try {
    await api.createUser({
      username: createForm.username.trim(),
      password: createForm.password,
      displayName: createForm.displayName.trim(),
      role: createForm.role,
      partyId: createForm.partyId || null
    })
    toast.success('账号创建成功')
    createOpen.value = false
    filters.page = 1
    await load()
  } catch (err) {
    createError.value = err.message
  } finally {
    creating.value = false
  }
}

function askToggleStatus(user) {
  statusTarget.value = user
}

async function confirmToggleStatus() {
  if (!statusTarget.value) return
  const target = statusTarget.value
  const nextStatus = target.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  statusSaving.value = true
  try {
    await api.updateUser(target.id, { status: nextStatus })
    toast.success(nextStatus === 'ACTIVE' ? '账号已启用' : '账号已禁用')
    statusTarget.value = null
    await load()
  } catch (err) {
    toast.error(err.message)
  } finally {
    statusSaving.value = false
  }
}

function openPasswordModal(user) {
  passwordTarget.value = user
  passwordForm.password = ''
  passwordForm.confirm = ''
  passwordError.value = ''
}

async function submitPassword() {
  passwordError.value = ''
  if (passwordForm.password.length < 6) {
    passwordError.value = '新密码至少 6 位'
    return
  }
  if (passwordForm.password !== passwordForm.confirm) {
    passwordError.value = '两次输入的密码不一致'
    return
  }
  passwordSaving.value = true
  try {
    await api.updateUser(passwordTarget.value.id, { password: passwordForm.password })
    toast.success('密码已重置')
    passwordTarget.value = null
  } catch (err) {
    passwordError.value = err.message
  } finally {
    passwordSaving.value = false
  }
}

onMounted(() => {
  load()
  loadParties()
})
</script>

<template>
  <div class="page">
    <PageHeader title="账号管理" description="联盟内业务账号、角色权限与启用状态">
      <template #actions>
        <button class="btn btn-primary" type="button" @click="openCreate">+ 新增账号</button>
      </template>
    </PageHeader>

    <section class="card toolbar-card">
      <form class="toolbar" @submit.prevent="search">
        <div class="search-group">
          <input v-model="filters.keyword" class="input" type="search" placeholder="搜索登录账号" />
          <button class="btn btn-primary" type="submit">搜索</button>
          <button class="btn btn-ghost" type="button" @click="resetFilters">重置</button>
        </div>
        <span class="muted small">共 {{ pagination.total }} 个账号</span>
      </form>
    </section>

    <ErrorAlert v-if="error" :message="error" @retry="load" />
    <LoadingBlock v-else-if="loading" text="正在加载账号列表…" />

    <template v-else>
      <section class="card table-card">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>登录账号</th>
                <th>姓名</th>
                <th>角色</th>
                <th>所属业务方</th>
                <th>状态</th>
                <th>创建时间</th>
                <th class="text-right">操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in list" :key="item.id">
                <td>
                  <div class="entity-cell">
                    <span class="avatar small">{{ (item.displayName || item.username || '用').slice(0, 1) }}</span>
                    <div>
                      <strong class="cell-strong">{{ item.username }}</strong>
                      <small v-if="item.id === currentUser.id" class="cell-muted">当前登录账号</small>
                    </div>
                  </div>
                </td>
                <td>{{ item.displayName }}</td>
                <td><span class="pill pill-role">{{ roleLabel(item.role) }}</span></td>
                <td>{{ partyLabel(item.partyId) }}</td>
                <td>
                  <StatusPill
                    :label="item.status === 'ACTIVE' ? '已启用' : '已禁用'"
                    :tone="item.status === 'ACTIVE' ? 'ok' : 'danger'"
                  />
                </td>
                <td class="nowrap muted">{{ formatDateTime(item.createdAt) }}</td>
                <td class="text-right">
                  <div class="cell-actions">
                    <button
                      class="link-btn"
                      type="button"
                      :disabled="item.id === currentUser.id"
                      :title="item.id === currentUser.id ? '不能禁用当前登录账号' : ''"
                      @click="askToggleStatus(item)"
                    >
                      {{ item.status === 'ACTIVE' ? '禁用' : '启用' }}
                    </button>
                    <button class="link-btn" type="button" @click="openPasswordModal(item)">
                      重置密码
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState
          v-if="list.length === 0"
          title="暂无账号"
          :description="filters.keyword ? '没有找到匹配的账号。' : '创建业务账号以接入联盟链工作台。'"
          action-text="新增账号"
          @action="openCreate"
        />
        <PaginationBar v-if="list.length > 0" :pagination="pagination" @change="changePage" />
      </section>
    </template>

    <AppModal
      :open="createOpen"
      title="新增账号"
      subtitle="为联盟成员分配登录账号与业务角色"
      width="620px"
      @close="createOpen = false"
    >
      <form class="form-grid" @submit.prevent="submitCreate">
        <div class="field">
          <label>登录账号 <em>*</em></label>
          <input
            v-model="createForm.username"
            class="input"
            type="text"
            maxlength="32"
            autocomplete="off"
            placeholder="3~32 个字符"
          />
        </div>
        <div class="field">
          <label>初始密码 <em>*</em></label>
          <input
            v-model="createForm.password"
            class="input"
            type="password"
            maxlength="64"
            autocomplete="new-password"
            placeholder="至少 6 位"
          />
        </div>
        <div class="field">
          <label>姓名 <em>*</em></label>
          <input v-model="createForm.displayName" class="input" type="text" maxlength="64" placeholder="如 出口商二组" />
        </div>
        <div class="field">
          <label>角色 <em>*</em></label>
          <select v-model="createForm.role" class="select" @change="onRoleChange">
            <option v-for="option in roleOptions" :key="option.code" :value="option.code">
              {{ option.label }}
            </option>
          </select>
        </div>
        <div class="field span-2">
          <label>所属业务方</label>
          <select v-model="createForm.partyId" class="select" :disabled="createForm.role === 'ADMIN'">
            <option value="">不绑定业务方</option>
            <option v-for="party in parties" :key="party.id" :value="party.id">
              {{ party.name }} · {{ party.partyCode }}
            </option>
          </select>
          <small class="field-help">
            管理员账号无需绑定业务方；业务角色建议绑定对应联盟节点业务方。
          </small>
        </div>
        <div v-if="createError" class="alert alert-error span-2">
          <span class="alert-icon">!</span>
          <div class="alert-content">{{ createError }}</div>
        </div>
      </form>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="createOpen = false">取消</button>
        <button class="btn btn-primary" type="button" :disabled="creating" @click="submitCreate">
          <span v-if="creating" class="spinner small"></span>
          {{ creating ? '创建中…' : '创建账号' }}
        </button>
      </template>
    </AppModal>

    <AppModal
      :open="Boolean(statusTarget)"
      :title="statusTarget && statusTarget.status === 'ACTIVE' ? '禁用账号' : '启用账号'"
      width="460px"
      @close="statusTarget = null"
    >
      <p class="confirm-text">
        确定要
        <strong>{{ statusTarget && statusTarget.status === 'ACTIVE' ? '禁用' : '启用' }}</strong>
        账号
        <strong>{{ statusTarget ? statusTarget.username : '' }}</strong>
        吗？
        <template v-if="statusTarget && statusTarget.status === 'ACTIVE'">
          禁用后该账号将无法登录系统。
        </template>
      </p>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="statusTarget = null">取消</button>
        <button class="btn btn-danger" type="button" :disabled="statusSaving" @click="confirmToggleStatus">
          {{ statusSaving ? '处理中…' : '确认' }}
        </button>
      </template>
    </AppModal>

    <AppModal
      :open="Boolean(passwordTarget)"
      title="重置密码"
      :subtitle="passwordTarget ? `账号 ${passwordTarget.username}` : ''"
      width="480px"
      @close="passwordTarget = null"
    >
      <form class="form-grid" @submit.prevent="submitPassword">
        <div class="field span-2">
          <label>新密码 <em>*</em></label>
          <input
            v-model="passwordForm.password"
            class="input"
            type="password"
            maxlength="64"
            autocomplete="new-password"
            placeholder="至少 6 位"
          />
        </div>
        <div class="field span-2">
          <label>确认新密码 <em>*</em></label>
          <input
            v-model="passwordForm.confirm"
            class="input"
            type="password"
            maxlength="64"
            autocomplete="new-password"
            placeholder="再次输入新密码"
          />
        </div>
        <div v-if="passwordError" class="alert alert-error span-2">
          <span class="alert-icon">!</span>
          <div class="alert-content">{{ passwordError }}</div>
        </div>
      </form>
      <template #footer>
        <button class="btn btn-ghost" type="button" @click="passwordTarget = null">取消</button>
        <button class="btn btn-primary" type="button" :disabled="passwordSaving" @click="submitPassword">
          {{ passwordSaving ? '重置中…' : '确认重置' }}
        </button>
      </template>
    </AppModal>
  </div>
</template>
