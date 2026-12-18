import { createRouter, createWebHistory } from 'vue-router'
import { getToken, getUser } from './auth'
import { setUnauthorizedHandler } from './api'
import AppLayout from './layouts/AppLayout.vue'
import Login from './views/Login.vue'
import Dashboard from './views/Dashboard.vue'
import Products from './views/Products.vue'
import Batches from './views/Batches.vue'
import BatchDetail from './views/BatchDetail.vue'
import Customs from './views/Customs.vue'
import Nodes from './views/Nodes.vue'
import Explorer from './views/Explorer.vue'
import PublicTrace from './views/PublicTrace.vue'
import Users from './views/Users.vue'
import AuditLogs from './views/AuditLogs.vue'

const routes = [
  {
    path: '/login',
    name: 'login',
    component: Login,
    meta: { public: true, title: '登录' }
  },
  {
    path: '/trace',
    name: 'public-trace',
    component: PublicTrace,
    meta: { public: true, title: '公开溯源查询' }
  },
  {
    path: '/trace/:traceCode',
    name: 'public-trace-detail',
    component: PublicTrace,
    meta: { public: true, title: '公开溯源查询' }
  },
  {
    path: '/',
    component: AppLayout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'dashboard',
        component: Dashboard,
        meta: { title: '数据看板' }
      },
      {
        path: 'products',
        name: 'products',
        component: Products,
        meta: { title: '商品管理' }
      },
      {
        path: 'batches',
        name: 'batches',
        component: Batches,
        meta: { title: '批次溯源' }
      },
      {
        path: 'batches/:id',
        name: 'batch-detail',
        component: BatchDetail,
        meta: { title: '批次详情', activeMenu: 'batches' }
      },
      {
        path: 'customs',
        name: 'customs',
        component: Customs,
        meta: { title: '通关监管' }
      },
      {
        path: 'nodes',
        name: 'nodes',
        component: Nodes,
        meta: { title: '联盟节点' }
      },
      {
        path: 'explorer',
        name: 'explorer',
        component: Explorer,
        meta: { title: '链上浏览器' }
      },
      {
        path: 'users',
        name: 'users',
        component: Users,
        meta: { title: '账号管理', roles: ['ADMIN'] }
      },
      {
        path: 'audits',
        name: 'audits',
        component: AuditLogs,
        meta: { title: '审计日志', roles: ['ADMIN', 'REGULATOR'] }
      }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

router.beforeEach((to) => {
  const token = getToken()
  if (to.meta.public) {
    if (to.name === 'login' && token) return '/dashboard'
    return true
  }
  if (!token) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  const user = getUser()
  const roles = to.meta.roles
  if (roles && (!user || !roles.includes(user.role))) {
    return '/dashboard'
  }
  return true
})

router.afterEach((to) => {
  document.title = `${to.meta.title || '工作台'} · 自贸链溯`
})

setUnauthorizedHandler(() => {
  const current = router.currentRoute.value
  if (current.name !== 'login') {
    router.replace({ path: '/login', query: { redirect: current.fullPath } })
  }
})

export default router
