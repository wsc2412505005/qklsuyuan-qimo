import axios from 'axios'
import { clearAuth, getToken } from './auth'

let unauthorizedHandler = null

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler
}

const client = axios.create({
  baseURL: '/api',
  timeout: 20000
})

client.interceptors.request.use((config) => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(
  (response) => {
    const body = response.data
    if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'success')) {
      if (!body.success) {
        const error = new Error(body.message || '请求失败')
        error.status = response.status
        error.payload = body
        throw error
      }
      return body.data
    }
    return body
  },
  (error) => {
    const status = error.response ? error.response.status : undefined
    const payload = error.response ? error.response.data : undefined
    const message =
      (payload && payload.message) || error.message || '网络连接异常，请稍后重试'
    const normalized = new Error(message)
    normalized.status = status
    normalized.payload = payload
    if (status === 401) {
      clearAuth()
      if (unauthorizedHandler) unauthorizedHandler()
    }
    return Promise.reject(normalized)
  }
)

const get = (url, params) => client.get(url, { params })
const post = (url, data) => client.post(url, data)
const patch = (url, data) => client.patch(url, data)
const del = (url) => client.delete(url)

export const api = {
  login: (payload) => post('/auth/login', payload),
  me: () => get('/auth/me'),

  users: (params) => get('/users', params),
  createUser: (payload) => post('/users', payload),
  updateUser: (id, payload) => patch(`/users/${encodeURIComponent(id)}`, payload),
  parties: () => get('/parties'),

  products: (params) => get('/products', params),
  product: (id) => get(`/products/${encodeURIComponent(id)}`),
  createProduct: (payload) => post('/products', payload),
  updateProduct: (id, payload) => patch(`/products/${encodeURIComponent(id)}`, payload),
  deleteProduct: (id) => del(`/products/${encodeURIComponent(id)}`),

  batches: (params) => get('/batches', params),
  batch: (id) => get(`/batches/${encodeURIComponent(id)}`),
  createBatch: (payload) => post('/batches', payload),
  addBatchEvent: (id, payload) => post(`/batches/${encodeURIComponent(id)}/events`, payload),
  verifyBatch: (id) => get(`/batches/${encodeURIComponent(id)}/verify`),

  customsList: (params) => get('/customs', params),
  customsDetail: (id) => get(`/customs/${encodeURIComponent(id)}`),
  createCustoms: (payload) => post('/customs', payload),
  inspectCustoms: (id, payload) => post(`/customs/${encodeURIComponent(id)}/inspect`, payload),
  releaseCustoms: (id) => post(`/customs/${encodeURIComponent(id)}/release`, {}),

  nodes: () => get('/nodes'),
  chainOverview: () => get('/chain/overview'),
  chainBlocks: (limit = 20) => get('/chain/blocks', { limit }),
  chainBlock: (identifier) => get(`/chain/blocks/${encodeURIComponent(identifier)}`),
  chainTx: (hash) => get(`/chain/tx/${encodeURIComponent(hash)}`),

  dashboard: () => get('/stats/dashboard'),
  audits: (params) => get('/audits', params),

  publicTrace: (traceCode) => get(`/trace/public/${encodeURIComponent(traceCode)}`)
}
