<script setup lang="ts">
import PlayingCard from '../eights/PlayingCard.vue'
// The picture on a public table card: the real table and cards, tilted.
defineProps<{ art: string[]; theme: { accent: string; felt1: string; felt2: string; felt3: string } }>()
</script>

<template>
  <div class="ts" aria-hidden="true" :style="{ '--accent': theme.accent, '--felt-1': theme.felt1, '--felt-2': theme.felt2, '--felt-3': theme.felt3 }">
    <div class="ts-table">
      <div class="ts-felt" />
      <span class="ts-c n"><PlayingCard v-for="i in 4" :key="i" back /></span>
      <span class="ts-c w"><PlayingCard v-for="i in 5" :key="i" back /></span>
      <span class="ts-c e"><PlayingCard v-for="i in 3" :key="i" back /></span>
      <span class="ts-c s"><PlayingCard v-for="c in art" :key="c" :card="c" plain /></span>
      <span class="ts-pile"><PlayingCard back /><PlayingCard :card="art[0]" plain /></span>
    </div>
  </div>
</template>

<style scoped>
.ts { position: absolute; inset: 0; overflow: hidden; perspective: 620px; background: radial-gradient(ellipse 60% 70% at 50% 0%, color-mix(in srgb, var(--accent) 35%, transparent), transparent 70%), #070707; }
.ts-table { --card-w: 46px; position: absolute; left: 50%; top: 50%; width: 400px; height: 400px; margin: -205px 0 0 -200px; padding: 15px; border-radius: 50%; transform: rotateX(50deg); background: linear-gradient(160deg, #3c3a48, #14131b 40%, #0b0a10 65%, #2a2834); box-shadow: inset 0 2px 2px rgba(255, 255, 255, 0.25), 0 40px 50px #000; }
.ts-felt { width: 100%; height: 100%; border-radius: 50%; border: 2px solid var(--accent); background: radial-gradient(circle at 50% 38%, var(--felt-1), var(--felt-2) 55%, var(--felt-3)); box-shadow: 0 0 20px var(--accent); }
.ts-c { position: absolute; display: flex; left: 50%; top: 50%; }
.ts-c > * + * { margin-left: -28px; }
.n { transform: translate(-50%, -50%) translateY(-138px) rotate(180deg); }
.w { transform: translate(-50%, -50%) translateX(-136px) rotate(90deg); }
.e { transform: translate(-50%, -50%) translateX(136px) rotate(-90deg); }
.s { --card-w: 56px; transform: translate(-50%, -50%) translateY(128px); }
.ts-pile { position: absolute; left: 50%; top: 50%; display: flex; gap: 12px; transform: translate(-50%, -50%) translateY(-8px); }
</style>
