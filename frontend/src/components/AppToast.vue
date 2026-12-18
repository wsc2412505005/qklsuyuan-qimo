<script setup>
import { onBeforeUnmount, watch } from 'vue'
import { toasts, removeToast } from '../toast'

function handleKeydown(event) {
  if (event.key === 'Escape' && toasts.length > 0) {
    removeToast(toasts[toasts.length - 1].id)
  }
}

watch(
  () => toasts.length,
  (length) => {
    if (length > 0) window.addEventListener('keydown', handleKeydown)
    else window.removeEventListener('keydown', handleKeydown)
  }
)

onBeforeUnmount(() => window.removeEventListener('keydown', handleKeydown))
</script>

<template>
  <teleport to="body">
    <div class="toast-stack" aria-live="polite">
      <transition-group name="toast-slide">
        <div
          v-for="item in toasts"
          :key="item.id"
          class="toast"
          :class="`toast-${item.type}`"
          role="status"
        >
          <span class="toast-mark">{{ item.type === 'error' ? '!' : item.type === 'success' ? '✓' : 'i' }}</span>
          <span class="toast-text">{{ item.message }}</span>
          <button class="toast-close" type="button" aria-label="关闭提示" @click="removeToast(item.id)">
            ×
          </button>
        </div>
      </transition-group>
    </div>
  </teleport>
</template>
