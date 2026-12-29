<script setup lang="ts">
/**
 * Which game's home you are on. Every game gets one tab here and one page of
 * its own, so a new game is one more entry in GAMES.
 */
import { navigate, type Route } from '../utils/routes'

defineProps<{ current: string }>()
const GAMES: { id: string; name: string; route: Route; isNew?: boolean }[] = [
  { id: 'mercy', name: 'Mercy', route: { name: 'home' } },
  { id: 'eights', name: 'Crazy Eights', route: { name: 'eights' } },
  { id: 'hearts', name: 'Hearts', route: { name: 'cards', game: 'hearts' } },
  { id: 'durak', name: 'Durak', route: { name: 'cards', game: 'durak' } },
  { id: 'shed', name: 'Shed', route: { name: 'cards', game: 'shed' } },
  { id: 'gin', name: 'Gin', route: { name: 'cards', game: 'gin' } },
  { id: 'rummy', name: '500 Rummy', route: { name: 'cards', game: 'rummy' }, isNew: true },
]
</script>

<template>
  <nav class="gs" aria-label="Games">
    <button
      v-for="g in GAMES"
      :key="g.id"
      v-focus-ring
      :class="{ on: g.id === current }"
      :aria-current="g.id === current ? 'page' : undefined"
      @click="g.id !== current && navigate(g.route)"
    >{{ g.name }}<small v-if="g.isNew && g.id !== current">NEW</small></button>
  </nav>
</template>

<style scoped>
.gs { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--spacing-1); width: 100%; max-width: 420px; margin: 0 auto; padding: var(--spacing-1); border-radius: var(--radius-lg); background: var(--surface-metal-dark); }
.gs button { flex: 1 0 auto; display: inline-flex; align-items: center; justify-content: center; gap: var(--spacing-2); min-height: 44px; padding: 0 var(--spacing-3); border: none; border-radius: var(--radius-md); background: none; color: var(--text-secondary); font-family: var(--font-body); font-size: var(--text-base); font-weight: 600; white-space: nowrap; cursor: pointer; }
.gs button:hover { color: var(--text-primary); }
.gs button.on { background: var(--surface-metal); color: var(--text-primary); }
.gs small { padding: 0 var(--spacing-1); border-radius: var(--radius-sm); background: var(--color-hazard); color: #14110a; font-size: var(--text-xs); font-weight: 700; }
</style>
