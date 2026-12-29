<script setup lang="ts">
/**
 * A table filling up: everyone who has sat down, the chairs still free and,
 * at a public table, the time left before the deal.
 */
import { computed } from 'vue'
import { WifiOff } from 'lucide-vue-next'

const props = defineProps<{
  seats: { id: string; name: string; connected: boolean }[]
  /** Chairs to draw. */
  total: number
  you: string
  host?: string | null
  /** Seconds until the deal, or null when the host decides. */
  seconds: number | null
}>()

/** You sit nearest, then everyone in the order they joined, then free chairs. */
const chairs = computed(() => {
  const at = Math.max(0, props.seats.findIndex(s => s.id === props.you))
  const taken = [...props.seats.slice(at), ...props.seats.slice(0, at)]
  const n = Math.max(props.total, taken.length)
  return Array.from({ length: n }, (_, i) => {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / n
    return { seat: taken[i] ?? null, key: taken[i]?.id ?? `free-${i}`, style: { left: `${50 + Math.cos(a) * 37}%`, top: `${50 + Math.sin(a) * 37}%` } }
  })
})
const free = computed(() => Math.max(0, props.total - props.seats.length))
</script>

<template>
  <div class="wt">
    <ul class="wt-table" aria-label="Seats at this table">
      <li class="wt-centre" role="status">
        <template v-if="seconds !== null"><b>{{ seconds }}</b><span>until the deal</span></template>
        <template v-else><b>{{ seats.length }}/{{ total }}</b><span>seated</span></template>
      </li>
      <li v-for="c in chairs" :key="c.key" class="wt-chair" :class="{ free: !c.seat, you: c.seat?.id === you, away: c.seat && !c.seat.connected }" :style="c.style">
        <span class="wt-disc" aria-hidden="true">
          <template v-if="!c.seat"><i /><i /><i /></template>
          <WifiOff v-else-if="!c.seat.connected" :size="20" :stroke-width="2" />
          <b v-else>{{ c.seat.name.charAt(0).toUpperCase() }}</b>
        </span>
        <span class="wt-name">{{ c.seat ? (c.seat.id === you ? 'You' : c.seat.name) : 'Waiting…' }}</span>
        <small v-if="c.seat && c.seat.id === host">Host</small>
      </li>
    </ul>
    <p v-if="free" class="wt-note">
      {{ seconds !== null ? `${free} free ${free === 1 ? 'chair' : 'chairs'}. When the countdown ends, computer players fill them and the game starts.` : `${free} free ${free === 1 ? 'chair' : 'chairs'}. Send the invite link to your friends.` }}
    </p>
    <p v-else class="wt-note">Everyone is here.</p>
  </div>
</template>

<style scoped>
.wt { display: flex; flex-direction: column; align-items: center; gap: var(--spacing-3); }
.wt-table { position: relative; width: min(360px, 100%); aspect-ratio: 1; list-style: none; }
.wt-table::before { content: ''; position: absolute; inset: 19%; border: 2px solid var(--accent, #ff9f43); border-radius: 50%; background: radial-gradient(circle at 50% 38%, #1f6b47, #0f3a28 70%, #0a271b); box-shadow: 0 0 0 9px #191722, 0 18px 40px rgba(0, 0, 0, 0.6), inset 0 0 30px rgba(0, 0, 0, 0.45); }
.wt-centre { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; line-height: 1.1; }
.wt-centre b { font-family: var(--font-display); font-weight: 400; font-size: 2.6rem; font-variant-numeric: tabular-nums; }
.wt-centre span { color: rgba(255, 255, 255, 0.75); font-size: var(--text-xs); }
.wt-chair { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 3px; width: 96px; }
.wt-disc { display: flex; align-items: center; justify-content: center; gap: 3px; width: 54px; height: 54px; border: 3px solid #191722; border-radius: 50%; background: linear-gradient(150deg, #2f86c9, #16405f); color: #fff; font-size: var(--text-lg); box-shadow: 0 6px 16px rgba(0, 0, 0, 0.6); }
.wt-chair.you .wt-disc { background: linear-gradient(150deg, #e0455f, #6b1f2d); border-color: var(--color-hazard); }
.wt-chair.free .wt-disc { border: 2px dashed rgba(255, 255, 255, 0.35); background: #15141c; }
.wt-disc i { width: 6px; height: 6px; border-radius: 50%; background: var(--text-muted); animation: dot 1.2s ease-in-out infinite; }
.wt-disc i:nth-child(2) { animation-delay: 0.2s; }
.wt-disc i:nth-child(3) { animation-delay: 0.4s; }
@keyframes dot { 40% { transform: translateY(-5px); background: var(--color-hazard); } }
.wt-name { max-width: 100%; overflow: hidden; padding: 1px 8px; border-radius: var(--radius-pill); background: rgba(12, 10, 18, 0.9); font-size: var(--text-xs); font-weight: 700; white-space: nowrap; text-overflow: ellipsis; }
.wt-chair.free .wt-name { color: var(--text-muted); font-weight: 500; }
.wt-chair small { color: var(--color-hazard); font-size: 10px; font-weight: 700; line-height: 1; }
.wt-chair.away { opacity: 0.55; }
.wt-note { max-width: 320px; color: var(--text-secondary); font-size: var(--text-sm); }
@media (prefers-reduced-motion: reduce) { .wt-disc i { animation: none; } }
</style>
