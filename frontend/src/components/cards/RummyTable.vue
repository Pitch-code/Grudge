<script setup lang="ts">
/** 500 Rummy on the shared table: everyone's melds, the draw pile and the spread-out discards. */
import { computed, nextTick, ref, watch } from 'vue'
import CardTable from './CardTable.vue'
import PlayingCard from '../eights/PlayingCard.vue'
import { useCardGame } from '../../composables/useCardGame'
import { rankOf, suitOf, RANKS, type CardId } from '../../../../shared/cards/deck'
import type { TableView } from '../../../../shared/cards/table'
import { fits, meldKind, meldsIn, total, type RummyView } from '../../../../shared/rummy/engine'

const props = defineProps<{ view: TableView<RummyView> }>()
const emit = defineEmits<{ leave: [] }>()
const { act } = useCardGame('rummy')

const SUIT_ORDER = ['C', 'D', 'S', 'H']
const SUIT_WORD: Record<string, string> = { C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' }
const cardName = (c: CardId) => `${rankOf(c)} of ${SUIT_WORD[suitOf(c)]}`

const g = computed(() => props.view.game!)
const me = computed(() => props.view.me)
const playing = computed(() => props.view.status === 'playing')
const mine = computed(() => playing.value && me.value >= 0 && g.value.turn === me.value)
const drawing = computed(() => mine.value && g.value.phase === 'draw')
const melding = computed(() => mine.value && g.value.phase === 'play')

const inSuitOrder = (a: CardId, b: CardId) => SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b)) || RANKS.indexOf(rankOf(a)) - RANKS.indexOf(rankOf(b))
/** Ready-made melds first, the most valuable leading. */
const ready = computed(() => {
  const out: CardId[][] = []
  const used = new Set<CardId>()
  for (const m of meldsIn(props.view.hand).sort((a, b) => total(b) - total(a) || b.length - a.length)) {
    if (m.some(c => used.has(c))) continue
    out.push(m)
    for (const c of m) used.add(c)
  }
  return out.flat()
})
const byRank = ref(false)
const inRankOrder = (a: CardId, b: CardId) => RANKS.indexOf(rankOf(a)) - RANKS.indexOf(rankOf(b)) || SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b))
const loose = computed(() => props.view.hand.filter(c => !ready.value.includes(c)).sort(byRank.value ? inRankOrder : inSuitOrder))
const hand = computed(() => [...ready.value, ...loose.value])
/** The ready melds, then the rest, for the labels under your hand. */
const groups = computed(() => {
  const out: { n: number; label: string; ok: boolean }[] = []
  let rest = ready.value
  const used = new Set<CardId>()
  for (const m of meldsIn(props.view.hand).sort((a, b) => total(b) - total(a) || b.length - a.length)) {
    if (m.some(c => used.has(c))) continue
    for (const c of m) used.add(c)
    out.push({ n: m.length, ok: true, label: meldKind(m) === 'set' ? 'Set' : 'Run' })
    rest = rest.slice(m.length)
  }
  return [...out, { n: loose.value.length, ok: false, label: 'Loose' }]
})
const marked = computed(() => [...ready.value, ...props.view.hand.filter(c => !ready.value.includes(c) && g.value.melds.some(m => fits(m, c)))])

const picked = ref<CardId[]>([])
/** The discard you are about to take, before you confirm. */
const taking = ref<CardId | null>(null)
watch(() => `${props.view.round}:${props.view.key}`, () => { picked.value = []; taking.value = null })
const playable = computed(() => (melding.value ? props.view.hand : []))
function tap(c: CardId) {
  if (!melding.value) return
  picked.value = picked.value.includes(c) ? picked.value.filter(x => x !== c) : [...picked.value, c]
}

const one = computed(() => (picked.value.length === 1 ? picked.value[0]! : null))
/** Which melds the one picked card fits. */
const targets = computed(() => {
  const c = one.value
  if (!melding.value || !c || (g.value.must && g.value.must !== c)) return []
  return g.value.melds.flatMap((m, i) => (fits(m, c) ? [i] : []))
})
function layOff(i: number) {
  if (targets.value.includes(i)) act({ kind: 'layoff', card: one.value!, meld: i })
}

const takeCount = computed(() => (taking.value ? g.value.pile.length - g.value.pile.indexOf(taking.value) : 0))
function tapPile(c: CardId) {
  if (!drawing.value || !g.value.takeable.includes(c)) return
  // One card off the top needs no second thought.
  if (c === g.value.pile[g.value.pile.length - 1]) { act({ kind: 'take', card: c }); return }
  taking.value = taking.value === c ? null : c
}
function draw() {
  if (g.value.canStock) act({ kind: 'draw' })
}

const action = computed(() => {
  if (drawing.value) {
    if (taking.value) return { label: `Take ${takeCount.value}`, disabled: false, run: () => act({ kind: 'take', card: taking.value! }) }
    return g.value.canEnd ? { label: 'End deal', disabled: false, run: () => act({ kind: 'end' }) } : null
  }
  if (!melding.value) return null
  const cards = picked.value
  if (cards.length > 1) {
    const ok = !!meldKind(cards) && (!g.value.must || cards.includes(g.value.must))
    return { label: 'Meld', disabled: !ok, run: () => act({ kind: 'meld', cards: [...cards] }) }
  }
  return { label: 'Discard', disabled: !one.value || !!g.value.must, run: () => act({ kind: 'discard', card: one.value! }) }
})
const alt = computed(() => {
  if (drawing.value && taking.value) return { label: 'Cancel', run: () => { taking.value = null } }
  return targets.value.length ? { label: 'Lay off', run: () => layOff(targets.value[0]!) } : null
})

const idAt = (i: number) => props.view.order[i] ?? ''
const nameAt = (i: number) => (i === me.value ? 'You' : props.view.seats.find(s => s.id === idAt(i))?.name ?? 'Player')

const prompt = computed(() => {
  const v = g.value
  if (!playing.value) return ''
  if (me.value < 0) return 'You are in from the next deal.'
  if (v.end) return v.end.out === null ? 'The draw pile is empty' : `${nameAt(v.end.out)} went out`
  if (drawing.value) {
    if (taking.value) return `Take ${takeCount.value} cards?`
    if (!v.canStock) return v.takeable.length ? 'Take a discard, or end' : 'Nothing left to draw'
    return v.takeable.length ? 'Draw, or take a discard' : 'Tap the draw pile'
  }
  if (melding.value) return v.must ? `Meld your ${cardName(v.must)}` : 'Meld, or discard'
  const l = v.last
  if (l && l.seat === v.turn) {
    if (l.what === 'take') return `${nameAt(v.turn)} took ${l.n} from the discards`
    if (l.what === 'draw') return `${nameAt(v.turn)} drew`
  }
  return `${nameAt(v.turn)} to play`
})

const notes = computed(() => Object.fromEntries(props.view.seats.map(s => {
  const i = props.view.order.indexOf(s.id)
  const e = g.value.end
  const role = i < 0 ? '' : e ? `+${e.melded[i]} −${e.held[i]}` : `${g.value.down[i]} down`
  const score = props.view.length === 'match' ? `${s.score} pts` : ''
  return [s.id, [role, score].filter(Boolean).join(' · ')]
})))

/** Discards another player takes go to their seat. */
function exitTo(card: CardId, before: TableView<RummyView>): string | null {
  const last = g.value.last
  return last?.what === 'take' && before.game?.pile.includes(card) ? before.order[last.seat] ?? null : null
}

// The newest discard is at the right-hand end, so keep that in sight.
const strip = ref<HTMLElement | null>(null)
// A function ref: a named one inside v-for would hand back a list.
const setStrip = (el: unknown) => { strip.value = el as HTMLElement | null }
watch(() => [g.value.pile.length, strip.value] as const, () => void nextTick(() => { if (strip.value) strip.value.scrollLeft = strip.value.scrollWidth }), { immediate: true })

/** The room between the seats, and the card sizes that fit it. */
function layout(oval: { rx: number; ry: number; open?: boolean }) {
  // The premium table hands over a clear rectangle, with no seats at its sides.
  if (oval.open) {
    const width = Math.round(Math.min(720, oval.rx * 2))
    const height = Math.round(oval.ry * 2)
    const tight = height < 190
    const pile = tight ? 34 : Math.round(Math.max(44, Math.min(70, width / 6.5)))
    const small = tight ? 26 : Math.round(Math.max(30, Math.min(52, width / 9)))
    return { width, height, pile, small, open: true }
  }
  const flat = oval.ry < 110
  const sides = props.view.order.length > 2
  const room = oval.rx * 2 - (flat ? (sides ? 190 : 40) : sides ? 92 : 30)
  const width = Math.round(Math.max(164, Math.min(520, room)))
  const height = Math.round(Math.max(84, flat ? oval.ry * 2 - 42 : oval.ry * 2 - 96))
  // A very narrow phone trades card size for keeping clear of the side seats.
  const narrow = width < 200
  const pile = flat ? 29 : narrow ? 30 : Math.round(Math.max(36, Math.min(54, width / 6.5)))
  const small = flat ? 25 : narrow ? 23 : Math.round(Math.max(30, Math.min(42, width / 8)))
  return { width, height, pile, small, open: false }
}
</script>

<template>
  <CardTable
    game="rummy" :view="view" :hand="hand" :playable="playable" :active="mine" :picked="picked" :marked="marked"
    :prompt="prompt" :action="action" :alt="alt" :notes="notes" :exit-to="exitTo" :fresh="!g.last" :groups="groups" :sort="() => { byRank = !byRank }" @card="tap" @leave="emit('leave')"
  >
    <template #center="{ oval }">
      <template v-for="l in [layout(oval)]" :key="0">
        <div class="rm" :class="{ open: l.open }" :style="{ width: `${l.width}px`, height: `${l.height}px` }">
          <div class="rm-melds" :style="{ '--card-w': `${l.small}px` }" aria-label="Melds on the table">
            <div class="rm-wrap">
              <button
                v-for="(m, i) in g.melds" :key="i" v-focus-ring class="rm-meld" :class="{ can: targets.includes(i) }"
                :disabled="!targets.includes(i)" :aria-label="`Meld: ${m.cards.map(cardName).join(', ')}`" @click="layOff(i)"
              >
                <span v-for="(c, k) in m.cards" :key="c" class="rm-card" :data-fly="c" data-zone="meld" :data-from="idAt(m.by[k]!)"><PlayingCard :card="c" plain /></span>
              </button>
            </div>
          </div>
          <div class="rm-row" :style="{ '--card-w': `${l.pile}px` }">
            <button
              v-focus-ring class="rm-stock" :class="{ can: drawing && g.canStock }" data-spot="stock"
              :disabled="!(drawing && g.canStock)" :aria-label="`Draw pile, ${g.stock} cards`" @click="draw"
            >
              <PlayingCard v-if="g.stock" back /><b>{{ g.stock }}</b>
            </button>
            <div :ref="setStrip" class="rm-strip" aria-label="Discards">
              <div class="rm-discards">
                <button
                  v-for="(c, i) in g.pile" :key="c" v-focus-ring class="rm-drop"
                  :class="{ can: drawing && g.takeable.includes(c), take: taking !== null && i >= g.pile.indexOf(taking) }"
                  :disabled="!(drawing && g.takeable.includes(c))" :aria-label="`Discard: ${cardName(c)}`" @click="tapPile(c)"
                >
                  <span class="rm-card" :data-fly="c" data-zone="pile" :data-from="idAt(g.by)"><PlayingCard :card="c" plain /></span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>
  </CardTable>
</template>

<style scoped>
.rm { position: absolute; left: 0; top: 0; transform: translate(-50%, -50%); display: flex; flex-direction: column; gap: 4px; }
.rm button { padding: 0; border: none; background: none; color: inherit; font: inherit; cursor: default; }
.rm button.can { cursor: pointer; }
.rm-card { display: block; isolation: isolate; }

.rm-melds { flex: 1; min-height: 0; overflow: hidden auto; scrollbar-width: thin; display: flex; }
/* Centred while it fits, and scrolls from the top once it does not. */
.rm-wrap { display: flex; flex-wrap: wrap; justify-content: center; align-content: center; gap: 4px 6px; width: 100%; margin: auto 0; padding: 4px 0; }
.rm .rm-meld { display: flex; border-radius: 5px; }
.rm-meld .rm-card + .rm-card { margin-left: calc(var(--card-w) * -0.46); }
.rm .rm-meld.can { box-shadow: 0 0 0 2px var(--accent), 0 0 14px var(--accent); }

.rm-row { flex: none; display: flex; align-items: center; gap: 8px; height: calc(var(--card-w) * 1.42 + 12px); }
.rm .rm-stock { position: relative; flex: none; width: var(--card-w); height: calc(var(--card-w) * 1.42); border-radius: calc(var(--card-w) * 0.11); box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.2); }
.rm .rm-stock.can { box-shadow: 0 0 0 3px var(--accent), 0 0 18px var(--accent); }
.rm-stock b { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); min-width: 24px; padding: 0 5px; border-radius: var(--radius-pill); background: rgba(8, 8, 14, 0.88); border: 1px solid var(--accent); font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.rm-strip { flex: 1; min-width: 0; overflow: auto hidden; scrollbar-width: none; padding: 6px 4px; }
.rm-discards { display: flex; width: max-content; margin: 0 auto; }
.rm .rm-drop { flex: none; width: var(--card-w); border-radius: calc(var(--card-w) * 0.11); transition: transform var(--duration-snap) var(--ease-snap); }
.rm-drop + .rm-drop { margin-left: calc(var(--card-w) * -0.4); }
.rm .rm-drop.can { transform: translateY(-4px); }
.rm-drop.can :deep(.pc) { box-shadow: 0 0 0 2px var(--accent), 0 0 10px var(--accent); }
.rm-drop.take { transform: translateY(-5px); }
.rm-drop.take :deep(.pc) { background: color-mix(in srgb, var(--accent) 35%, #f4efe2); }
/* On the premium table the piles sit together in the middle, above the melds. */
.rm.open .rm-row { order: -1; justify-content: center; gap: 18px; }
.rm.open .rm-strip { flex: 0 1 auto; }
</style>
