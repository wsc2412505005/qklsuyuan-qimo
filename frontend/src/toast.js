import { reactive } from 'vue'

export const toasts = reactive([])

let sequence = 0
const timers = new Map()

export function removeToast(id) {
  const index = toasts.findIndex((item) => item.id === id)
  if (index >= 0) toasts.splice(index, 1)
  const timer = timers.get(id)
  if (timer) {
    clearTimeout(timer)
    timers.delete(id)
  }
}

function push(type, message, duration = 3200) {
  const id = ++sequence
  toasts.push({ id, type, message: String(message || '') })
  const timer = setTimeout(() => removeToast(id), duration)
  timers.set(id, timer)
  return id
}

export const toast = {
  success: (message) => push('success', message),
  error: (message) => push('error', message, 4200),
  info: (message) => push('info', message)
}
