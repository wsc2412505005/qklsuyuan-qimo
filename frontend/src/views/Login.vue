<script setup>
import { reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { isLoggedIn, setAuth } from '../auth'
import { toast } from '../toast'

const router = useRouter()
const route = useRoute()

const form = reactive({ username: '', password: '' })
const loading = ref(false)
const error = ref('')
const showPassword = ref(false)
const loginTime = new Date()

const demoAccounts = [
  { username: 'admin', password: 'Admin@123456', label: '联盟管理员', desc: '账号管理与全局审计' },
  { username: 'exporter01', password: 'Exporter@123', label: '出口商', desc: '商品与批次登记' },
  { username: 'logistics01', password: 'Logistics@123', label: '物流企业', desc: '运输与交接事件' },
  { username: 'regulator01', password: 'Regulator@123', label: '海关监管', desc: '查验与通关放行' }
]

if (isLoggedIn()) {
  router.replace('/dashboard')
}

function fillAccount(account) {
  form.username = account.username
  form.password = account.password
  error.value = ''
}

async function submit() {
  error.value = ''
  if (!form.username.trim()) {
    error.value = '请输入账号'
    return
  }
  if (!form.password) {
    error.value = '请输入密码'
    return
  }
  loading.value = true
  try {
    const data = await api.login({
      username: form.username.trim(),
      password: form.password
    })
    setAuth(data.token, data.user)
    toast.success(`欢迎回来，${data.user.displayName || data.user.username}`)
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : ''
    const target = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/dashboard'
    router.replace(target)
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-page">
    <section class="login-hero">
      <div class="login-hero-grid"></div>
      <div class="login-brand">
        <span class="brand-mark large">链</span>
        <div>
          <strong>自贸链溯</strong>
          <small>FTP Trace Platform</small>
        </div>
      </div>

      <div class="login-hero-content">
        <h1>让每一件跨境商品<br />拥有可信的链上履历</h1>
        <p class="login-hero-desc">
          基于 JS 联盟链的跨境商品溯源与存证平台，连接出口商、物流企业与海关监管方，
          批次登记、流通事件、报关查验与通关证书全部上链留痕。
        </p>

        <ul class="login-features">
          <li><span>01</span>三方节点共识存证，哈希与签名双重校验</li>
          <li><span>02</span>全流程事件时间线，一码追溯商品来源</li>
          <li><span>03</span>报关查验放行闭环，证书链上可验证</li>
        </ul>
      </div>

      <div class="login-hero-foot">
        <div class="hero-node">
          <span class="dot-online"></span>
          <span>出口商节点</span>
        </div>
        <span class="hero-link"></span>
        <div class="hero-node">
          <span class="dot-online"></span>
          <span>物流节点</span>
        </div>
        <span class="hero-link"></span>
        <div class="hero-node">
          <span class="dot-online"></span>
          <span>监管节点</span>
        </div>
      </div>
    </section>

    <section class="login-panel">
      <div class="login-card">
        <header class="login-head">
            <h2>登录系统</h2>
          <p>请使用联盟内分配的账号访问溯源工作台</p>
        </header>

        <form class="login-form" @submit.prevent="submit">
          <div class="field">
            <label for="username">账号</label>
            <input
              id="username"
              v-model="form.username"
              class="input"
              type="text"
              autocomplete="username"
              placeholder="请输入账号"
              :disabled="loading"
            />
          </div>

          <div class="field">
            <label for="password">密码</label>
            <div class="password-wrap">
              <input
                id="password"
                v-model="form.password"
                class="input"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="请输入密码"
                :disabled="loading"
              />
              <button
                class="password-toggle"
                type="button"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? '隐藏' : '显示' }}
              </button>
            </div>
          </div>

          <div v-if="error" class="alert alert-error">
            <span class="alert-icon">!</span>
            <div class="alert-content">{{ error }}</div>
          </div>

          <button class="btn btn-primary btn-block btn-lg" type="submit" :disabled="loading">
            <span v-if="loading" class="spinner small"></span>
            {{ loading ? '正在登录…' : '登录工作台' }}
          </button>
        </form>

        <div class="demo-block">
          <div class="demo-title">
            <span>演示账号</span>
            <small>点击即可填入</small>
          </div>
          <div class="demo-grid">
            <button
              v-for="account in demoAccounts"
              :key="account.username"
              class="demo-account"
              type="button"
              @click="fillAccount(account)"
            >
              <span class="demo-role">{{ account.label }}</span>
              <strong>{{ account.username }}</strong>
              <small>{{ account.password }}</small>
              <em>{{ account.desc }}</em>
            </button>
          </div>
        </div>

        <footer class="login-foot">
          <span>{{ loginTime.getFullYear() }} 年度课程项目</span>
          <router-link to="/trace" class="link">公众溯源查询 →</router-link>
        </footer>
      </div>
    </section>
  </div>
</template>
