<script setup>
import { computed } from 'vue'

const props = defineProps({
  pagination: {
    type: Object,
    default: () => ({ total: 0, page: 1, pageSize: 10, totalPages: 1 })
  }
})

const emit = defineEmits(['change'])

const totalPages = computed(() => Math.max(1, Number(props.pagination.totalPages) || 1))
const current = computed(() => Math.min(Math.max(1, Number(props.pagination.page) || 1), totalPages.value))

const pages = computed(() => {
  const last = totalPages.value
  const now = current.value
  const start = Math.max(1, Math.min(now - 2, last - 4))
  const end = Math.min(last, start + 4)
  const result = []
  for (let index = start; index <= end; index += 1) result.push(index)
  return result
})

function go(page) {
  if (page < 1 || page > totalPages.value || page === current.value) return
  emit('change', page)
}
</script>

<template>
  <div class="pagination">
    <span class="pagination-info">
      共 {{ pagination.total || 0 }} 条 · 第 {{ current }} / {{ totalPages }} 页
    </span>
    <div class="pagination-actions">
      <button class="page-btn" type="button" :disabled="current <= 1" @click="go(current - 1)">
        上一页
      </button>
      <button
        v-for="page in pages"
        :key="page"
        class="page-btn"
        :class="{ active: page === current }"
        type="button"
        @click="go(page)"
      >
        {{ page }}
      </button>
      <button
        class="page-btn"
        type="button"
        :disabled="current >= totalPages"
        @click="go(current + 1)"
      >
        下一页
      </button>
    </div>
  </div>
</template>
