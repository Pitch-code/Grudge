<script setup lang="ts">
import { computed } from 'vue'
import SuitMark from './SuitMark.vue'
import { rankOf, suitOf, type CardId } from '../../../../shared/eights/engine'

/**
 * MercyDeck's own playing card. Bone stock with one cut corner, the suit as a
 * large off-centre mark, and an ink colour per suit so spades and clubs, or
 * hearts and diamonds, are never confused on a small phone. Eights are the
 * black and gold cards. Set the size with --card-w on a parent.
 */
const props = defineProps<{ card?: CardId; back?: boolean; plain?: boolean }>()
const suit = computed(() => (props.card ? suitOf(props.card) : 'S'))
const rank = computed(() => (props.card ? rankOf(props.card) : 'A'))
const court = computed(() => ['J', 'Q', 'K'].includes(rank.value))
</script>

<template>
  <span v-if="back || !card" class="pc pc--back" aria-hidden="true">
    <span class="back-frame"><SuitMark suit="S" /><SuitMark suit="H" /><SuitMark suit="C" /><SuitMark suit="D" /></span>
  </span>
  <span v-else class="pc" :class="[`pc--${suit}`, { 'pc--eight': rank === '8' && !plain, 'pc--ten': rank === '10' }]" aria-hidden="true">
    <span class="corner"><b>{{ rank }}</b><SuitMark :suit="suit" /></span>
    <template v-if="rank === '8' && !plain">
      <span class="wild"><SuitMark suit="S" class="w-s" /><SuitMark suit="H" class="w-h" /><SuitMark suit="C" class="w-c" /><SuitMark suit="D" class="w-d" /></span>
    </template>
    <template v-else-if="court">
      <!-- Courts are weapons and crowns, not portraits. -->
      <svg class="court" viewBox="0 0 60 60" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
        <template v-if="rank === 'J'">
          <path d="M14 8 42 44M46 8 18 44M36 48l10-8M24 48l-10-8" />
          <path d="M14 8l1 9 6 0zM46 8l-1 9-6 0z" fill="currentColor" />
          <path d="M42 45l6 7M18 45l-6 7" stroke-width="5" />
        </template>
        <template v-else-if="rank === 'Q'">
          <path d="M8 22c6 4 10 2 13-7 3 8 6 10 9 10s6-2 9-10c3 9 7 11 13 7l-6 22H14z" fill="currentColor" fill-opacity=".16" />
          <path d="M14 51h32" stroke-width="4" />
          <path d="M30 29l5 6-5 6-5-6z" fill="currentColor" />
          <circle cx="21" cy="11" r="2.5" fill="currentColor" /><circle cx="39" cy="11" r="2.5" fill="currentColor" />
        </template>
        <template v-else>
          <path d="M9 14l11 12L30 7l10 19 11-12-4 30H13z" fill="currentColor" fill-opacity=".16" />
          <path d="M13 51h34" stroke-width="5" />
          <path d="M22 37h16M30 31v12" stroke-width="4" />
        </template>
      </svg>
    </template>
    <span v-else class="mark"><SuitMark :suit="suit" /></span>
    <span class="foot">{{ rank }}</span>
  </span>
</template>

<style scoped>
.pc {
  --w: var(--card-w, 72px);
  position: relative;
  display: block;
  flex: none;
  width: var(--w);
  height: calc(var(--w) * 1.42);
  overflow: hidden;
  border-radius: calc(var(--w) * 0.11);
  border-top-right-radius: calc(var(--w) * 0.26);
  background: linear-gradient(160deg, #fbf7ee 0%, #efe7d6 100%);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.35), 0 3px 8px rgba(0, 0, 0, 0.45);
  color: var(--ink);
  font-family: var(--font-body);
  user-select: none;
}
.pc::before {
  content: '';
  position: absolute;
  inset: 0 0 0 auto;
  width: 58%;
  background: var(--ink);
  opacity: 0.09;
  clip-path: polygon(62% 0, 100% 0, 100% 100%, 0 100%);
}
.pc--S { --ink: #1b1f2a; }
.pc--H { --ink: #c8102e; }
.pc--C { --ink: #0b6b46; }
.pc--D { --ink: #b34700; }

.corner {
  position: absolute;
  z-index: 1;
  top: calc(var(--w) * 0.05);
  left: calc(var(--w) * 0.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: calc(var(--w) * 0.22);
}
.corner b { font-size: calc(var(--w) * 0.36); font-weight: 700; line-height: 1; }
.pc--ten .corner b { letter-spacing: -0.1em; margin-left: -0.08em; }

.mark, .court, .wild { position: absolute; }
.mark { right: calc(var(--w) * 0.08); bottom: calc(var(--w) * 0.2); font-size: calc(var(--w) * 0.6); }
.court { right: calc(var(--w) * 0.05); bottom: calc(var(--w) * 0.22); width: calc(var(--w) * 0.7); }
.foot {
  position: absolute;
  right: calc(var(--w) * 0.08);
  bottom: calc(var(--w) * 0.03);
  font-size: calc(var(--w) * 0.14);
  font-weight: 700;
  line-height: 1.2;
  opacity: 0.75;
}

.pc--eight {
  --ink: #f2cf7e;
  background: linear-gradient(160deg, #26272c 0%, #0d0e11 100%);
  box-shadow: inset 0 0 0 calc(var(--w) * 0.022) #c9993f, 0 3px 8px rgba(0, 0, 0, 0.5);
}
.wild {
  right: calc(var(--w) * 0.1);
  bottom: calc(var(--w) * 0.24);
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(var(--w) * 0.04);
  font-size: calc(var(--w) * 0.27);
}
.w-s { color: #e9e6df; }
.w-h { color: #ff4d61; }
.w-c { color: #3ecf8e; }
.w-d { color: #ff9a3d; }

.pc--back {
  background: linear-gradient(150deg, #7a1420 0%, #3a0a12 100%);
  padding: calc(var(--w) * 0.08);
}
.pc--back::before { display: none; }
.back-frame {
  display: grid;
  grid-template-columns: 1fr 1fr;
  place-content: center;
  place-items: center;
  gap: calc(var(--w) * 0.08);
  width: 100%;
  height: 100%;
  border: calc(var(--w) * 0.02) solid rgba(242, 207, 126, 0.55);
  border-radius: calc(var(--w) * 0.05);
  border-top-right-radius: calc(var(--w) * 0.18);
  background: repeating-linear-gradient(45deg, rgba(0, 0, 0, 0.2) 0 3px, transparent 3px 9px);
  color: #f2cf7e;
  font-size: calc(var(--w) * 0.24);
}
</style>
