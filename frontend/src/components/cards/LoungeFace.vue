<script setup lang="ts">
/** A player's face on the premium table: their photo if they set one, else a drawn portrait. */
import { computed, ref, watch } from 'vue'
import { avatarUrlFor, requestAvatars } from '../../composables/useAvatars'

const props = defineProps<{ uid: string; name: string }>()
watch(() => props.uid, id => requestAvatars([id]), { immediate: true })
const url = computed(() => avatarUrlFor(props.uid))
const failed = ref(false)
watch(url, () => { failed.value = false })

const SKIN = ['#f1c9a5', '#e0ac82', '#c68a62', '#a86f4b', '#f6d7bc']
const HAIR = ['#1d1412', '#3a2317', '#6b3f23', '#22252d', '#8a4b2a']
const SHIRT = ['#2f6fb0', '#8e3b63', '#2f7d5b', '#c77a26', '#5b4aa3', '#a83b3b']
const BACK = ['#3b2d52', '#1f4a53', '#4a2f2a', '#2b3a63', '#3f4a2a']
const look = computed(() => {
  let h = 2166136261
  for (const ch of props.uid || props.name) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  const pick = <T,>(list: T[], shift: number) => list[(h >>> shift) % list.length]!
  return { skin: pick(SKIN, 0), hair: pick(HAIR, 4), shirt: pick(SHIRT, 8), back: pick(BACK, 12), long: !!((h >>> 16) & 1), beard: !((h >>> 16) & 1) && !!((h >>> 17) & 1), glasses: (h >>> 19) % 4 === 0 }
})
</script>

<template>
  <img v-if="url && !failed" class="lf" :src="url" alt="" draggable="false" @error="failed = true" />
  <svg v-else class="lf" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" :fill="look.back" />
    <path v-if="look.long" d="M32 9C18 9 14 22 15 34c0 9-3 13-5 17h44c-2-4-5-8-5-17C50 22 46 9 32 9z" :fill="look.hair" />
    <path d="M10 66c1-14 10-19 22-19s21 5 22 19z" :fill="look.shirt" />
    <path d="M26 38h12v10c-3 4-9 4-12 0z" :fill="look.skin" />
    <ellipse cx="32" cy="29" rx="12.5" ry="14.5" :fill="look.skin" />
    <path v-if="look.long" d="M19 29c-1-12 5-18 13-18s14 6 13 18c-3-7-6-9-8-11-4 5-10 8-18 11z" :fill="look.hair" />
    <path v-else d="M19 27c-2-12 6-18 14-17 8 0 14 6 12 17-2-5-3-7-5-9-6 3-13 2-17 0-2 2-3 5-4 9z" :fill="look.hair" />
    <path v-if="look.beard" d="M20 31c1 9 6 14 12 14s11-5 12-14c-3 4-5 5-7 5-2-2-8-2-10 0-2 0-4-1-7-5z" :fill="look.hair" />
    <g fill="#241a18"><circle cx="27" cy="29" r="1.7" /><circle cx="37" cy="29" r="1.7" /></g>
    <path d="M28 37c2.5 2 5.5 2 8 0" fill="none" stroke="#7d3b33" stroke-width="1.6" stroke-linecap="round" />
    <g v-if="look.glasses" fill="none" stroke="#1b1b20" stroke-width="1.4"><circle cx="27" cy="29" r="4.2" /><circle cx="37" cy="29" r="4.2" /><path d="M31.2 29h1.6" /></g>
  </svg>
</template>

<style scoped>
.lf { display: block; width: 100%; height: 100%; border-radius: 50%; object-fit: cover; }
</style>
