<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { clearAuth, getToken, getUser, setAuth } from '../auth'
import { ROLE_LABELS } from '../constants'
import { toast } from '../toast'

const route = useRoute()
const router = useRouter()

const user = ref(getUser())
const sidebarOpen = ref(false)

const menu = [
  {
    key: 'dashboard',
    path: '/dashboard',
    label: '数据看板',
    icon: 'M3 3h8v10H3V3zm10 0h8v6h-8V3zM3 15h8v6H3v-6zm10-4h8v10h-8V11z'
  },
  {
    key: 'products',
    path: '/products',
    label: '商品管理',
    icon: 'M12 2l9 5-9 5-9-5 9-5zm-9 8l9 5 9-5v6l-9 5-9-5v-6z'
  },
  {
    key: 'batches',
    path: '/batches',
    label: '批次溯源',
    icon: 'M4 5h16v4H4V5zm0 6h16v8H4v-8zm3 3h5v2H7v-2z'
  },
  {
    key: 'customs',
    path: '/customs',
    label: '通关监管',
    icon: 'M12 2l8 4v6c0 5-3.6 9-8 10-4.4-1-8-5-8-10V6l8-4z'
  },
  {
    key: 'nodes',
    path: '/nodes',
    label: '联盟节点',
    icon: 'M4 4h6v6H4V4zm10 0h6v6h-6V4zM4 14h6v6H4v-6zm10 0h6v6h-6v-6z'
  },
  {
    key: 'explorer',
    path: '/explorer',
    label: '链上浏览器',
    icon: 'M4 4h16v4H4V4zm0 6h16v4H4v-4zm0 6h16v4H4v-4z'
  },
  {
    key: 'users',
    path: '/users',
    label: '账号管理',
    roles: ['ADMIN'],
    icon: 'M9 11a4 4 0 100-8 4 4 0 000 8zm7 0a3 3 0 100-6 3 3 0 000 6zM2 21a7 7 0 0114 0H2zm14.5 0a6 6 0 00-2.2-4.6A5 5 0 0122 21h-5.5z'
  },
  {
    key: 'audits',
    path: '/audits',
    label: '审计日志',
    roles: ['ADMIN', 'REGULATOR'],
    icon: 'M6 2h9l5 5v15H6V2zm8 1v5h5M9 12h6v2H9v-2zm0 4h6v2H9v-2z'
  }
]

const visibleMenu = computed(() => {
  const role = user.value ? user.value.role : ''
  return menu.filter((item) => !item.roles || item.roles.includes(role))
})

const roleLabel = computed(() =>
  user.value ? ROLE_LABELS[user.value.role] || user.value.role : ''
)

const pageTitle = computed(() => route.meta.title || '数据看板')
const activeKey = computed(() => route.meta.activeMenu || route.name)

const initials = computed(() => {
  const name = user.value ? user.value.displayName || user.value.username || '用' : '用'
  return name.slice(0, 1).toUpperCase()
})

function isActive(item) {
  return activeKey.value === item.key
}

watch(
  () => route.fullPath,
  () => {
    sidebarOpen.value = false
  }
)

onMounted(async () => {
  try {
    const profile = await api.me()
    const merged = { ...(user.value || {}), ...profile }
    user.value = merged
    setAuth(getToken(), merged)
  } catch (error) {
    if (error.status !== 401) toast.error(error.message)
  }
})

function logout() {
  clearAuth()
  user.value = null
  router.replace('/login')
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar" :class="{ open: sidebarOpen }">
      <div class="sidebar-head">
        <router-link to="/dashboard" class="brand">
          <span class="brand-mark">链</span>
          <span class="brand-text">
            <strong>自贸链溯</strong>
            <small>联盟链跨境溯源平台</small>
          </span>
        </router-link>
      </div>

      <nav class="nav-list" aria-label="主导航">
        <p class="nav-title">业务工作台</p>
        <router-link
          v-for="item in visibleMenu"
          :key="item.key"
          :to="item.path"
          class="nav-item"
          :class="{ active: isActive(item) }"
        >
          <svg class="nav-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path :d="item.icon" />
          </svg>
          <span>{{ item.label }}</span>
        </router-link>
      </nav>

      <div class="sidebar-foot">
        <div class="sidebar-foot-card">
          <span class="dot-online"></span>
          <div>
            <strong>联盟链存证</strong>
            <small>数据上链 · 全程可追溯</small>
          </div>
        </div>
        <p class="sidebar-version">FTP Trace Platform · v2.0</p>
      </div>
    </aside>

    <div v-if="sidebarOpen" class="sidebar-mask" @click="sidebarOpen = false"></div>

    <div class="main-area">
      <header class="topbar">
        <div class="topbar-left">
          <button
            class="mobile-toggle"
            type="button"
            aria-label="展开导航"
            @click="sidebarOpen = !sidebarOpen"
          >
            <span></span><span></span><span></span>
          </button>
          <div class="topbar-heading">
            <h1>{{ pageTitle }}</h1>
            <p>海关监管 · 物流企业 · 出口商三方节点协同存证</p>
          </div>
        </div>

        <div class="topbar-right">
          <span class="role-chip">{{ roleLabel }}</span>
          <div class="user-chip">
            <span class="avatar">{{ initials }}</span>
            <span class="user-meta">
              <strong>{{ user ? user.displayName || user.username : '未登录' }}</strong>
              <small>{{ user ? user.username : '' }}</small>
            </span>
          </div>
          <button class="btn btn-outline btn-sm logout-btn" type="button" @click="logout">
            退出登录
          </button>
        </div>
      </header>

      <main class="content">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>
  </div>
</template>
