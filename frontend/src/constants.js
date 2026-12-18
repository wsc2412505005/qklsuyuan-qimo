export const ROLE_LABELS = {
  ADMIN: '联盟管理员',
  EXPORTER: '出口商',
  LOGISTICS: '物流企业',
  REGULATOR: '海关监管'
}

export const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([code, label]) => ({ code, label }))

export const BATCH_STATUS_LABELS = {
  REGISTERED: '已登记',
  IN_TRANSIT: '运输中',
  DECLARED: '已报关',
  INSPECTED: '已查验',
  RELEASED: '已放行',
  DELIVERED: '已签收',
  REJECTED: '查验不通过'
}

export const BATCH_STATUS_OPTIONS = Object.entries(BATCH_STATUS_LABELS).map(([value, label]) => ({
  value,
  label
}))

export const DECLARATION_STATUS_LABELS = {
  DECLARED: '已申报',
  INSPECTING: '查验中',
  PASSED: '查验通过',
  RELEASED: '已放行',
  REJECTED: '查验不通过'
}

export const DECLARATION_STATUS_OPTIONS = Object.entries(DECLARATION_STATUS_LABELS).map(
  ([value, label]) => ({ value, label })
)

export const EVENT_TYPES = [
  { type: 0, code: 'PRODUCTION', label: '生产加工', roles: ['EXPORTER'] },
  { type: 1, code: 'QUALITY_CHECK', label: '质量检验', roles: ['EXPORTER', 'REGULATOR'] },
  { type: 2, code: 'WAREHOUSE_IN', label: '入库', roles: ['EXPORTER', 'LOGISTICS'] },
  { type: 3, code: 'OUTBOUND', label: '出库', roles: ['EXPORTER', 'LOGISTICS', 'REGULATOR'] },
  { type: 4, code: 'TRANSPORT', label: '运输在途', roles: ['LOGISTICS'] },
  { type: 5, code: 'HANDOVER', label: '节点交接', roles: ['EXPORTER', 'LOGISTICS'] },
  { type: 6, code: 'CUSTOMS_DECLARED', label: '报关申报', roles: ['REGULATOR'] },
  { type: 7, code: 'CUSTOMS_INSPECTED', label: '海关查验', roles: ['REGULATOR'] },
  { type: 8, code: 'CUSTOMS_RELEASED', label: '海关放行', roles: ['REGULATOR'] },
  { type: 9, code: 'DELIVERED', label: '终端签收', roles: ['EXPORTER', 'LOGISTICS'] },
  {
    type: 10,
    code: 'OTHER',
    label: '其他记录',
    roles: ['EXPORTER', 'LOGISTICS', 'REGULATOR']
  }
]

const EVENT_TYPE_LABELS = Object.fromEntries(EVENT_TYPES.map((item) => [item.type, item.label]))

export function eventTypeLabel(type) {
  return EVENT_TYPE_LABELS[Number(type)] || `事件 ${type}`
}

export function eventOptionsForRole(role) {
  return EVENT_TYPES.filter((item) => item.roles.includes(role))
}

export const CURRENCY_OPTIONS = ['CNY', 'USD', 'EUR', 'SGD', 'HKD', 'JPY']

export const AUDIT_MODULES = [
  { value: '', label: '全部模块' },
  { value: 'auth', label: '认证登录' },
  { value: 'user', label: '账号管理' },
  { value: 'product', label: '商品管理' },
  { value: 'batch', label: '批次管理' },
  { value: 'event', label: '溯源事件' },
  { value: 'customs', label: '通关监管' }
]

export const AUDIT_MODULE_LABELS = Object.fromEntries(
  AUDIT_MODULES.filter((item) => item.value).map((item) => [item.value, item.label])
)

export const AUDIT_ACTION_LABELS = {
  LOGIN: '登录',
  LOGIN_FAILED: '登录失败',
  CREATE: '新增',
  UPDATE: '更新',
  DELETE: '删除'
}
