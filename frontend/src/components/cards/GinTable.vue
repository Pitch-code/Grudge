<script setup lang="ts">
/** Gin Rummy on the shared table: draw and discard piles, then both hands set out at the end. */
import { computed, ref, watch } from 'vue'
import CardTable from './CardTable.vue'
import PlayingCard from '../eights/PlayingCard.vue'
import { useCardGame } from '../../composables/useCardGame'
import { rankOf, suitOf, type CardId } from '../../../../shared/cards/deck'
import type { TableView } from '../../../../shared/cards/table'
import { order, total, type GinView } from '../../../../shared/gin/engine'

const props = defineProps<{ view: TableView<GinView> }>()
const emit = defineEmits<{ leave: [] }>()
const { act } = useCardGame('gin')

const SUIT_ORDER = ['C', 'D', 'S', 'H']
const SUIT_WORD: Record<string, string> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' }
const cardName = (c: CardId) => `${rankOf(c)} of ${SUIT_WORD[suitOf(c)]}`

const g = computed(() => props.view.game!)
const me = computed(() => props.view.me)
const playing = computed(() => props.view.status === 'playing')
const mine = computed(() => playing.value && me.value >= 0 && g.value.turn === me.value)
const throwing = computed(() => mine.value && g.value.phase === 'discard')

const inRankOrder = (a: CardId, b: CardId) => order(a) - order(b) || SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b))
const inSuitOrder = (a: CardId, b: CardId) => SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b)) || order(a) - order(b)
const sortMeld = (m: CardId[]) => [...m].sort(inRankOrder)
/** Melds first, then the loose cards by suit. */
const melded = computed(() => g.value.melds.flatMap(sortMeld))
const byRank = ref(false)
const loose = computed(() => props.view.hand.filter(c => !melded.value.includes(c)).sort(byRank.value ? inRankOrder : inSuitOrder))
const hand = computed(() => [...melded.value, ...loose.value])
const groups = computed(() => [
  ...g.value.melds.map(m => ({ n: m.length, ok: true, label: new Set(m.map(rankOf)).size === 1 ? 'Set' : 'Run' })),
  { n: loose.value.length, ok: false, label: `Loose ${total(loose.value)}` },
])
const marked = computed(() => melded.value)

const picked = ref<CardId[]>([])
watch(() => `${props.view.round}:${props.view.key}`, () => { picked.value = [] })
const playable = computed(() => (throwing.value ? g.value.discardable : []))
function tap(c: CardId) {
  if (playable.value.includes(c)) picked.value = picked.value[0] === c ? [] : [c]
}
function discard(knock: boolean) {
  const card = picked.value[0]
  if (card) act({ kind: 'discard', card, knock })
}
const action = computed(() => {
  if (throwing.value) return { label: 'Discard', disabled: !picked.value.length, run: () => discard(false) }
  if (mine.value && g.value.canPass) return { label: 'Pass', disabled: false, run: () => act({ kind: 'pass' }) }
  return null
})
const alt = computed(() => {
  const card = picked.value[0]
  if (!throwing.value || !card || !g.value.knockable.includes(card)) return null
  return { label: g.value.ginOn.includes(card) ? 'Gin!' : 'Knock', run: () => discard(true) }
})

const idAt = (i: number) => props.view.order[i] ?? ''
const nameAt = (i: number) => (i === me.value ? 'You' : props.view.seats.find(s => s.id === idAt(i))?.name ?? 'Player')

const prompt = computed(() => {
  const v = g.value
  if (!playing.value) return ''
  if (me.value < 0) return 'You are in from the next deal.'
  if (v.end) {
    const k = v.end.knocker
    return `${nameAt(k)} ${v.end.gin ? (k === me.value ? 'have gin!' : 'has gin!') : k === me.value ? 'knocked' : 'knocks'}`
  }
  if (v.phase === 'show') return 'The stock has run low'
  if (mine.value) {
    if (v.phase === 'first') return `Take the ${cardName(v.top[v.top.length - 1]!)}, or pass`
    if (v.phase === 'draw') return v.canPile ? 'Tap a pile to draw' : 'Tap the draw pile'
    if (v.ginOn.length) return 'You have gin!'
    return v.knockable.length ? 'You can knock' : 'Pick a card to discard'
  }
  if (v.last && v.last.seat === v.turn && v.phase === 'discard') return `${nameAt(v.turn)} took from the ${v.last.what === 'stock' ? 'draw' : 'discard'} pile`
  return `${nameAt(v.turn)} to play`
})

const notes = computed(() => Object.fromEntries(props.view.seats.map(s => {
  const i = props.view.order.indexOf(s.id)
  const v = g.value
  const role = i < 0 ? '' : v.end ? `${total(v.end.dead[i]!)} deadwood` : i === v.dealer ? 'Dealer' : ''
  const score = props.view.length === 'match' ? `${s.score} pts` : ''
  return [s.id, [role, score].filter(Boolean).join(' · ')]
})))

/** The other player takes the top discard into a hand you cannot see. */
function exitTo(card: CardId, before: TableView<GinView>): string | null {
  const b = before.game
  if (!b || b.top[b.top.length - 1] !== card || g.value.last?.what !== 'discard') return null
  return before.order[g.value.last.seat] ?? null
}

function draw(from: 'stock' | 'discard') {
  if (from === 'stock' ? g.value.canStock : g.value.canPile) act({ kind: 'draw', from })
}

/** Both hands at the end: the knocker's opponent first, then you nearest your cards. */
const rows = computed(() => {
  const e = g.value.end
  if (!e) return []
  const you = me.value >= 0 ? me.value : e.knocker
  return [1 - you, you].map(i => ({
    seat: i,
    groups: [...e.melds[i]!.map(m => ({ meld: true, cards: sortMeld(m) })), { meld: false, cards: [...e.dead[i]!].sort(inSuitOrder) }].filter(x => x.cards.length),
  }))
})

function layout(oval: { rx: number; ry: number }) {
  const flat = oval.ry < 110
  const w = flat ? 34 : Math.round(Math.max(48, Math.min(78, oval.rx / 2.8)))
  const room = Math.max(190, Math.min(oval.rx * 2 - 16, 460))
  // Ten cards, up to three gaps.
  const small = Math.round(Math.max(20, Math.min(flat ? 24 : 40, (room - 24) / 7)))
  return { w, side: w * 0.85, small, hint: oval.ry > 100 }
}
</script>

<template>
  <CardTable
    game="gin" :view="view" :hand="hand" :playable="playable" :active="mine" :picked="picked" :marked="marked"
    :prompt="prompt" :action="action" :alt="alt" :notes="notes" :exit-to="exitTo" :fresh="g.phase === 'first' && !g.last" :groups="groups" :sort="() => { byRank = !byRank }" @card="tap" @leave="emit('leave')"
  >
    <template #center="{ oval }">
      <template v-for="l in [layout(oval)]" :key="0">
        <div v-if="!g.end" class="gn" :style="{ '--card-w': `${l.w}px` }">
          <button
            v-focus-ring class="gn-pile" :class="{ can: mine && g.canStock }" :style="{ left: `${-l.side}px` }" data-spot="stock"
            :disabled="!(mine && g.canStock)" :aria-label="`Draw pile, ${g.stock} cards`" @click="draw('stock')"
          >
            <span class="gn-card"><PlayingCard back /></span><b class="gn-count">{{ g.stock }}</b>
          </button>
          <button
            v-focus-ring class="gn-pile" :class="{ can: mine && g.canPile }" :style="{ left: `${l.side}px` }" data-spot="discard"
            :disabled="!(mine && g.canPile)" :aria-label="g.top.length ? `Discard pile: ${cardName(g.top[g.top.length - 1]!)}` : 'Discard pile, empty'" @click="draw('discard')"
          >
            <span v-for="c in g.top" :key="c" class="gn-card" :data-fly="c" data-zone="pile" :data-from="idAt(g.by)"><PlayingCard :card="c" plain /></span>
          </button>
          <template v-if="l.hint">
            <span class="gn-hint" :style="{ left: `${-l.side}px`, top: `${l.w * 0.71 + 8}px` }">Draw pile</span>
            <span class="gn-hint" :style="{ left: `${l.side}px`, top: `${l.w * 0.71 + 8}px` }">Discard</span>
          </template>
        </div>
        <div v-else class="gn-show" :style="{ '--card-w': `${l.small}px` }">
          <div v-for="r in rows" :key="r.seat" class="gn-row" :aria-label="`${nameAt(r.seat)}: cards`">
            <span v-for="(grp, k) in r.groups" :key="k" class="gn-group" :class="{ meld: grp.meld }">
              <span v-for="c in grp.cards" :key="c" class="gn-small" :class="{ laid: g.end.laid.includes(c) }"><PlayingCard :card="c" plain /></span>
            </span>
          </div>
        </div>
      </template>
    </template>
  </CardTable>
</template>

<style scoped>
.gn { position: relative; width: 0; height: 0; }
.gn-pile { position: absolute; top: 0; width: var(--card-w); height: calc(var(--card-w) * 1.42); transform: translate(-50%, -50%); padding: 0; border: 2px dashed rgba(255, 255, 255, 0.22); border-radius: calc(var(--card-w) * 0.11); background: none; color: inherit; cursor: default; }
.gn-pile.can { cursor: pointer; border-color: transparent; box-shadow: 0 0 0 3px var(--accent), 0 0 20px var(--accent); }
.gn-card { position: absolute; left: -2px; top: -2px; border-radius: calc(var(--card-w) * 0.11); isolation: isolate; }
.gn-count { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); min-width: 26px; padding: 1px 6px; border-radius: var(--radius-pill); background: rgba(8, 8, 14, 0.88); border: 1px solid var(--accent); font-size: var(--text-sm); font-variant-numeric: tabular-nums; }
.gn-hint { position: absolute; transform: translateX(-50%); padding: 1px 9px; border-radius: var(--radius-pill); background: rgba(6, 14, 9, 0.8); color: #f4ecd8; font-size: var(--text-xs); white-space: nowrap; text-transform: uppercase; }

.gn-show { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: 6px; width: max-content; z-index: 2; }
.gn-row { display: flex; gap: 6px; }
.gn-group { display: flex; padding: 2px; border-radius: 5px; }
.gn-group.meld { background: color-mix(in srgb, var(--accent) 35%, transparent); }
.gn-group:not(.meld) { opacity: 0.6; }
.gn-small { display: block; isolation: isolate; }
.gn-small + .gn-small { margin-left: calc(var(--card-w) * -0.4); }
.gn-small.laid { transform: translateY(-4px); filter: drop-shadow(0 0 5px var(--accent)); }
/* A phone on its side has room for one line of hands. */
@media (max-height: 520px) { .gn-show { flex-direction: row; gap: 14px; } .gn-row { gap: 3px; } }
</style>
