<script setup>
defineProps({
  message: { type: String, default: '' },
  retryText: { type: String, default: '重新加载' }
})

defineEmits(['retry'])
</script>

<template>
  <div class="alert alert-error">
    <span class="alert-icon">!</span>
    <div class="alert-content">{{ message }}</div>
    <button class="btn btn-sm btn-ghost" type="button" @click="$emit('retry')">{{ retryText }}</button>
  </div>
</template>
