<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'

const GuidedTutorial = defineAsyncComponent(() => import('../tutorial/GuidedTutorial.vue'))
defineProps<{ game: string; text?: string }>()
const open = ref(false)
</script>

<template>
  <button v-focus-ring type="button" class="lesson-btn" @click="open = true">{{ text ?? '▶ Play the guided tutorial' }}</button>
  <GuidedTutorial v-if="open" :game="game" @close="open = false" />
</template>

<style scoped>
.lesson-btn { display: block; width: 100%; min-height: 44px; margin: var(--spacing-2) 0; border: 1px solid var(--color-hazard); border-radius: var(--radius-md); background: rgba(255, 210, 87, 0.12); color: var(--color-hazard); font: inherit; font-weight: 700; cursor: pointer; }
</style>
