<script setup lang="ts">
/**
 * Which game's home you are on. Every game gets one tab here and one page of
 * its own, so a new game is one more entry in GAMES.
 */
import { navigate, type Route } from '../utils/routes'

defineProps<{ current: string }>()
const GAMES: { id: string; name: string; mark: string; tint: string; route: Route; isNew?: boolean }[] = [
  { id: 'mercy', name: 'Mercy', mark: '★', tint: '#ff4d4d', route: { name: 'home' } },
  { id: 'eights', name: 'Crazy Eights', mark: '8', tint: '#ff9f43', route: { name: 'eights' } },
  { id: 'hearts', name: 'Hearts', mark: '♥', tint: '#ff5c8a', route: { name: 'cards', game: 'hearts' } },
  { id: 'durak', name: 'Durak', mark: '♠', tint: '#4db8ff', route: { name: 'cards', game: 'durak' } },
  { id: 'shed', name: 'Shed', mark: '♣', tint: '#4ddf9a', route: { name: 'cards', game: 'shed' } },
  { id: 'gin', name: 'Gin', mark: '♦', tint: '#b78cff', route: { name: 'cards', game: 'gin' } },
  { id: 'rummy', name: '500 Rummy', mark: '500', tint: '#ffd54a', route: { name: 'cards', game: 'rummy' }, isNew: true },
]
</script>

<template>
  <nav class="gs" aria-label="Games">
    <button
      v-for="g in GAMES"
      :key="g.id"
      v-focus-ring
      :class="{ on: g.id === current }"
      :style="{ '--tint': g.tint }"
      :aria-current="g.id === current ? 'page' : undefined"
      @click="g.id !== current && navigate(g.route)"
    >
      <span class="gs-mark" :class="{ long: g.mark.length > 1 }" aria-hidden="true">{{ g.mark }}</span>
      <span class="gs-name">{{ g.name }}</span>
      <small v-if="g.isNew && g.id !== current">NEW</small>
    </button>
  </nav>
</template>

<style scoped>
/* Four to a row on a phone, all seven side by side where there is room. */
.gs { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; width: 100%; margin: 0 auto; }
.gs button { position: relative; display: flex; flex: 0 0 calc(25% - 6px); flex-direction: column; align-items: center; justify-content: flex-start; gap: 8px; min-width: 0; min-height: 96px; padding: 12px 2px 10px; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 16px; background: linear-gradient(170deg, color-mix(in srgb, var(--tint) 14%, #1c1b24), #111016 75%); color: var(--text-secondary); font-family: var(--font-body); font-size: var(--text-sm); font-weight: 700; line-height: 1.15; cursor: pointer; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08); transition: transform 0.15s, border-color 0.15s, color 0.15s; }
.gs button:hover { transform: translateY(-3px); border-color: var(--tint); color: var(--text-primary); }
.gs button.on { border: 2px solid var(--tint); color: var(--text-primary); box-shadow: 0 0 22px color-mix(in srgb, var(--tint) 45%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.14); }
.gs-mark { display: grid; place-items: center; width: 46px; height: 46px; flex: none; border-radius: 50%; background: radial-gradient(circle at 35% 28%, color-mix(in srgb, var(--tint) 70%, #fff), var(--tint) 45%, color-mix(in srgb, var(--tint) 45%, #000)); color: #fff; font-size: 24px; line-height: 1; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.6); box-shadow: 0 4px 10px rgba(0, 0, 0, 0.5); }
.gs-mark.long { font-size: 15px; font-weight: 800; }
.gs-name { max-width: 100%; text-align: center; overflow-wrap: break-word; }
.gs small { position: absolute; top: -7px; right: -3px; padding: 1px 6px; border-radius: var(--radius-pill); background: var(--color-hazard); color: #14110a; font-size: 10px; font-weight: 800; }
@media (max-width: 360px) { .gs { gap: 6px; } .gs button { flex-basis: calc(25% - 5px); font-size: 11px; } .gs-mark { width: 40px; height: 40px; } }
@media (min-width: 760px) { .gs button { flex: 1 1 0; } }
@media (prefers-reduced-motion: reduce) { .gs button, .gs button:hover { transition: none; transform: none; } }
</style>
