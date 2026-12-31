<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'

const LessonModal = defineAsyncComponent(() => import('./LessonModal.vue'))
const GinTutorial = defineAsyncComponent(() => import('../tutorial/GinTutorial.vue'))
defineProps<{ game: string; text?: string }>()
const open = ref(false)
</script>

<template>
  <button v-focus-ring type="button" class="lesson-btn" @click="open = true">{{ game === 'gin' ? '▶ Play the guided tutorial' : text ?? '▶ Try the practice lesson' }}</button>
  <GinTutorial v-if="open && game === 'gin'" @close="open = false" />
  <LessonModal v-else-if="open" :game="game" @close="open = false" />
</template>

<style scoped>
.lesson-btn { display: block; width: 100%; min-height: 44px; margin: var(--spacing-2) 0; border: 1px solid var(--color-hazard); border-radius: var(--radius-md); background: rgba(255, 210, 87, 0.12); color: var(--color-hazard); font: inherit; font-weight: 700; cursor: pointer; }
</style>
