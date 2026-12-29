<script setup lang="ts">
import { X } from 'lucide-vue-next'
import Modal from '../ui/Modal.vue'
import RulesTabs from '../RulesTabs.vue'
defineProps<{ title: string }>()
defineEmits<{ close: [] }>()
</script>

<template>
  <Modal close-on-backdrop :aria-label="title" @close="$emit('close')">
    <div class="rs">
      <header><h2>How to play</h2><button v-focus-ring aria-label="Close" @click="$emit('close')"><X :size="20" :stroke-width="2" aria-hidden="true" /></button></header>
      <RulesTabs />
      <slot />
    </div>
  </Modal>
</template>

<style scoped>
.rs { width: min(520px, calc(100vw - 32px)); padding: var(--spacing-6); border-radius: var(--radius-lg); background: var(--bg-concrete-light); color: var(--text-secondary); }
header { display: flex; justify-content: space-between; align-items: center; }
header button { display: grid; place-items: center; width: 44px; height: 44px; margin-right: calc(var(--spacing-3) * -1); background: none; border: none; color: var(--text-secondary); cursor: pointer; }
h2 { font-size: var(--text-2xl); color: var(--text-primary); }
.rs :deep(h3) { margin: var(--spacing-4) 0 var(--spacing-1); font-size: var(--text-base); color: var(--text-primary); }
.rs :deep(.lead) { font-size: var(--text-lg); color: var(--text-primary); }
.rs :deep(ul) { padding-left: var(--spacing-4); }
.rs :deep(li) { margin-bottom: var(--spacing-1); }
.rs :deep(b) { color: var(--text-primary); }
</style>
