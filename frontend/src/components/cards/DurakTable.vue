<script setup lang="ts">
/** Durak on the shared table: the pile and trump, the attack and defence, the cleared cards. */
import { computed } from 'vue'
import CardTable from './CardTable.vue'
import PlayingCard from '../eights/PlayingCard.vue'
import SuitMark from '../eights/SuitMark.vue'
import { useCardGame } from '../../composables/useCardGame'
import { rankOf, suitOf, type CardId } from '../../../../shared/cards/deck'
import type { TableView } from '../../../../shared/cards/table'
import { power, type DurakView } from '../../../../shared/durak/engine'

const props = defineProps<{ view: TableView<DurakView> }>()
const emit = defineEmits<{ leave: [] }>()
const { act } = useCardGame('durak')

const SUIT_ORDER = ['C', 'D', 'S', 'H']
const SUIT_WORD: Record<string, string> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' }
const RANK_WORD: Record<string, string> = { A: 'ace', J: 'jack', Q: 'queen', K: 'king' }
const cardName = (c: CardId) => `${RANK_WORD[rankOf(c)] ?? rankOf(c)} of ${SUIT_WORD[suitOf(c)]}`

const g = computed(() => props.view.game!)
const playing = computed(() => props.view.status === 'playing')
const mine = computed(() => playing.value && props.view.me >= 0 && g.value.turn === props.view.me)
/** Trumps last, so they sit together at the right. */
const weight = (c: CardId) => (suitOf(c) === g.value.trump ? 500 : SUIT_ORDER.indexOf(suitOf(c)) * 20) + power(c)
const hand = computed(() => [...props.view.hand].sort((a, b) => weight(a) - weight(b)))
const playable = computed(() => (mine.value ? g.value.legal : []))

const idAt = (i: number) => props.view.order[i] ?? ''
const nameAt = (i: number) => (i === props.view.me ? 'You' : props.view.seats.find(s => s.id === idAt(i))?.name.replace(/^BOT /, '') ?? 'Player')

function tap(c: CardId) {
  if (playable.value.includes(c)) act({ kind: 'play', card: c })
}

const action = computed(() => {
  if (!mine.value) return null
  if (g.value.canTake) return { label: 'Take', disabled: false, run: () => act({ kind: 'take' }) }
  if (g.value.canDone) return { label: 'Done', disabled: false, run: () => act({ kind: 'done' }) }
  return null
})

const prompt = computed(() => {
  const v = g.value
  if (!playing.value) return ''
  if (props.view.me < 0) return 'You are in from the next deal.'
  if (v.phase === 'show') {
    const me = v.defender === props.view.me
    return v.taking ? `${nameAt(v.defender)} ${me ? 'take' : 'takes'} the cards` : `${nameAt(v.defender)} held. Cleared`
  }
  if (mine.value) {
    if (v.phase === 'attack') return 'Your attack. Play any card'
    if (v.phase === 'defend') {
      const on = v.table.find(p => !p.d)!.a
      return v.legal.length ? `Beat the ${cardName(on)}, or take` : `You cannot beat the ${cardName(on)}`
    }
    if (!v.legal.length) return 'Nothing to add'
    return v.taking ? `${nameAt(v.defender)} is taking. Add more?` : 'Add a card, or Done'
  }
  if (v.out.includes(props.view.me)) return 'You are out. Watching the rest'
  if (v.phase === 'attack') return `${nameAt(v.turn)} is attacking`
  if (v.phase === 'defend') return `${nameAt(v.turn)} is defending`
  return `${nameAt(v.turn)} may add`
})

const notes = computed(() => Object.fromEntries(props.view.seats.map(s => {
  const i = props.view.order.indexOf(s.id)
  const v = g.value
  const role = i < 0 ? '' : v.out.includes(i) ? 'Out' : !playing.value ? '' : i === v.defender ? (v.taking ? 'Taking' : 'Defends') : i === v.attacker ? 'Attacks' : ''
  const strikes = props.view.length === 'match' ? '✕'.repeat(s.score) : ''
  return [s.id, [role, strikes].filter(Boolean).join(' · ')]
})))

/** Cleared cards go to the discard heap; taken cards to the taker. */
function exitTo(card: CardId, before: TableView<DurakView>): string | null {
  const b = before.game
  if (!b || !b.table.some(p => p.a === card || p.d === card)) return null
  return b.taking ? before.order[b.defender] ?? null : 'discard'
}

/**
 * Where things sit on the cloth. A phone on its side has one row; otherwise the
 * pile and heap go above the bout on a tall table, and beside it on a wide one.
 */
function layout(oval: { rx: number; ry: number }) {
  const n = g.value.table.length
  const flat = oval.ry < 110
  const wide = !flat && oval.rx > oval.ry * 1.15
  const w = flat ? 32 : Math.round(Math.max(36, Math.min(64, (oval.rx * 2 - 110) / 4.4)))
  const cols = flat ? Math.max(1, n) : Math.min(3, Math.max(1, n))
  const rows = Math.ceil(Math.max(1, n) / cols)
  const stepX = w * 1.42
  const stepY = w * 1.8
  const at = (i: number) => {
    const row = Math.floor(i / cols)
    const inRow = Math.min(cols, n - row * cols)
    return { left: `${((i % cols) - (inRow - 1) / 2) * stepX}px`, top: `${(row - (rows - 1) / 2) * stepY + (flat || wide ? 0 : 12)}px` }
  }
  const side = flat ? { x: oval.rx * 0.6, y: 0 } : wide ? { x: oval.rx * 0.62, y: 0 } : { x: oval.rx * 0.36, y: -oval.ry * 0.5 }
  return { w, at, stock: { left: `${-side.x}px`, top: `${side.y}px` }, heap: { left: `${side.x}px`, top: `${side.y}px` }, hint: { top: `${flat ? oval.ry * 0.55 : oval.ry * 0.5}px` }, flat }
}
</script>

<template>
  <CardTable
    game="durak" :view="view" :hand="hand" :playable="playable" :active="mine" :picked="[]" :marked="[]"
    :prompt="prompt" :stuck="mine && g.canTake && !g.legal.length ? 'You cannot beat it. Tap Take.' : ''" :action="action" :notes="notes" :exit-to="exitTo" :fresh="g.table.length === 0 && g.discarded === 0" @card="tap" @leave="emit('leave')"
  >
    <template #center="{ oval }">
      <div v-for="l in [layout(oval)]" :key="0" class="dt" :style="{ '--card-w': `${l.w}px` }">
        <div class="dt-stock" :style="l.stock" data-spot="stock" :aria-label="`${g.stock} cards in the pile, trumps are ${SUIT_WORD[g.trump]}`">
          <span v-if="g.trumpCard" class="dt-trump" :data-fly="g.trumpCard" data-zone="stock"><PlayingCard :card="g.trumpCard" plain /></span>
          <span v-if="g.stock > 1" class="dt-back"><PlayingCard back /></span>
          <span v-if="!g.stock" class="dt-suit" :class="{ red: g.trump === 'H' || g.trump === 'D' }"><SuitMark :suit="g.trump" /></span>
          <b v-if="g.stock" class="dt-count">{{ g.stock }}</b>
        </div>
        <div class="dt-heap" :style="l.heap" data-spot="discard" aria-hidden="true">
          <template v-if="g.discarded"><span class="dt-back a"><PlayingCard back /></span><span class="dt-back b"><PlayingCard back /></span></template>
        </div>
        <div v-for="(p, i) in g.table" :key="p.a" class="dt-pair" :style="l.at(i)">
          <span class="dt-a" :class="{ open: !p.d }" :data-fly="p.a" data-zone="table" :data-from="idAt(p.by)"><PlayingCard :card="p.a" plain /></span>
          <span v-if="p.d" class="dt-d" :data-fly="p.d" data-zone="table" :data-from="idAt(g.defender)"><PlayingCard :card="p.d" plain /></span>
        </div>
        <p v-if="!g.table.length && !l.flat" class="dt-hint" :style="l.hint">Trumps: {{ SUIT_WORD[g.trump] }}</p>
      </div>
    </template>
  </CardTable>
</template>

<style scoped>
.dt { position: relative; width: 0; height: 0; }
.dt-stock, .dt-heap, .dt-pair { position: absolute; width: var(--card-w); height: calc(var(--card-w) * 1.42); transform: translate(-50%, -50%); }
.dt-stock > span, .dt-heap > span, .dt-pair > span { position: absolute; left: 0; top: 0; }
.dt-trump { transform: translateX(calc(var(--card-w) * 0.42)) rotate(90deg); }
.dt-count { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); min-width: 26px; padding: 1px 6px; border-radius: var(--radius-pill); background: rgba(8, 8, 14, 0.88); border: 1px solid var(--accent); font-size: var(--text-sm); text-align: center; font-variant-numeric: tabular-nums; }
.dt-suit { display: grid; place-items: center; width: 100%; height: 100%; border: 2px dashed rgba(255, 255, 255, 0.25); border-radius: calc(var(--card-w) * 0.11); font-size: calc(var(--card-w) * 0.6); color: #e9e9f2; }
.dt-suit.red { color: #ff6b81; }
.dt-suit :deep(svg) { width: 62%; height: auto; }
.dt-back.a { transform: rotate(-9deg); opacity: 0.6; }
.dt-back.b { transform: rotate(14deg); opacity: 0.6; }
.dt-a { border-radius: calc(var(--card-w) * 0.11); transform: rotate(-4deg); }
.dt-a.open { box-shadow: 0 0 0 2px var(--accent), 0 0 18px var(--accent); }
.dt-d { transform: translate(28%, 18%) rotate(9deg); filter: drop-shadow(0 4px 6px rgba(0, 0, 0, 0.5)); }
.dt-hint { position: absolute; left: 0; width: 180px; transform: translate(-50%, -50%); text-align: center; font-size: var(--text-sm); color: rgba(255, 255, 255, 0.75); }
</style>
