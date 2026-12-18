<script setup>
defineProps({
  title: { type: String, default: '暂无数据' },
  description: { type: String, default: '' },
  actionText: { type: String, default: '' }
})

defineEmits(['action'])
</script>

<template>
  <div class="empty-state">
    <div class="empty-icon" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="none">
        <rect x="7" y="12" width="34" height="26" rx="4" stroke="currentColor" stroke-width="2.4" />
        <path d="M7 19h34M16 12V8M32 12V8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        <path d="M17 27h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
      </svg>
    </div>
    <h4>{{ title }}</h4>
    <p v-if="description">{{ description }}</p>
    <button v-if="actionText" class="btn btn-outline btn-sm" type="button" @click="$emit('action')">
      {{ actionText }}
    </button>
  </div>
</template>
