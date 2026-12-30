<script setup lang="ts">
/** Shed on the shared table: the pile, the draw stock and everyone's two rows of table cards. */
import { computed, onUnmounted, ref, watch } from 'vue'
import CardTable from './CardTable.vue'
import PlayingCard from '../eights/PlayingCard.vue'
import { useCardGame } from '../../composables/useCardGame'
import { rankOf, suitOf, type CardId } from '../../../../shared/cards/deck'
import type { TableView } from '../../../../shared/cards/table'
import { value, type ShedView } from '../../../../shared/shed/engine'

const props = defineProps<{ view: TableView<ShedView> }>()
const emit = defineEmits<{ leave: [] }>()
const { act } = useCardGame('shed')

const SUIT_WORD: Record<string, string> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' }
const cardName = (c: CardId) => `${rankOf(c)} of ${SUIT_WORD[suitOf(c)]}`

const g = computed(() => props.view.game!)
const me = computed(() => props.view.me)
const playing = computed(() => props.view.status === 'playing')
const swapping = computed(() => playing.value && g.value.phase === 'swap' && me.value >= 0 && !g.value.ready[me.value])
const mine = computed(() => playing.value && g.value.phase === 'play' && g.value.turn === me.value && me.value >= 0)

/** While swapping, the choice is yours alone until you say Ready. */
const chosen = ref<CardId[]>([])
const picked = ref<CardId[]>([])
watch(() => `${props.view.round}:${swapping.value}`, () => {
  picked.value = []
  chosen.value = swapping.value ? [...g.value.up[me.value]!] : []
}, { immediate: true })
watch(() => `${mine.value}:${props.view.key}`, () => { if (!swapping.value) picked.value = [] })

const myUp = computed(() => (me.value < 0 ? [] : swapping.value ? chosen.value : g.value.up[me.value] ?? []))
/** Low to high, with the specials at the right. */
const weight = (c: CardId) => (rankOf(c) === '2' ? 20 : rankOf(c) === '10' ? 21 : value(c))
const hand = computed(() => {
  const held = swapping.value
    ? [...props.view.hand, ...g.value.up[me.value]!].filter(c => !chosen.value.includes(c))
    : props.view.hand
  return [...held].sort((a, b) => weight(a) - weight(b))
})
const fromUp = computed(() => mine.value && g.value.zone === 'up')
const playable = computed(() => (swapping.value ? hand.value : mine.value && g.value.zone === 'hand' ? g.value.legal : []))

/** One card of a rank plays at a tap; with more, pick which and press Play. */
function choose(c: CardId) {
  const same = g.value.legal.filter(x => rankOf(x) === rankOf(c))
  if (same.length === 1) act({ kind: 'play', cards: [c] })
  else if (picked.value.includes(c)) picked.value = picked.value.filter(x => x !== c)
  else picked.value = [...picked.value.filter(x => rankOf(x) === rankOf(c)), c]
}
function trade(handCard: CardId, upCard: CardId) {
  chosen.value = chosen.value.map(x => (x === upCard ? handCard : x))
  picked.value = []
}
function tapHand(c: CardId) {
  if (swapping.value) {
    const first = picked.value[0]
    if (first && chosen.value.includes(first)) trade(c, first)
    else picked.value = first === c ? [] : [c]
  } else if (g.value.legal.includes(c)) choose(c)
}
function tapUp(c: CardId) {
  if (swapping.value) {
    const first = picked.value[0]
    if (first && hand.value.includes(first)) trade(first, c)
    else picked.value = first === c ? [] : [c]
  } else if (fromUp.value && g.value.legal.includes(c)) choose(c)
}
const canFlip = computed(() => mine.value && g.value.zone === 'down')
/** A blind card is flipped once, however fast it is tapped. */
let flippedAt = ''
function flip(i: number) {
  if (!canFlip.value || flippedAt === props.view.key) return
  flippedAt = props.view.key
  act({ kind: 'flip', index: i })
}
onUnmounted(() => { flippedAt = '' })

const action = computed(() => {
  if (swapping.value) return { label: 'Ready', disabled: false, run: () => act({ kind: 'ready', up: chosen.value }) }
  if (!mine.value) return null
  if (picked.value.length) return { label: `Play ${picked.value.length}`, disabled: false, run: () => act({ kind: 'play', cards: picked.value }) }
  if (g.value.canTake) return { label: 'Pick up', disabled: false, run: () => act({ kind: 'take' }) }
  return null
})

const idAt = (i: number) => props.view.order[i] ?? ''
const nameAt = (i: number) => (i === me.value ? 'You' : props.view.seats.find(s => s.id === idAt(i))?.name.replace(/^BOT /, '') ?? 'Player')
const need = computed(() => {
  const top = g.value.top[g.value.top.length - 1]
  if (!top) return 'Play anything'
  const r = rankOf(top)
  if (r === '2') return 'Play anything'
  return r === '7' ? '7 or lower' : `${r} or higher`
})

const prompt = computed(() => {
  const v = g.value
  if (!playing.value) return ''
  if (me.value < 0) return 'You are in from the next deal.'
  if (swapping.value) return 'Swap for your best face-up cards'
  if (v.phase === 'swap') return 'Waiting for the others'
  if (v.phase === 'show') {
    if (v.show === 'burn') return 'The pile burns!'
    return `${nameAt(v.turn)} ${v.turn === me.value ? 'pick' : 'picks'} up the pile`
  }
  if (mine.value) {
    if (v.zone === 'down') return 'Flip a face-down card'
    if (v.canTake) return 'Nothing fits'
    return v.zone === 'up' ? 'Play your face-up cards' : 'Your turn'
  }
  if (v.out.includes(me.value)) return 'You are out. Watching the rest'
  return `${nameAt(v.turn)} to play`
})

const SPECIAL: Record<string, string> = {
  '2': 'A 2: any card can follow it.',
  '7': 'A 7: the next card must be 7 or lower.',
}
const top = computed(() => g.value.top[g.value.top.length - 1])
const tip = computed(() => (g.value.show === 'burn' ? 'The pile burns. The same player goes again.' : top.value ? SPECIAL[rankOf(top.value)] ?? '' : ''))

const notes = computed(() => Object.fromEntries(props.view.seats.map(s => {
  const i = props.view.order.indexOf(s.id)
  const v = g.value
  const state = i < 0 ? '' : v.out.includes(i) ? 'Out' : v.phase === 'swap' && playing.value ? (v.ready[i] ? 'Ready' : 'Swapping') : ''
  const strikes = props.view.length === 'match' ? '✕'.repeat(s.score) : ''
  return [s.id, [state, strikes].filter(Boolean).join(' · ')]
})))

const upOf = (id: string) => g.value.up[props.view.order.indexOf(id)] ?? []
const downOf = (id: string) => g.value.down[props.view.order.indexOf(id)] ?? 0

/** A burnt pile goes to the heap, a picked-up one to whoever took it. */
function exitTo(card: CardId, before: TableView<ShedView>): string | null {
  const b = before.game
  // While there is still a pile, a card that leaves view has only been buried.
  if (!b || !b.top.includes(card) || g.value.pile) return null
  return b.show === 'burn' ? 'discard' : before.order[b.turn] ?? null
}

function layout(oval: { rx: number; ry: number }) {
  const flat = oval.ry < 110
  const w = flat ? 34 : Math.round(Math.max(40, Math.min(70, oval.rx / 3.4)))
  return { w, side: Math.min(oval.rx * 0.6, w * 1.9), flat }
}
const wide = () => typeof window !== 'undefined' && window.innerWidth >= 700 && window.innerHeight > 520
</script>

<template>
  <CardTable
    game="shed" :view="view" :hand="hand" :playable="playable" :active="mine || swapping" :picked="picked" :marked="[]"
    :prompt="prompt" :stuck="mine && g.canTake ? 'No card to play. Tap Pick up.' : ''" :note="tip" :note-key="`${g.show}:${top ?? ''}`" :action="action" :notes="notes" :exit-to="exitTo" :fresh="g.phase === 'swap'" :seat-extra="wide() ? 60 : 44"
    @card="tapHand" @leave="emit('leave')"
  >
    <template #seat="{ seat }">
      <span v-if="seat.id !== view.you" class="sh-theirs">
        <span v-for="i in 3" :key="i" class="sh-spot">
          <span v-if="i <= downOf(seat.id)" class="sh-under"><PlayingCard back /></span>
          <span v-if="upOf(seat.id)[i - 1]" :key="upOf(seat.id)[i - 1]" class="sh-over" :data-fly="upOf(seat.id)[i - 1]" :data-zone="`up-${seat.id}`"><PlayingCard :card="upOf(seat.id)[i - 1]!" plain /></span>
        </span>
      </span>
    </template>

    <template #center="{ oval }">
      <div v-for="l in [layout(oval)]" :key="0" class="sh" :style="{ '--card-w': `${l.w}px` }">
        <div class="sh-stock" :style="{ left: `${-l.side}px` }" data-spot="stock" :aria-label="`${g.stock} cards to draw`">
          <template v-if="g.stock"><span class="sh-card"><PlayingCard back /></span><b class="sh-count">{{ g.stock }}</b></template>
        </div>
        <div class="sh-pile" :class="{ burn: g.show === 'burn' }" :aria-label="`Pile of ${g.pile}`">
          <span
            v-for="(c, i) in g.top" :key="c" class="sh-card" :class="{ top: i === g.top.length - 1 }"
            :style="{ transform: `translate(${(i - g.top.length + 1) * 9}px, 0) rotate(${(i - g.top.length + 1) * 7}deg)` }"
            :data-fly="c" data-zone="pile" :data-from="idAt(g.topBy[i]!)"
          ><PlayingCard :card="c" plain /></span>
        </div>
        <div class="sh-heap" :style="{ left: `${l.side}px` }" data-spot="discard" aria-hidden="true">
          <template v-if="g.burned"><span class="sh-card a"><PlayingCard back /></span><span class="sh-card b"><PlayingCard back /></span></template>
        </div>
        <p v-if="g.phase !== 'swap'" class="sh-need" :style="{ top: `${l.w * (l.flat ? 0.95 : 1.15)}px` }">{{ g.show === 'burn' ? 'Burn!' : need }}<small v-if="g.pile"> · {{ g.pile }} in pile</small></p>
      </div>
    </template>

    <template #mine>
      <div v-if="me >= 0 && (myUp.length || g.down[me])" class="sh-mine" aria-label="Your table cards">
        <span v-for="i in 3" :key="i" class="sh-spot">
          <button
            v-if="i <= g.down[me]!" v-focus-ring class="sh-under" :class="{ can: canFlip }" :disabled="!canFlip || !!myUp[i - 1]"
            :aria-label="`Face-down card ${i}`" @click="flip(i - 1)"
          ><PlayingCard back /></button>
          <button
            v-if="myUp[i - 1]" :key="myUp[i - 1]" v-focus-ring class="sh-over"
            :class="{ can: swapping || (fromUp && g.legal.includes(myUp[i - 1]!)), picked: picked.includes(myUp[i - 1]!) }"
            :aria-label="`Face up: ${cardName(myUp[i - 1]!)}`" @click="tapUp(myUp[i - 1]!)"
          ><span :data-fly="myUp[i - 1]" data-zone="mine" class="sh-fill"><PlayingCard :card="myUp[i - 1]!" plain /></span></button>
        </span>
      </div>
    </template>
  </CardTable>
</template>

<style scoped>
.sh-theirs { --card-w: 24px; display: flex; gap: 3px; margin-top: 3px; }
.sh-theirs .sh-spot { position: relative; display: block; width: var(--card-w); height: calc(var(--card-w) * 1.42 + 4px); }
.sh-theirs .sh-spot > span { position: absolute; left: 0; top: 0; }
.sh-theirs .sh-over { top: 4px; }

.sh { position: relative; width: 0; height: 0; }
.sh-stock, .sh-heap, .sh-pile { position: absolute; top: 0; left: 0; width: var(--card-w); height: calc(var(--card-w) * 1.42); transform: translate(-50%, -50%); }
.sh-card { position: absolute; left: 0; top: 0; border-radius: calc(var(--card-w) * 0.11); }
.sh-pile:empty { border: 2px dashed rgba(255, 255, 255, 0.22); border-radius: calc(var(--card-w) * 0.11); }
.sh-card.top { box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 70%, transparent); }
.sh-pile.burn .sh-card { animation: burn 1.1s ease-in forwards; box-shadow: 0 0 26px #ff6a00; }
@keyframes burn { 40% { filter: brightness(1.5) saturate(2); } 100% { filter: brightness(2) sepia(1) saturate(4); opacity: 0.35; } }
.sh-card.a { transform: rotate(-9deg); opacity: 0.55; }
.sh-card.b { transform: rotate(14deg); opacity: 0.55; }
.sh-count { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); min-width: 26px; padding: 1px 6px; border-radius: var(--radius-pill); background: rgba(8, 8, 14, 0.88); border: 1px solid var(--accent); font-size: var(--text-sm); text-align: center; font-variant-numeric: tabular-nums; }
.sh-need { position: absolute; left: 0; transform: translateX(-50%); width: max-content; font-size: var(--text-sm); font-weight: 700; color: #fff; }
.sh-need small { font-weight: 500; color: rgba(255, 255, 255, 0.7); }

.sh-mine { --card-w: 44px; display: flex; justify-content: center; gap: 8px; }
.sh-mine .sh-spot { position: relative; width: var(--card-w); height: calc(var(--card-w) * 1.42 + 8px); }
.sh-mine button { position: absolute; left: 0; padding: 0; border: none; border-radius: calc(var(--card-w) * 0.11); background: none; cursor: default; }
.sh-mine .sh-under { top: 0; }
.sh-mine .sh-over { top: 8px; }
.sh-mine button.can { cursor: pointer; box-shadow: 0 0 0 2px var(--accent), 0 0 12px var(--accent); }
.sh-mine button.picked { transform: translateY(-7px); box-shadow: 0 0 0 3px #fff, 0 0 16px var(--accent); }
.sh-fill { display: block; }
@media (min-width: 700px) and (min-height: 521px) {
  .sh-theirs { --card-w: 34px; }
  .sh-mine { --card-w: 58px; }
}
@media (max-height: 700px) and (min-height: 521px) {
  .sh-mine { --card-w: 38px; }
}
/* A phone on its side: your table cards sit in the corner, theirs beside the name. */
@media (max-height: 520px) {
  .sh-theirs { --card-w: 18px; margin: 0; }
  .sh-mine { --card-w: 28px; position: absolute; left: 10px; top: 0; gap: 4px; z-index: 21; }
}
</style>
