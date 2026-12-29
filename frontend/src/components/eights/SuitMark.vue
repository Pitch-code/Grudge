<script setup lang="ts">
import type { Suit } from '../../../../shared/eights/engine'

// MercyDeck's own suit shapes: custom artwork, not icons from a set.
const PATHS: Record<Suit, string> = {
  S: 'M12 1.6c1.3 3.9 9.8 7.2 9.8 13 0 2.8-2 4.7-4.5 4.7-1.7 0-3-.8-3.9-2.1.3 2.2 1.1 3.8 2.5 5.2H8.1c1.4-1.4 2.2-3 2.5-5.2-.9 1.3-2.2 2.1-3.9 2.1-2.5 0-4.5-1.9-4.5-4.7 0-5.8 8.5-9.1 9.8-13z',
  H: 'M12 22C10.4 17.8 1.8 14.5 1.8 8.4 1.8 5 4.1 2.6 7 2.6c2.2 0 4 1.3 5 3.5 1-2.2 2.8-3.5 5-3.5 2.9 0 5.2 2.4 5.2 5.8 0 6.1-8.6 9.4-10.2 13.6z',
  D: 'M12 1.2c1.9 4.3 5 7.9 8.6 10.8-3.6 2.9-6.7 6.5-8.6 10.8C10.1 18.5 7 14.9 3.4 12 7 9.1 10.1 5.5 12 1.2z',
  C: 'M12 1.7a4.8 4.8 0 0 1 4.3 6.9 4.8 4.8 0 1 1-2.8 8.2c.3 2.3 1.1 4 2.5 5.6H8c1.4-1.6 2.2-3.3 2.5-5.6a4.8 4.8 0 1 1-2.8-8.2A4.8 4.8 0 0 1 12 1.7z',
}
const NAMES: Record<Suit, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }
defineProps<{ suit: Suit; label?: boolean }>()
</script>

<template>
  <svg viewBox="0 0 24 24" class="suit" :class="`suit--${suit}`" :role="label ? 'img' : undefined" :aria-label="label ? NAMES[suit] : undefined" :aria-hidden="label ? undefined : 'true'">
    <path :d="PATHS[suit]" fill="currentColor" />
  </svg>
</template>

<style scoped>
.suit { display: block; width: 1em; height: 1em; flex: none; }
</style>
