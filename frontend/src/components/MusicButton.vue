<script setup lang="ts">
/** Background music on or off, on every game table. */
import { computed } from 'vue'
import { Music } from 'lucide-vue-next'
import { music } from '../composables/useMusic'

const on = computed(() => !music.isMuted.value)
const label = computed(() => (on.value ? 'Turn music off' : 'Turn music on'))
</script>

<template>
  <button type="button" class="music-btn" :class="{ off: !on }" :aria-label="label" :title="label" :aria-pressed="on" @click="music.toggleMute()">
    <Music :size="18" :stroke-width="2" aria-hidden="true" />
  </button>
</template>

<style scoped>
.music-btn { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; flex: none; padding: 0; border: 1px solid rgba(255, 204, 0, 0.45); border-radius: var(--radius-sm); background: rgba(0, 0, 0, 0.5); color: #ffcc00; cursor: pointer; }
.music-btn.off { border-color: #444; color: var(--text-muted); }
.music-btn.off::after { content: ''; position: absolute; width: 26px; height: 2px; background: currentColor; transform: rotate(-45deg); }
</style>
