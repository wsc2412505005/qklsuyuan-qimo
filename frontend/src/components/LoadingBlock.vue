<script setup>
defineProps({
  text: { type: String, default: '正在加载数据…' }
})
</script>

<template>
  <div class="loading-state">
    <span class="spinner" aria-hidden="true"></span>
    <span>{{ text }}</span>
  </div>
</template>
