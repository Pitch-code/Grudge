<script setup lang="ts">
import PlayingCard from './PlayingCard.vue'
// The picture on the public table card: the real table and the real cards, tilted.
</script>

<template>
  <div class="ts" aria-hidden="true">
    <div class="ts-table">
      <div class="ts-felt" />
      <span class="ts-c n"><PlayingCard v-for="i in 4" :key="i" back /></span>
      <span class="ts-c w"><PlayingCard v-for="i in 5" :key="i" back /></span>
      <span class="ts-c e"><PlayingCard v-for="i in 3" :key="i" back /></span>
      <span class="ts-c s"><PlayingCard card="C-8-0" /><PlayingCard card="H-K-0" /><PlayingCard card="S-8-0" /><PlayingCard card="D-J-0" /></span>
      <span class="ts-pile"><PlayingCard back /><PlayingCard card="H-8-0" /></span>
    </div>
  </div>
</template>

<style scoped>
.ts { position: absolute; inset: 0; overflow: hidden; perspective: 620px; background: radial-gradient(ellipse 60% 70% at 50% 0%, rgba(255, 214, 150, 0.28), transparent 70%), #070707; }
.ts-table { --card-w: 46px; position: absolute; left: 50%; top: 50%; width: 400px; height: 400px; margin: -205px 0 0 -200px; padding: 15px; border-radius: 50%; transform: rotateX(50deg); background: conic-gradient(from 20deg, #6b4227, #3a2113, #7a4e30, #3f2415, #6b4227, #35200f, #74492e, #6b4227); box-shadow: inset 0 3px 4px rgba(255, 220, 180, 0.4), 0 40px 50px #000; }
.ts-felt { width: 100%; height: 100%; border-radius: 50%; border: 2px solid #c9993f; background: radial-gradient(circle at 50% 38%, #23806f, #0f4a43 55%, #072a26); }
.ts-c { position: absolute; display: flex; left: 50%; top: 50%; }
.ts-c > * + * { margin-left: -28px; }
.n { transform: translate(-50%, -50%) translateY(-138px) rotate(180deg); }
.w { transform: translate(-50%, -50%) translateX(-136px) rotate(90deg); }
.e { transform: translate(-50%, -50%) translateX(136px) rotate(-90deg); }
.s { --card-w: 56px; transform: translate(-50%, -50%) translateY(128px); }
.ts-pile { position: absolute; left: 50%; top: 50%; display: flex; gap: 12px; transform: translate(-50%, -50%) translateY(-8px); }
</style>
