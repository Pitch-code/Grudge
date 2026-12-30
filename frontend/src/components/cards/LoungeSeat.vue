<script setup lang="ts">
/** One player on the premium table: portrait in a gold ring, card badge, name plate and score. */
import { WifiOff } from 'lucide-vue-next'
import LoungeFace from './LoungeFace.vue'
import type { SeatView } from '../../../../shared/cards/table'

defineProps<{
  seat: SeatView
  you: boolean
  turn: boolean
  flash: boolean
  cards: number
  note?: string
  say?: string
  speaking: boolean
  /** How much of your turn clock is left, 0 to 1. */
  left: number
  /** Portrait beside the plates, where height is short. */
  side?: boolean
}>()
</script>

<template>
  <div class="ls" :class="{ on: turn, away: !seat.connected, side }">
    <span v-if="say" class="ls-say">{{ say }}</span>
    <span class="ls-pic">
      <span class="ct-disc ls-ring" :data-speaking="speaking || undefined" :style="{ '--left': left }">
        <span class="ls-face"><WifiOff v-if="!seat.connected" :size="20" :stroke-width="2" aria-label="Away" /><LoungeFace v-else :uid="seat.id" :name="seat.name" /></span>
      </span>
      <span class="ls-badge" :aria-label="`${cards} cards`">{{ cards }}</span>
    </span>
    <span class="ls-plates">
      <span class="ls-name" :class="{ 'turn-flash': flash }"><span>{{ you ? 'You' : seat.name.replace(/^BOT /, '') }}</span></span>
      <span v-if="note" class="ls-note">{{ note }}</span>
    </span>
  </div>
</template>

<style scoped>
.ls { position: relative; display: flex; flex-direction: column; align-items: center; width: var(--seat-w, 92px); }
.ls-pic { position: relative; display: block; }
.ls-ring { display: block; width: var(--face, 54px); height: var(--face, 54px); padding: 3px; border-radius: 50%; background: linear-gradient(160deg, #ffe9a3, #b8862b 45%, #6d4a12 70%, #f3cf6f); box-shadow: 0 6px 16px rgba(0, 0, 0, 0.6); }
.ls.on .ls-ring { background: conic-gradient(#ffe27a calc(var(--left) * 360deg), rgba(255, 255, 255, 0.18) 0); animation: ls-glow 1.3s ease-in-out infinite; }
@keyframes ls-glow { 50% { box-shadow: 0 0 24px 4px rgba(255, 214, 90, 0.85); } }
.ls-face { display: grid; place-items: center; width: 100%; height: 100%; overflow: hidden; border-radius: 50%; background: #241a2e; color: #fff; }
.ls-ring[data-speaking] { outline: 3px solid var(--color-neon-green); outline-offset: 2px; }
.ls-badge { position: absolute; left: -10px; top: -4px; display: grid; place-items: center; width: 25px; height: 25px; border: 1.5px solid #e9bd55; border-radius: 9px; background: #14101a; color: #ffe7a6; font-size: var(--text-xs); font-weight: 700; font-variant-numeric: tabular-nums; box-shadow: 0 3px 8px rgba(0, 0, 0, 0.6); }
.ls-plates { display: flex; flex-direction: column; align-items: center; max-width: 100%; }
.ls-name { display: flex; justify-content: center; width: var(--seat-w, 92px); margin-top: -5px; z-index: 1; padding: 1px 8px; border: 1px solid rgba(233, 189, 85, 0.55); border-radius: 7px; background: linear-gradient(180deg, #3b2670, #1d1240); font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.03em; white-space: nowrap; }
.ls-name span { overflow: hidden; text-overflow: ellipsis; }
.ls-note { max-width: calc(var(--seat-w, 92px) + 34px); margin-top: -1px; padding: 1px 8px; overflow: hidden; border-radius: 0 0 8px 8px; background: rgba(10, 8, 14, 0.9); color: #ead9ae; font-size: var(--text-xs); white-space: nowrap; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.ls.away { opacity: 0.55; }
.ls.side { flex-direction: row; gap: 6px; width: auto; }
.ls.side .ls-plates { align-items: stretch; }
.ls.side .ls-name { margin-top: 0; }
.ls.side .ls-note { max-width: 180px; border-radius: 0 0 8px 8px; text-align: center; }
.ls-say { position: absolute; top: 100%; left: 50%; z-index: 30; transform: translate(-50%, 2px); width: max-content; max-width: 130px; padding: 4px 9px; border-radius: 12px; background: #fff; color: #14110a; font-size: var(--text-xs); font-weight: 600; line-height: 1.25; text-align: center; overflow-wrap: anywhere; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5); pointer-events: none; }
</style>
