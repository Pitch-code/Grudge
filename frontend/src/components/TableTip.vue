<script setup lang="ts">
/**
 * A short line for a new player: what a special card just did, or what to do
 * when nothing fits. It never takes a tap.
 */
import { onUnmounted, ref, watch } from 'vue'

const props = defineProps<{
  /** Stays up while it has text. */
  stuck?: string
  /** Shown for a few seconds each time `noteKey` changes. */
  note?: string
  noteKey?: string | number | null
  /** Stays where it is put instead of floating at the top of the screen. */
  inline?: boolean
}>()

const flash = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
watch(() => props.noteKey, (key, before) => {
  // The first value is the table as you found it, not something that happened.
  if (before === undefined || before === null || key === before) return
  clearTimeout(timer)
  flash.value = props.note ?? ''
  timer = setTimeout(() => { flash.value = '' }, 4000)
})
onUnmounted(() => clearTimeout(timer))
</script>

<template>
  <Teleport to="body" :disabled="inline">
    <div class="table-tip-box" :class="{ inline }" aria-live="polite">
      <p v-if="flash" class="table-tip">{{ flash }}</p>
      <p v-if="stuck" class="table-tip stuck">{{ stuck }}</p>
    </div>
  </Teleport>
</template>

<style scoped>
.table-tip-box { position: fixed; left: 50%; top: 64px; transform: translateX(-50%); z-index: 2100; width: min(360px, calc(100vw - 20px)); display: flex; flex-direction: column; align-items: center; gap: 6px; pointer-events: none; }
.table-tip-box.inline { position: static; transform: none; width: 100%; }
.table-tip { margin: 0; padding: 8px 14px; text-align: center; font-family: var(--font-body); font-size: var(--text-sm); font-weight: 700; line-height: 1.35; color: #fff; background: rgba(12, 12, 14, 0.95); border: 1px solid #ffd257; border-radius: var(--radius-md); box-shadow: 0 8px 22px rgba(0, 0, 0, 0.6); }
.table-tip.stuck { color: #1a1200; background: #ffd257; font-size: var(--text-base); }
</style>
