<template>
  <div v-if="open" class="zero-tip" role="status">
    <p><strong>A 0 was played:</strong> every hand moves one seat, in the direction of play. It happens automatically.</p>
    <Button variant="hazard" size="sm" @click="close">Got it</Button>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import Button from '../ui/Button.vue'
import { markTipSeen, tipSeen } from './mercyTips'

const props = defineProps<{ card?: { id: string; type: string; value?: number | null } | null }>()
const open = ref(false)

// Only a card landing on an earlier one counts: the opening card moves no hands.
watch(() => props.card, (now, before) => {
  if (!now || !before || now.id === before.id) return
  if (now.type === 'number' && now.value === 0 && !tipSeen('zero')) open.value = true
})

function close() {
  markTipSeen('zero')
  open.value = false
}
</script>

<style scoped>
.zero-tip {
  position: fixed;
  left: 50%;
  top: 72px;
  transform: translateX(-50%);
  z-index: 150;
  width: min(340px, calc(100vw - 24px));
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  padding: var(--spacing-3);
  background: #141416;
  border: 1px solid var(--color-hazard);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  font-family: var(--font-body);
  font-size: var(--text-sm);
}

.zero-tip p { margin: 0; }
</style>
