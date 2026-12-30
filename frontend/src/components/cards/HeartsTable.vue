<script setup lang="ts">
/** Hearts on the shared table: passing, the trick in the middle and the points. */
import { computed, ref, watch } from 'vue'
import CardTable from './CardTable.vue'
import PlayingCard from '../eights/PlayingCard.vue'
import { useCardGame } from '../../composables/useCardGame'
import { rankOf, suitOf, type CardId } from '../../../../shared/cards/deck'
import type { TableView } from '../../../../shared/cards/table'
import type { HeartsView } from '../../../../shared/hearts/engine'

const props = defineProps<{ view: TableView<HeartsView> }>()
const emit = defineEmits<{ leave: [] }>()
const { act } = useCardGame('hearts')

const SUIT_ORDER = ['C', 'D', 'S', 'H']
const RANK_ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
const SUIT_WORD: Record<string, string> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' }
const PASS_TO = ['left', 'right', 'across']
/** Seats to the left that the cards go. */
const PASS_STEP = [1, 3, 2]

const g = computed(() => props.view.game!)
const hand = computed(() => [...props.view.hand].sort((a, b) =>
  SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b)) || RANK_ORDER.indexOf(rankOf(a)) - RANK_ORDER.indexOf(rankOf(b))))
const passing = computed(() => props.view.status === 'playing' && g.value.phase === 'pass' && props.view.me >= 0 && !g.value.gave[props.view.me])
const myTurn = computed(() => props.view.status === 'playing' && g.value.phase === 'play' && g.value.turn === props.view.me)

const picked = ref<CardId[]>([])
// One string, so only a new deal or the end of passing clears the choice, not every table update.
watch(() => `${props.view.round}:${passing.value}`, () => { picked.value = [] })
watch(() => props.view.hand, h => { picked.value = picked.value.filter(c => h.includes(c)) })

const idAt = (i: number) => props.view.order[i] ?? ''
const nameOf = (id: string) => (id === props.view.you ? 'You' : props.view.seats.find(s => s.id === id)?.name.replace(/^BOT /, '') ?? 'Player')

const playable = computed(() => (passing.value ? hand.value : myTurn.value ? g.value.legal : []))
const active = computed(() => passing.value || myTurn.value)

function tap(c: CardId) {
  if (passing.value) {
    if (picked.value.includes(c)) picked.value = picked.value.filter(x => x !== c)
    else picked.value = [...picked.value.slice(-2), c]
  } else if (g.value.legal.includes(c)) act({ kind: 'play', card: c })
}

const action = computed(() => (passing.value
  ? { label: `Pass ${PASS_TO[g.value.passDir]}`, disabled: picked.value.length !== 3, run: () => act({ kind: 'give', cards: picked.value }) }
  : null))

const prompt = computed(() => {
  const v = props.view
  if (v.status !== 'playing') return ''
  if (v.me < 0) return 'You are in from the next deal.'
  if (passing.value) return `Pick 3 to pass ${PASS_TO[g.value.passDir]} (${picked.value.length}/3)`
  if (g.value.phase === 'pass') return 'Waiting for the others to pass'
  if (g.value.phase === 'trick') return `${nameOf(idAt(g.value.taker!))} ${idAt(g.value.taker!) === v.you ? 'take' : 'takes'} the trick`
  if (myTurn.value) {
    if (g.value.trickNo === 0 && !g.value.trick.length) return 'Start with the two of clubs'
    const led = g.value.trick[0] && suitOf(g.value.trick[0].card)
    return led && g.value.legal.every(c => suitOf(c) === led) ? `Your turn. Follow ${SUIT_WORD[led]}` : 'Your turn'
  }
  return `${nameOf(idAt(g.value.turn))} to play`
})

const story = computed(() => {
  if (g.value.phase === 'pass') return 'Passing cards'
  const points = g.value.trick.reduce((n, p) => n + (suitOf(p.card) === 'H' ? 1 : p.card === 'S-Q-0' ? 13 : 0), 0)
  if (g.value.phase === 'trick') return points ? `+${points} ${points === 1 ? 'point' : 'points'}` : 'No points'
  if (g.value.received.length) return 'You were passed the marked cards'
  return g.value.broken ? 'Hearts are broken' : `Trick ${Math.min(13, g.value.trickNo + 1)} of 13`
})

const queen = computed(() => g.value.trick.some(p => p.card === 'S-Q-0'))

const notes = computed(() => Object.fromEntries(props.view.seats.map(s => {
  const i = props.view.order.indexOf(s.id)
  const now = i < 0 ? 0 : g.value.taken[i]!
  return [s.id, props.view.length === 'match' ? `${s.score} · +${now}` : `${now} pts`]
})))

/** Where a card that leaves the screen goes: a trick to its taker, passed cards to their new owner. */
function exitTo(card: CardId, before: TableView<HeartsView>): string | null {
  const b = before.game
  if (!b) return null
  if (b.trick.some(p => p.card === card)) return b.taker === null ? null : before.order[b.taker] ?? null
  if (before.hand.includes(card) && b.phase === 'pass') return before.order[(before.me + PASS_STEP[b.passDir]!) % 4] ?? null
  // The fourth card of a trick can be taken before it was ever shown.
  return null
}
</script>

<template>
  <CardTable
    game="hearts" :view="view" :hand="hand" :playable="playable" :active="active" :picked="picked" :marked="g.received"
    :prompt="prompt" :note="queen ? 'Queen of spades: 13 points to whoever takes this trick.' : ''" :note-key="String(queen)" :action="action" :notes="notes" :exit-to="exitTo" :fresh="view.hand.length === 13" @card="tap" @leave="emit('leave')"
  >
    <template #center="{ angleOf }">
      <div class="ht">
        <span
          v-for="p in g.trick" :key="p.card" class="ht-card" :class="{ won: g.taker === p.seat }"
          :style="{ '--x': Math.cos(angleOf(idAt(p.seat))), '--y': Math.sin(angleOf(idAt(p.seat))) }"
          :data-fly="p.card" data-zone="table" :data-from="idAt(p.seat)"
        ><PlayingCard :card="p.card" plain /></span>
        <p class="ht-story" :class="{ quiet: g.trick.length }">{{ story }}</p>
      </div>
    </template>
  </CardTable>
</template>

<style scoped>
.ht { position: relative; width: 0; height: 0; --card-w: clamp(46px, 8vh, 74px); }
@media (max-height: 520px) { .ht { --card-w: 34px; } }
.ht-card { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%) translate(calc(var(--x) * var(--card-w) * 0.95), calc(var(--y) * var(--card-w) * 0.9)) rotate(calc(var(--x) * 8deg)); border-radius: calc(var(--card-w) * 0.11); }
.ht-card.won { box-shadow: 0 0 0 3px var(--accent), 0 0 22px var(--accent); }
.ht-story { position: absolute; top: 0; left: 0; width: 200px; transform: translate(-50%, -50%); text-align: center; font-size: var(--text-sm); color: rgba(255, 255, 255, 0.82); pointer-events: none; }
.ht-story.quiet { transform: translate(-50%, -50%); font-size: 0; }
</style>
