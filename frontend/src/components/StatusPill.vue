<script setup>
import { computed } from 'vue'
import { BATCH_STATUS_LABELS, DECLARATION_STATUS_LABELS } from '../constants'

const props = defineProps({
  status: { type: String, default: '' },
  kind: { type: String, default: 'batch' },
  label: { type: String, default: '' },
  tone: { type: String, default: '' }
})

const text = computed(() => {
  if (props.label) return props.label
  const dictionary =
    props.kind === 'declaration' ? DECLARATION_STATUS_LABELS : BATCH_STATUS_LABELS
  return dictionary[props.status] || props.status || '未知'
})

const className = computed(() =>
  props.tone
    ? `pill pill-${props.tone}`
    : `pill status-${String(props.status || 'unknown').toLowerCase().replace(/_/g, '-')}`
)
</script>

<template>
  <span :class="className">{{ text }}</span>
</template>
