<script setup lang="ts">
import { inject } from 'vue'
import { rulesPickKey } from './rulesPick'

const all = inject(rulesPickKey, null)
</script>

<template>
  <nav v-if="all" class="rt" aria-label="Choose a game">
    <button
      v-for="g in all.games" :key="g.id" v-focus-ring type="button"
      :aria-pressed="g.id === all.current.value" @click="all.pick(g.id)"
    >{{ g.name }}</button>
  </nav>
</template>

<style scoped>
.rt { display: flex; flex-wrap: wrap; gap: 6px; padding: var(--spacing-2) 0; }
.rt button { min-height: 34px; padding: 0 var(--spacing-3); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: var(--radius-pill); background: none; color: var(--text-secondary); font: inherit; font-size: var(--text-xs); font-weight: 700; cursor: pointer; }
.rt button[aria-pressed='true'] { border-color: var(--color-hazard); background: var(--color-hazard); color: #14110a; }
</style>
