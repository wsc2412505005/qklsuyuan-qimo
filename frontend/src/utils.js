function pad(value) {
  return String(value).padStart(2, '0')
}

export function formatDateTime(value) {
  if (value === null || value === undefined || value === '') return '—'
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function shortHash(hash, size = 10) {
  if (!hash) return '—'
  const text = String(hash)
  if (text.length <= size * 2 + 1) return text
  return `${text.slice(0, size)}…${text.slice(-size)}`
}

export function formatAmount(value, currency) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  const formatted = number.toLocaleString('zh-CN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })
  return currency ? `${formatted} ${currency}` : formatted
}

export function formatQuantity(value, unit) {
  if (value === null || value === undefined || value === '') return '—'
  return unit ? `${value} ${unit}` : String(value)
}

export function prettyJson(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch (error) {
      return value
    }
  }
  try {
    return JSON.stringify(value, null, 2)
  } catch (error) {
    return String(value)
  }
}

export function blockType(block) {
  if (!block || !block.data) return '未知交易'
  if (typeof block.data === 'string') return '创世区块'
  const payload = block.data.payload
  if (!payload || !payload.type) return '业务存证'
  const labels = {
    BATCH_REGISTER: '批次登记',
    TRACE_EVENT: '溯源事件',
    DECLARATION: '报关申报',
    INSPECTION: '海关查验',
    RELEASE: '通关放行'
  }
  return labels[payload.type] || payload.type
}

export function blockSigner(block) {
  if (!block || !block.data || typeof block.data !== 'object') return '—'
  return block.data.signer || '—'
}
