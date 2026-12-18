<script setup>
defineProps({
  label: { type: String, required: true },
  value: { type: [Number, String], default: 0 },
  hint: { type: String, default: '' }
})
</script>

<template>
  <article class="kpi-tile">
    <span class="kpi-label">{{ label }}</span>
    <strong class="kpi-value">{{ value }}</strong>
    <span v-if="hint" class="kpi-hint">{{ hint }}</span>
  </article>
</template>

<style scoped>
.kpi-tile {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 14px 16px;
  background: #ffffff;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.kpi-label {
  font-size: 12px;
  color: var(--muted);
}
.kpi-value {
  font-size: 24px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--ink);
}
.kpi-hint {
  font-size: 11px;
  color: #9ca3af;
}
</style>
