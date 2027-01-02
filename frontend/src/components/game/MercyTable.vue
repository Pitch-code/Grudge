<script setup lang="ts">
/**
 * The Mercy table: everyone seated round a red felt table, arrows showing which
 * way play goes and a NEXT tag on whoever follows. The piles go in the default
 * slot and each player's chip in the `seat` slot.
 */
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { mercyLayout, seatedIds } from './mercyLayout'

const props = defineProps<{
  /** Opponents in seat order, starting with the one after you. */
  opponents: { id: string; cards: number; out: boolean }[]
  /** Your own id when you have a seat; absent for someone watching. */
  you?: string
  currentId?: string | null
  nextId?: string | null
  direction: number
  /** Whose turn it is, for the +N tile when they have no seat on screen. */
  currentName?: string
}>()
defineEmits<{ more: [] }>()

const root = ref<HTMLElement | null>(null)
const size = ref({ w: 390, h: 520, rail: 0 })
let watcher: ResizeObserver | undefined
function measure() {
  const el = root.value
  if (!el) return
  // Wide screens keep the game's side panel on the left; seats stay clear of it.
  size.value = { w: el.clientWidth, h: el.clientHeight, rail: window.innerWidth > 768 ? 128 : 0 }
}
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    watcher = new ResizeObserver(measure)
    watcher.observe(root.value)
  }
})
onUnmounted(() => watcher?.disconnect())

const layout = computed(() => mercyLayout(size.value.w, size.value.h, props.opponents.length, size.value.rail))
const seated = computed(() => seatedIds(props.opponents.map(o => o.id), layout.value.capacity))
const byId = computed(() => new Map(props.opponents.map(o => [o.id, o])))
const places = computed(() => seated.value.shown.map((id, i) => ({
  id,
  spot: layout.value.spots[i]!,
  cards: id ? byId.value.get(id)!.cards : 0,
  out: id ? byId.value.get(id)!.out : false,
})))
const hiddenHasTurn = computed(() => !!props.currentId && seated.value.hidden.includes(props.currentId))
const hiddenHasNext = computed(() => !!props.nextId && seated.value.hidden.includes(props.nextId))

/** The two curved arrows round the piles, drawn clockwise and mirrored for a Reverse. */
const arrows = computed(() => {
  const { w, h } = size.value
  const p = layout.value.pit
  const pw = w - p.left - p.right
  const ph = h - p.top - p.bottom
  const cx = p.left + pw / 2
  const cy = p.top + ph / 2 - 6
  const rx = Math.max(100, Math.min(pw / 2 - 12, 290))
  const ry = Math.max(60, Math.min(ph / 2 - 14, 190))
  // Half the ribbon's width at its thick end: slimmer on a phone.
  const half = Math.max(8, Math.min(rx * 0.055, 14))
  const point = (deg: number, off: number) => {
    const t = (deg * Math.PI) / 180
    const nx = ry * Math.cos(t)
    const ny = rx * Math.sin(t)
    const len = Math.hypot(nx, ny)
    return `${(rx * Math.cos(t) + (off * nx) / len).toFixed(1)} ${(ry * Math.sin(t) + (off * ny) / len).toFixed(1)}`
  }
  const arcs = [[-56, 40], [124, 220]].map(([from, to]) => {
    const steps = 24
    const angles = Array.from({ length: steps + 1 }, (_, i) => from! + ((to! - from!) * i) / steps)
    // A ribbon that grows from a fine tail into the arrowhead.
    const width = (i: number) => 1 + (half - 1) * (i / steps)
    const outer = angles.map((d, i) => point(d, width(i)))
    const inner = angles.map((d, i) => point(d, -width(i))).reverse()
    const t = (to! * Math.PI) / 180
    const angle = (Math.atan2(ry * Math.cos(t), -rx * Math.sin(t)) * 180) / Math.PI
    return {
      ribbon: `M ${[...outer, ...inner].join(' L ')} Z`,
      line: `M ${angles.map(d => point(d, 0)).join(' L ')}`,
      head: `translate(${point(to!, 0)}) rotate(${angle}) scale(${(half / 10).toFixed(2)})`,
    }
  })
  return { cx, cy, arcs, right: cx + rx + half * 3 }
})
/** Where the line about the last card goes: wherever this screen has bare felt. */
const tip = computed(() => {
  const { w, h } = size.value
  const a = arrows.value
  const place = (left: number, top: number, width: number, transform: string) =>
    ({ left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, width: `${Math.round(width)}px`, transform })
  // Wide screens: beside the right-hand arrow, short of the seats at the edge.
  const beside = w - a.right - 140
  if (beside >= 190 && h >= 300) return place(a.right + 12, a.cy, Math.min(300, beside), 'translateY(-50%)')
  // A phone on its side: the corner above the table, next to YOUR TURN.
  if (h < 300 && w >= 600) return place(w - 8, -40, Math.min(300, w / 2 - 96), 'translateX(-100%)')
  // A tall phone: between the counters and your own name plate.
  if (h >= 420) return place(a.cx, h - 46, Math.min(340, w - 20), 'translate(-50%, -100%)')
  // A small phone: over the top seat, so no card is covered.
  return place(a.cx, 6, Math.min(340, w - 20), 'translateX(-50%)')
})
function fan(n: number) {
  const count = Math.min(6, Math.max(0, n))
  return Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * 11)
}
</script>

<template>
  <div ref="root" class="mt" :class="{ compact: layout.compact, small: layout.small, tiny: layout.tiny }" :style="{ '--seat-w': `${layout.seatW}px`, '--pit-top': `${layout.pit.top}px`, '--pit-right': `${layout.pit.right}px`, '--pit-bottom': `${layout.pit.bottom}px`, '--pit-left': `${layout.pit.left}px`, '--rail': `${size.rail}px` }">
    <div class="mt-board" aria-hidden="true"><div class="mt-cloth" /></div>

    <svg class="mt-arrows" :class="{ reversed: direction === -1 }" aria-hidden="true">
      <defs>
        <linearGradient id="mt-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff3c4" />
          <stop offset="0.45" stop-color="#ffc93c" />
          <stop offset="1" stop-color="#c9820f" />
        </linearGradient>
      </defs>
      <g :transform="`translate(${arrows.cx} ${arrows.cy}) scale(${direction === -1 ? -1 : 1} 1)`">
        <g v-for="(a, i) in arrows.arcs" :key="i" class="mt-arrow">
          <path class="mt-arc" :d="a.ribbon" />
          <path class="mt-flow" :d="a.line" />
          <g :transform="a.head">
            <path class="mt-head" d="M -8 -21 L 28 0 L -8 21 L 1 0 Z" />
            <path class="mt-shine" d="M -3 -13 L 19 0 L 5 0 Z" />
          </g>
        </g>
      </g>
    </svg>
    <span class="mt-sr" role="status">Play goes {{ direction === -1 ? 'anticlockwise' : 'clockwise' }}</span>

    <slot />

    <!-- A short line about the last card, kept clear of every hand of cards. -->
    <div class="mt-tip" :style="tip">
      <slot name="tip" />
    </div>

    <div
      v-for="(p, i) in places" :key="p.id ?? 'more'" class="mt-seat" :class="{ turn: p.id && p.id === currentId }"
      :style="{ left: `${p.spot.x}px`, top: `${p.spot.y}px`, zIndex: 7 + (p.id && p.id === nextId ? 4 : 0) + (p.id === currentId ? 2 : 0) + (i % 2) }"
    >
      <span v-if="p.id && p.id === nextId" class="mt-next">NEXT</span>
      <template v-if="p.id">
        <slot name="seat" :id="p.id" />
        <span v-if="!p.out && !layout.compact && !layout.small" class="mt-fan" aria-hidden="true">
          <i v-for="(deg, k) in fan(p.cards)" :key="k" :style="{ transform: `rotate(${deg}deg)` }" />
        </span>
      </template>
      <button v-else type="button" class="mt-more" data-seat="more" :aria-label="`Show all players. ${seated.hidden.length} more`" @click="$emit('more')">
        <b>+{{ seated.hidden.length }}</b>
        <span v-if="hiddenHasTurn" class="turn-flash">{{ currentName }}</span>
        <span v-else-if="hiddenHasNext">NEXT</span>
        <span v-else>players</span>
      </button>
    </div>

    <div v-if="you" class="mt-you" :class="{ turn: you === currentId }">
      <span v-if="you === nextId" class="mt-next">YOU'RE NEXT</span>
      <slot name="seat" :id="you" />
    </div>
  </div>
</template>

<style scoped>
.mt { position: relative; z-index: var(--z-cards); flex: 1 1 0; min-height: 0; width: 100%; }
.mt-board { position: absolute; inset: 4px 6px 16px calc(var(--rail) + 6px); padding: 9px; border-radius: 44% / 26%; background: linear-gradient(160deg, #6a3a1c, #2b160b 30%, #1a0d07 65%, #5a3018); box-shadow: 0 0 0 2px #b9872f, 0 22px 48px rgba(0, 0, 0, 0.75), inset 0 2px 2px rgba(255, 255, 255, 0.25); }
.mt.compact .mt-board { border-radius: 110px / 50%; padding: 6px; }
@media (min-width: 900px) { .mt-board { border-radius: 250px / 50%; } }
.mt-cloth { width: 100%; height: 100%; border: 3px solid #d9a94a; border-radius: inherit; background: radial-gradient(ellipse at 50% 55%, #b21f2e 0%, #76101c 48%, #2e040a 100%); box-shadow: inset 0 0 50px rgba(0, 0, 0, 0.65); }

.mt-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.mt-arrows { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.mt-arrow { filter: drop-shadow(0 4px 5px rgba(0, 0, 0, 0.55)) drop-shadow(0 0 9px rgba(255, 190, 50, 0.55)); }
.mt-arc { fill: url(#mt-gold); stroke: #6d4210; stroke-width: 1.5; stroke-linejoin: round; }
.mt-flow { fill: none; stroke: #fffdf2; stroke-width: 3; stroke-linecap: round; stroke-dasharray: 1 23; opacity: 0.9; animation: mt-flow 0.9s linear infinite; }
.mt-head { fill: url(#mt-gold); stroke: #6d4210; stroke-width: 1.6; stroke-linejoin: round; }
.mt-shine { fill: rgba(255, 255, 255, 0.55); }
@keyframes mt-flow { to { stroke-dashoffset: -24; } }

.mt-tip { position: absolute; z-index: 20; pointer-events: none; }

/* The piles fill the whole table area and keep clear of the seats with padding. */
.mt :deep(.battle-pit) { position: absolute; inset: 0; padding: var(--pit-top) var(--pit-right) var(--pit-bottom) var(--pit-left); gap: var(--spacing-2); overflow: visible; }
.mt :deep(.pit-surface), .mt :deep(.pit-hatching) { display: none; }
.mt :deep(.pit-danger-gradient) { display: none; }
/* The arrows on the table say which way play goes. */
.mt :deep(.rail-direction), .mt :deep(.pit-hud-mobile .hud-cell[role='img']) { display: none; }

.mt-seat { position: absolute; display: flex; flex-direction: column; align-items: center; width: var(--seat-w); transform: translate(-50%, -50%); }
.mt-you { position: absolute; left: calc(50% + var(--rail) / 2); bottom: 2px; z-index: 8; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; }
.mt-next { position: relative; z-index: 3; margin-bottom: -4px; padding: 1px 9px; border: 1px solid #6d4210; border-radius: var(--radius-pill); background: linear-gradient(180deg, #ffe27a, #e8a21c); color: #241302; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; white-space: nowrap; box-shadow: 0 3px 8px rgba(0, 0, 0, 0.5); }
.mt-seat .mt-next { position: absolute; top: -12px; }

/* Player chips stand upright at the table: portrait, name, cards. */
.mt-seat :deep(.opponent-card) { flex-direction: column; gap: 2px; width: var(--seat-w); min-height: 0; padding: 0; border: none; border-radius: 12px; background: none; box-shadow: none; animation: none; }
.mt-seat :deep(.opponent-info) { align-items: center; width: 100%; }
.mt-seat :deep(.name), .mt-you :deep(.name) { align-self: center; max-width: 100%; padding: 2px 8px; border: 1px solid rgba(233, 189, 85, 0.6); border-radius: 7px; background: linear-gradient(180deg, #2a1c3f, #160d26); color: #fff; font-size: var(--text-xs); font-weight: 700; letter-spacing: 0.05em; }
.mt-seat :deep(.rank) { padding: 0 6px; border-radius: 4px; background: rgba(8, 4, 8, 0.75); font-size: 9px; letter-spacing: 0.1em; }
.mt-seat :deep(.card-count), .mt-you :deep(.card-count) { align-self: center; padding: 0 8px; border-radius: var(--radius-pill); background: rgba(8, 4, 8, 0.85); font-size: var(--text-xs); white-space: nowrap; }
.mt-seat :deep(.eliminated-text) { background: var(--color-alert); }
.mt-seat :deep(.timeout-pip) { align-self: center; background: rgba(8, 4, 8, 0.85); }
.mt-seat :deep(.opp-kick-btn) { right: calc(50% - 40px); top: -4px; }
.mt-seat :deep(.opp-voice-btn) { left: calc(50% - 40px); top: -4px; }
/* Real names need the room more than capitals do. */
.mt-seat :deep(.name) { max-width: calc(var(--seat-w) + 14px); padding: 2px 5px; font-size: 11px; letter-spacing: 0; text-transform: none; }
.mt-seat :deep(.opponent-info) { overflow: visible; }
.mt.compact .mt-seat :deep(.opponent-card) { flex-direction: row; gap: 6px; }
.mt.compact .mt-seat :deep(.opponent-info) { align-items: flex-start; }
.mt.compact .mt-seat :deep(.rank) { display: none; }
.mt.compact .mt-seat :deep(.name) { max-width: 70px; }

.mt.small :deep(.seat-portrait) { width: 40px; height: 40px; }
.mt.small .mt-seat :deep(.rank) { display: none; }
.mt.small .mt-seat :deep(.name) { max-width: calc(var(--seat-w) + 6px); font-size: 10px; }

.mt.tiny .mt-you :deep(.opponent-card) { display: none; }
.mt.tiny .mt-more { min-height: 50px; }
.mt.tiny .mt-seat .mt-next { left: -6px; top: -6px; padding: 0 5px; font-size: 9px; }
.mt.compact.tiny .mt-seat :deep(.name) { max-width: 80px; }

.mt-you :deep(.opponent-card) { min-height: 0; gap: 8px; padding: 3px 12px 3px 3px; background: rgba(8, 4, 8, 0.8); border-color: rgba(233, 189, 85, 0.6); }
.mt-you :deep(.rank) { display: none; }

.mt-fan { position: relative; display: block; width: 1px; height: 22px; margin-top: 1px; }
.mt-fan i { position: absolute; left: -9px; top: 0; width: 18px; height: 25px; border: 1.5px solid #fff; border-radius: 3px; background: radial-gradient(circle, #e8283a 0 34%, #17121a 36%); transform-origin: 50% 160%; box-shadow: 0 2px 4px rgba(0, 0, 0, 0.5); }

.mt-more { display: flex; flex-direction: column; align-items: center; gap: 2px; min-width: 64px; min-height: 64px; justify-content: center; padding: 4px 8px; border: 2px solid #d9a94a; border-radius: 16px; background: #1b1026; color: #fff; font: inherit; font-size: var(--text-xs); cursor: pointer; }
.mt-more b { font-size: var(--text-lg); color: #ffd873; }
@media (prefers-reduced-motion: reduce) { .mt-flow { animation: none; } }
</style>
