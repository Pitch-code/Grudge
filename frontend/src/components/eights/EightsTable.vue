<script setup lang="ts">
import TableTip from '../TableTip.vue'
import { showTurnBanner } from '../../composables/useGameFeel'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { CircleHelp, RotateCcw, RotateCw, WifiOff } from 'lucide-vue-next'
import Button from '../ui/Button.vue'
import Modal from '../ui/Modal.vue'
import TableTools from '../social/TableTools.vue'
import { useTableSocial } from '../../composables/useTableSocial'
import { useVoiceStore } from '../../stores/voiceStore'
import PlayingCard from './PlayingCard.vue'
import SuitMark from './SuitMark.vue'
import EightsRules from './EightsRules.vue'
import { useEights } from '../../composables/useEights'
import { soundEffects } from '../../composables/useSoundEffects'
import { siteOrigin } from '../../utils/siteOrigin'
import { useTableMusic } from '../../composables/useTableMusic'
import { RANKS, SUITS, fits, rankOf, suitOf, type CardId, type Suit } from '../../../../shared/eights/engine'
import { TURN_MS, type TableView } from '../../../../shared/eights/table'

const props = defineProps<{ view: TableView }>()
const emit = defineEmits<{ leave: [] }>()
const { act, deal, turnEndsAt, nextAt, reconnecting, isSolo, daily, dailyBoard } = useEights()

const TINTS = ['#8a2432', '#1f5f8b', '#6a3d8f', '#9a5a12', '#2f7a3d', '#8a3a6b']
const SUIT_WORD: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' }
const RANK_WORD: Record<string, string> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' }
const cardName = (c: CardId) => `${RANK_WORD[rankOf(c)] ?? rankOf(c)} of ${SUIT_WORD[suitOf(c)].toLowerCase()}`

const { bubbles } = useTableSocial()
const voice = useVoiceStore()

const now = ref(Date.now())
const clock = setInterval(() => { now.value = Date.now() }, 250)
onUnmounted(() => clearInterval(clock))

const me = computed(() => props.view.seats.find(s => s.id === props.view.you))
/** Everyone in the round in turn order, you first, so you always sit nearest. */
const around = computed(() => {
  const at = Math.max(0, props.view.seats.findIndex(s => s.id === props.view.you))
  return [...props.view.seats.slice(at), ...props.view.seats.slice(0, at)].filter(s => s.inRound)
})

// --- The round table: as big a circle as the space allows, seats on its rim ---
const stage = ref<HTMLElement | null>(null)
const box = ref({ w: 390, h: 420 })
let sizer: ResizeObserver | undefined
onMounted(() => {
  if (!stage.value) return
  const read = () => { if (stage.value) box.value = { w: stage.value.clientWidth, h: stage.value.clientHeight } }
  read()
  sizer = new ResizeObserver(read)
  sizer.observe(stage.value)
})
onUnmounted(() => sizer?.disconnect())
const oval = computed(() => {
  const flat = box.value.h < 250
  const ry = Math.max(flat ? 48 : 110, (box.value.h - (flat ? 44 : 96)) / 2)
  const rx = Math.max(110, (box.value.w - 104) / 2)
  // A phone on its side has no room for a circle, so there it becomes an oval.
  return flat ? { rx: Math.min(rx, ry * 5), ry } : { rx: Math.min(rx, ry, 330), ry: Math.min(rx, ry, 330) }
})
function place(i: number) {
  const a = Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, around.value.length)
  return { left: `${box.value.w / 2 + Math.cos(a) * oval.value.rx}px`, top: `${box.value.h / 2 + Math.sin(a) * oval.value.ry}px` }
}
const myTurn = computed(() => props.view.status === 'playing' && props.view.turn === props.view.you)
const nameOf = (id?: string | null) => (id === props.view.you ? 'You' : props.view.seats.find(s => s.id === id)?.name ?? 'Player')

const hand = computed(() => [...props.view.hand].sort((a, b) =>
  SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)) || RANKS.indexOf(rankOf(a)) - RANKS.indexOf(rankOf(b))))
const canPlay = (c: CardId) => myTurn.value && !!props.view.top && !!props.view.suit && fits(c, props.view.top, props.view.suit, props.view.pending)
const hasPlay = computed(() => props.view.hand.some(canPlay))
const canDraw = computed(() => myTurn.value && props.view.drawable > 0 && (props.view.pending > 0 || props.view.drawn === 0 || !hasPlay.value))
const canPass = computed(() => myTurn.value && props.view.drawable === 0 && !hasPlay.value)

const secondsLeft = computed(() => (turnEndsAt.value === null ? null : Math.max(0, Math.ceil((turnEndsAt.value - now.value) / 1000))))
const nextIn = computed(() => (nextAt.value === null ? null : Math.max(0, Math.ceil((nextAt.value - now.value) / 1000))))
const clockShare = computed(() => (turnEndsAt.value === null ? 0 : Math.max(0, Math.min(1, (turnEndsAt.value - now.value) / TURN_MS))))

const prompt = computed(() => {
  const v = props.view
  if (v.status !== 'playing') return ''
  if (!me.value?.inRound) return 'You are in from the next round.'
  if (!myTurn.value) return `${nameOf(v.turn)} to play`
  if (v.pending) return v.hand.some(c => rankOf(c) === '2') ? `Play a 2, or draw ${v.pending}` : `Draw ${v.pending}`
  if (hasPlay.value) return 'Your turn'
  return v.drawable ? 'Nothing fits. Draw a card' : 'Nothing fits and the pile is empty'
})

/** The line about what just happened. */
const story = computed(() => {
  const l = props.view.last
  if (!l) return ''
  const who = nameOf(l.by)
  if (l.kind === 'pass') return `${who} passed`
  if (l.kind === 'draw' || l.kind === 'penalty') return `${who} drew ${l.count === 1 ? 'a card' : `${l.count} cards`}${l.reshuffled ? '. Pile reshuffled' : ''}`
  if (l.suit && l.card && rankOf(l.card) === '8') return `${who} chose ${SUIT_WORD[l.suit].toLowerCase()}`
  if (l.effect === 'skip') return `${nameOf(l.target)} ${l.target === props.view.you ? 'are' : 'is'} skipped`
  if (l.effect === 'reverse') return 'Direction reversed'
  if (l.effect === 'draw2') return `Next player draws ${props.view.pending}`
  return `${who} played the ${cardName(l.card!)}`
})

watch(myTurn, on => { if (on) showTurnBanner() })

// --- Moves ---
const choosing = ref<CardId | null>(null)
const refused = ref<CardId | null>(null)
let refusedTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(refusedTimer))

function tap(c: CardId) {
  if (!canPlay(c)) {
    if (!myTurn.value) return
    refused.value = c
    clearTimeout(refusedTimer)
    refusedTimer = setTimeout(() => { refused.value = null }, 350)
    return
  }
  if (rankOf(c) === '8' && props.view.hand.length > 1) choosing.value = c
  else act({ kind: 'play', card: c })
}
function choose(suit: Suit) {
  const card = choosing.value
  choosing.value = null
  if (card) act({ kind: 'play', card, suit })
}
// The clock can run out while the suit question is open.
watch(myTurn, (mine) => { if (!mine) choosing.value = null })

// --- Cards in the air ---
interface Spot { x: number; y: number; w: number }
interface Flight { id: number; card?: CardId; from: Spot; to: Spot; delay: number; turn: 'up' | 'down' | 'open'; ms?: number; done?: () => void }
const FLY_MS = 480
/** Your own draw is slower: you want to see what you got. */
const DRAW_MS = 680
const root = ref<HTMLElement | null>(null)
const flights = ref<Flight[]>([])
/** Cards already in my hand by the rules, but still on their way on screen. */
const coming = ref(new Set<CardId>())
/** What lies on the pile on screen: a played card shows once it has landed. */
const pile = shallowRef({ top: props.view.top, suit: props.view.suit })
let flightId = 0
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function spotOf(selector: string): Spot | null {
  const r = root.value?.querySelector(selector)?.getBoundingClientRect()
  return r && r.width ? { x: r.left, y: r.top, w: r.width } : null
}
const seatSpot = (id: string): Spot | null => {
  const s = spotOf(`[data-seat="${CSS.escape(id)}"] .et-disc`)
  return s && { x: s.x + s.w / 2 - 13, y: s.y + 4, w: 26 }
}
const handSpot = (c: CardId) => spotOf(`[data-card="${c}"] .pc`)

function launch(el: unknown, f: Flight) {
  if (!(el instanceof HTMLElement) || el.dataset.flying) return
  el.dataset.flying = '1'
  const small = f.from.w / f.to.w
  const lift = Math.min(70, Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y) * 0.18)
  const timing = { duration: f.ms ?? FLY_MS, delay: f.delay, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)', fill: 'both' as const }
  const move = el.animate([
    { transform: `translate(${f.from.x}px, ${f.from.y}px) scale(${small})` },
    { transform: `translate(${(f.from.x + f.to.x) / 2}px, ${(f.from.y + f.to.y) / 2 - lift}px) scale(${(small + 1) / 2 + 0.12})`, offset: 0.5 },
    { transform: `translate(${f.to.x}px, ${f.to.y}px) scale(1)` },
  ], timing)
  const faces = f.turn === 'up' ? ['180deg', '0deg'] : f.turn === 'down' ? ['180deg', '180deg'] : ['0deg', '0deg']
  el.firstElementChild?.animate(faces.map(d => ({ transform: `rotateY(${d})` })), timing)
  const land = () => {
    f.done?.()
    flights.value = flights.value.filter(x => x.id !== f.id)
  }
  move.onfinish = land
  move.oncancel = land
}
const fly = (f: Omit<Flight, 'id'>) => { flights.value.push({ ...f, id: ++flightId }) }
const arrive = (c: CardId) => { coming.value.delete(c); coming.value = new Set(coming.value) }

/** The deal: one card at a time round the table. */
async function flyDeal() {
  const mine = [...props.view.hand]
  coming.value = new Set(mine)
  await nextTick()
  const from = spotOf('.et-stock .pc')
  if (!from) { coming.value = new Set(); return }
  const each = Math.max(...around.value.map(s => s.cards))
  let i = 0
  for (let k = 0; k < each; k++) for (const s of around.value) {
    const own = s.id === props.view.you
    const card = own ? hand.value[k] : undefined
    const to = own ? card && handSpot(card) : seatSpot(s.id)
    if (to) fly({ card, from, to, delay: i * 45, turn: own ? 'up' : 'down', done: card ? () => arrive(card) : undefined })
    else if (card) arrive(card)
    i++
  }
}

watch(() => props.view, async (v, old) => {
  if (v.n === old.n) return
  const l = v.last
  const dealt = v.status === 'playing' && old.status !== 'playing'
  if (dealt) soundEffects.playCardShuffle()
  else if (l?.kind === 'play') soundEffects.playCardThrow()
  else if (l && l.kind !== 'pass') soundEffects.playCardPick()
  if (calm() || document.hidden) { coming.value = new Set(); pile.value = { top: v.top, suit: v.suit }; return }
  if (dealt) { pile.value = { top: v.top, suit: v.suit }; void flyDeal(); return }

  // Where a played card leaves from, measured before the screen changes.
  const played = v.top !== old.top && l?.kind === 'play' && l.card === v.top ? l : null
  const from = played && (played.by === v.you ? handSpot(played.card!) : seatSpot(played.by))
  const fresh = v.hand.filter(c => !old.hand.includes(c))
  if (fresh.length) coming.value = new Set([...coming.value, ...fresh])
  await nextTick()

  const stock = spotOf('.et-stock .pc')
  let delay = 0
  for (const s of v.seats) {
    const was = old.seats.find(x => x.id === s.id)
    if (!was || !s.inRound) continue
    const drew = Math.min(12, s.cards - was.cards + (played?.by === s.id ? 1 : 0))
    if (drew <= 0 || !stock) continue
    if (s.id === v.you) {
      for (const c of fresh) {
        const to = handSpot(c)
        if (to) { fly({ card: c, from: stock, to, delay, ms: DRAW_MS, turn: 'up', done: () => arrive(c) }); delay += 130 }
        else arrive(c)
      }
    } else {
      const to = seatSpot(s.id)
      for (let i = 0; to && i < drew; i++) { fly({ from: stock, to, delay, turn: 'down' }); delay += 130 }
    }
  }
  if (fresh.length && !stock) coming.value = new Set()

  const to = spotOf('.et-top')
  const next = { top: v.top, suit: v.suit }
  if (played && from && to) {
    fly({ card: played.card, from, to, delay, turn: played.by === v.you ? 'open' : 'up', done: () => {
      // A quicker card may have landed since.
      if (props.view.top === next.top) pile.value = next
    } })
  } else pile.value = next
}, { flush: 'pre' })
onMounted(() => {
  if (props.view.status === 'playing' && !props.view.last && !calm()) { soundEffects.playCardShuffle(); void flyDeal() }
})

// --- Hand layout: cards overlap to fit, on two rows when there are many ---
const width = ref(typeof window === 'undefined' ? 390 : window.innerWidth)
const height = ref(typeof window === 'undefined' ? 844 : window.innerHeight)
const onResize = () => { width.value = window.innerWidth; height.value = window.innerHeight }
window.addEventListener('resize', onResize)
onUnmounted(() => window.removeEventListener('resize', onResize))
const cardW = computed(() => (height.value < 480 ? 52 : height.value < 640 ? 58 : width.value < 700 ? 66 : 84))
const rows = computed(() => {
  const room = Math.min(width.value, 960) - 32
  // At least 26px of every card stays visible, enough to read and to tap.
  const perRow = Math.max(5, Math.floor((room - cardW.value) / 26) + 1)
  const count = Math.max(1, Math.ceil(hand.value.length / perRow))
  const size = Math.ceil(hand.value.length / count)
  return Array.from({ length: count }, (_, i) => hand.value.slice(i * size, (i + 1) * size))
})
const step = (n: number) => (n < 2 ? 0 : Math.min(cardW.value + 6, (Math.min(width.value, 960) - 32 - cardW.value) / (n - 1)))

// --- Result ---
const result = computed(() => (props.view.status === 'result' ? props.view.result : null))
useTableMusic(() => !!result.value)
const showResult = ref(false)
let resultTimer: ReturnType<typeof setTimeout> | undefined
// A beat to see the last card land.
watch(result, (r) => {
  clearTimeout(resultTimer)
  if (r) resultTimer = setTimeout(() => { showResult.value = true }, 1300)
  else showResult.value = false
}, { immediate: true })
onUnmounted(() => clearTimeout(resultTimer))
const iWon = computed(() => !!result.value?.winners.includes(props.view.you))
const headline = computed(() => {
  const r = result.value
  if (!r) return ''
  if (r.match) return r.match.includes(props.view.you) ? 'You won the match' : `${nameOf(r.match[0])} won the match`
  if (r.winners.length > 1) return 'A tie'
  return iWon.value ? 'You won' : `${nameOf(r.winners[0])} won`
})
const ranked = computed(() => {
  const r = result.value
  if (!r) return []
  return props.view.seats.filter(s => s.id in r.left)
    .map(s => ({ ...s, left: r.left[s.id]!, hand: r.hands[s.id]!, won: r.winners.includes(s.id) }))
    .sort((a, b) => Number(b.won) - Number(a.won) || a.left - b.left)
})
const canDeal = computed(() => (isSolo.value && daily.value !== 'scored') || (props.view.kind === 'private' && props.view.host === props.view.you))

const showRules = ref(false)
const confirmLeave = ref(false)
const shared = ref(false)
async function dare() {
  const url = `${siteOrigin()}/crazy-eights${props.view.kind === 'private' ? `/${props.view.code}` : ''}`
  const text = iWon.value ? 'I just won at Crazy Eights on MercyDeck. Come and get your revenge.' : 'I want a rematch at Crazy Eights on MercyDeck. Show no pity.'
  if (navigator.share) {
    try { await navigator.share({ text, url }) } catch { /* Share sheet closed. */ }
    return
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
    shared.value = true
    setTimeout(() => { shared.value = false }, 2000)
  } catch { /* Clipboard blocked. */ }
}
function askLeave() {
  if (props.view.status === 'playing' && me.value?.inRound) confirmLeave.value = true
  else emit('leave')
}
</script>

<template>
  <div ref="root" class="et" :style="{ '--card-w': `${cardW}px` }">
    <header class="et-bar">
      <button v-focus-ring class="et-icon" aria-label="How to play" @click="showRules = true"><CircleHelp :size="20" :stroke-width="2" aria-hidden="true" /><small class="icon-word">RULES</small></button>
      <p class="et-title">Crazy Eights<span>{{ daily ? (daily === 'scored' ? 'Today\'s deal' : 'Today\'s deal, practice') : view.mode === 'action' ? 'Action' : 'Classic' }}<template v-if="view.length === 'match'"> · first to {{ view.target }}</template></span></p>
      <TableTools :online="!isSolo" :you="view.you" :seats="view.seats" @leave="askLeave" />
    </header>

    <main ref="stage" class="et-stage">
      <div class="et-table" :style="{ width: `${oval.rx * 2}px`, height: `${oval.ry * 2}px` }"><div class="et-felt" /></div>
      <div class="et-center">
        <p class="et-story">{{ story }}</p>
        <div class="et-piles">
          <button v-focus-ring class="et-stock" :class="{ call: canDraw && !hasPlay }" :disabled="!canDraw" :aria-label="view.pending ? `Draw ${view.pending} cards` : 'Draw a card'" @click="act({ kind: 'draw' })">
            <PlayingCard back class="under" />
            <PlayingCard back />
            <span class="et-left">{{ view.stock }}</span>
          </button>
          <div class="et-top" role="img" :aria-label="view.top ? `Top card: ${cardName(view.top)}. Follow ${view.suit ? SUIT_WORD[view.suit] : ''}` : ''">
            <PlayingCard v-if="pile.top" :card="pile.top" />
          </div>
        </div>
        <p v-if="pile.suit" class="et-suit" :class="`is-${pile.suit}`"><SuitMark :suit="pile.suit" />{{ SUIT_WORD[pile.suit] }}<component :is="view.dir === 1 ? RotateCw : RotateCcw" v-if="view.mode === 'action'" class="et-dir" :size="16" :stroke-width="2" :aria-label="view.dir === 1 ? 'Play goes clockwise' : 'Play goes anticlockwise'" /></p>
      </div>
      <ul class="et-seats" aria-label="Players">
        <li v-for="(s, i) in around" :key="s.id" :data-seat="s.id" class="et-seat" :class="{ on: view.turn === s.id, away: !s.connected, me: s.id === view.you }" :style="place(i)">
          <span v-if="bubbles[s.id]" class="et-say">{{ bubbles[s.id] }}</span>
          <span class="et-disc" :data-speaking="voice.speakingUserIds.has(s.id) || undefined" :style="{ '--tint': TINTS[i % TINTS.length] }">
            <WifiOff v-if="!s.connected" :size="20" :stroke-width="2" aria-label="Away" /><b v-else>{{ s.name.charAt(0).toUpperCase() }}</b>
            <span class="et-count" :class="{ low: s.cards === 1 }" :aria-label="`${s.cards} cards`">{{ s.cards }}</span>
          </span>
          <span class="et-name" :class="{ 'turn-flash': view.status === 'playing' && view.turn === s.id }"><span>{{ s.id === view.you ? 'You' : s.name.replace(/^BOT /, '') }}</span></span>
          <span v-if="s.cards === 1 && view.status === 'playing'" class="et-last">Last card</span>
          <span v-else-if="view.length === 'match'" class="et-score">{{ s.score }} pts</span>
        </li>
      </ul>
    </main>

    <section class="et-me" aria-label="Your hand">
      <div class="et-turn" :class="{ mine: myTurn }">
        <b v-if="myTurn" class="your-turn">YOUR TURN</b><span class="et-prompt" role="status">{{ myTurn ? prompt.replace(/^Your turn$/, '') : prompt }}</span>
        <span v-if="myTurn && secondsLeft !== null" class="et-secs" :class="{ hurry: secondsLeft <= 10 }">{{ secondsLeft }}s</span>
        <button v-if="canPass" v-focus-ring class="et-pass" @click="act({ kind: 'pass' })">Pass</button>
        <button v-else-if="canDraw" v-focus-ring class="et-pass" :class="{ strong: !hasPlay }" @click="act({ kind: 'draw' })">{{ view.pending ? `Draw ${view.pending}` : 'Draw' }}</button>
      </div>
      <div class="et-clock" aria-hidden="true"><i v-if="myTurn && turnEndsAt !== null" :style="{ transform: `scaleX(${clockShare})` }" /></div>
      <div v-for="(row, ri) in rows" :key="ri" class="et-row" :style="{ width: `${step(row.length) * (row.length - 1) + cardW}px` }">
        <button
          v-for="(c, i) in row"
          :key="c"
          v-focus-ring
          :data-card="c"
          class="et-card"
          :class="{ can: canPlay(c), cannot: myTurn && !canPlay(c), no: refused === c, coming: coming.has(c) }"
          :style="{ left: `${i * step(row.length)}px`, zIndex: i + 1 }"
          :aria-label="cardName(c)"
          :aria-disabled="!canPlay(c)"
          @click="tap(c)"
        ><PlayingCard :card="c" /></button>
      </div>
    </section>

    <div class="et-air" aria-hidden="true">
      <span v-for="f in flights" :key="f.id" :ref="(el) => launch(el, f)" class="et-fly" :style="{ '--card-w': `${f.to.w}px` }">
        <span class="et-flip"><PlayingCard v-if="f.card" :card="f.card" class="front" /><PlayingCard back class="rear" /></span>
      </span>
    </div>

    <p v-if="reconnecting" class="et-net" role="status">Connection lost. Getting you back to the table.</p>

    <Modal :open="!!choosing" close-on-backdrop aria-label="Choose a suit" @close="choosing = null">
      <div class="et-pick">
        <h2>Choose a suit</h2>
        <div class="et-suits">
          <button v-for="s in SUITS" :key="s" v-focus-ring :class="`is-${s}`" @click="choose(s)">
            <SuitMark :suit="s" />{{ SUIT_WORD[s] }}
            <small>{{ view.hand.filter(c => suitOf(c) === s && rankOf(c) !== '8').length }} in hand</small>
          </button>
        </div>
      </div>
    </Modal>

    <Modal :open="showResult && !!result" :close-on-esc="false" aria-label="Round result">
      <div v-if="result" class="et-result">
        <p v-if="me?.inRound" class="verdict" :class="{ won: iWon }">{{ iWon ? 'YOU WON' : 'YOU LOST' }}</p>
        <h2>{{ headline }}</h2>
        <p class="et-sub"><template v-if="result.blocked">Nobody could play. Lowest hand wins. </template>{{ iWon ? '+' : '' }}{{ result.points }} points<template v-if="view.length === 'match'"> · first to {{ view.target }}</template></p>
        <ol>
          <li v-for="s in ranked" :key="s.id" :class="{ won: s.won }">
            <span class="r-name">{{ s.id === view.you ? 'You' : s.name }}</span>
            <span class="r-cards" aria-hidden="true"><PlayingCard v-for="(c, i) in s.hand.slice(0, 8)" :key="c" :card="c" :style="{ '--card-w': '26px', marginLeft: i ? '-10px' : 0 }" /><small v-if="s.hand.length > 8">+{{ s.hand.length - 8 }}</small></span>
            <span class="r-pts">{{ view.length === 'match' ? s.score : s.won ? 'Won' : `${s.left} left` }}</span>
          </li>
        </ol>
        <template v-if="daily === 'scored'">
          <p v-if="dailyBoard?.rank" class="et-sub">You are number {{ dailyBoard.rank }} of {{ dailyBoard.played }} today.</p>
          <Button variant="primary" size="md" block @click="emit('leave')">See today's board</Button>
        </template>
        <Button v-else-if="canDeal" variant="primary" size="md" block @click="deal">{{ daily ? 'Play it again' : result.match ? 'New match' : 'Next round' }}</Button>
        <p v-else class="et-wait">{{ nextIn !== null ? `Next round in ${nextIn}` : `Waiting for ${nameOf(view.host)} to deal` }}</p>
        <div class="et-links">
          <button v-focus-ring @click="dare">{{ shared ? 'Link copied' : 'Dare a friend' }}</button>
          <button v-if="daily !== 'scored'" v-focus-ring @click="emit('leave')">Leave table</button>
        </div>
      </div>
    </Modal>

    <Modal :open="confirmLeave" close-on-backdrop aria-label="Leave the table?" @close="confirmLeave = false">
      <div class="et-result">
        <h2>Leave the table?</h2>
        <p class="et-sub">{{ daily === 'scored' ? 'Your deal is saved. Come back today to finish it.' : isSolo ? 'This game will not be saved.' : 'A computer player will play the rest of your hand.' }}</p>
        <Button variant="danger" size="md" block @click="emit('leave')">Leave</Button>
        <div class="et-links"><button v-focus-ring @click="confirmLeave = false">Keep playing</button></div>
      </div>
    </Modal>

    <TableTip
      v-if="!result"
      :stuck="myTurn && !hasPlay && canDraw ? (view.pending ? `No 2 to play. Tap Draw ${view.pending}.` : 'No card to play. Tap the deck to draw.') : ''"
      :note="view.last?.effect || view.last?.suit ? story : ''" :note-key="view.n"
    />

    <EightsRules v-if="showRules" @close="showRules = false" />
  </div>
</template>

<style scoped>
.et {
  position: fixed;
  inset: 0;
  z-index: var(--z-cards);
  display: flex;
  flex-direction: column;
  background: var(--bg-concrete);
  overflow: hidden auto;
  padding-top: env(safe-area-inset-top);
}
.et-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-1); padding: var(--spacing-1) var(--spacing-2); }
.et-icon { align-content: center; display: grid; place-items: center; width: 44px; height: 44px; background: none; border: none; border-radius: var(--radius-md); color: var(--text-secondary); cursor: pointer; }
.et-icon:hover { color: var(--text-primary); }
.et-title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: var(--text-base); font-weight: 700; text-align: center; line-height: 1.2; }
.et-title span { display: block; font-size: var(--text-xs); font-weight: 500; color: var(--text-secondary); }

.et-stage { position: relative; flex: 1; min-height: 340px; }
/* A wooden rail with a brass line inside it, then the cloth. */
.et-table {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  padding: 14px; border-radius: 50%;
  background: conic-gradient(from 20deg, #5a3620, #3a2113, #6b4227, #3f2415, #5a3620, #35200f, #64402a, #5a3620);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.7), inset 0 2px 3px rgba(255, 220, 180, 0.35), inset 0 -3px 6px rgba(0, 0, 0, 0.6);
}
.et-felt {
  width: 100%; height: 100%; border-radius: 50%; border: 2px solid #c9993f;
  background: radial-gradient(circle at 50% 40%, #1b6a5f 0%, #0f4a43 50%, #08302c 100%);
  box-shadow: inset 0 6px 22px rgba(0, 0, 0, 0.6);
}
.et-center { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; gap: var(--spacing-2); width: 210px; }
.et-story { display: grid; place-items: end center; min-height: 2.6em; font-size: var(--text-sm); line-height: 1.3; color: #d3e6e2; text-align: center; }
.et-piles { display: flex; align-items: center; gap: var(--spacing-4); --card-w: clamp(56px, 9vh, 88px); }
.et-stock { position: relative; padding: 0; background: none; border: none; border-radius: var(--radius-md); cursor: pointer; isolation: isolate; }
.et-stock:disabled { cursor: default; }
.et-stock .under { position: absolute; top: 4px; left: 4px; z-index: -1; }
.et-stock.call { animation: call 1.4s var(--ease-soft) infinite; }
@keyframes call { 50% { transform: translateY(-5px); } }
.et-left { position: absolute; bottom: -9px; left: 50%; transform: translateX(-50%); padding: 0 var(--spacing-2); border-radius: var(--radius-pill); background: #071f1d; color: #dcebe8; font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.et-top { width: var(--card-w); height: calc(var(--card-w) * 1.42); }
.et-dir { color: #57534a; }

.et-seats { list-style: none; }
.et-seat { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; width: 104px; }
.et-disc {
  position: relative; display: grid; place-items: center; width: 48px; height: 48px; border-radius: 50%;
  background: var(--tint); color: #fff; font-size: var(--text-lg);
  box-shadow: 0 0 0 3px #0a0a0b, 0 4px 12px rgba(0, 0, 0, 0.6); transition: box-shadow var(--duration-snap) var(--ease-snap);
}
.et-seat.on .et-disc { box-shadow: 0 0 0 3px #0a0a0b, 0 0 0 6px var(--color-hazard), 0 0 22px rgba(255, 204, 0, 0.45); }
.et-seat.away { opacity: 0.6; }
.et-count { position: absolute; right: -9px; bottom: -4px; display: grid; place-items: center; min-width: 22px; height: 26px; padding: 0 3px; border-radius: 4px; border: 1px solid #c9993f; background: #6d1520; font-family: var(--font-body); font-size: var(--text-xs); font-weight: 700; font-variant-numeric: tabular-nums; }
.et-count.low { background: var(--color-hazard); color: #14110a; }
.et-name { display: flex; align-items: center; justify-content: center; gap: var(--spacing-1); max-width: 100%; margin-top: 5px; padding: 1px 6px; border-radius: var(--radius-pill); background: rgba(10, 10, 11, 0.86); font-size: var(--text-xs); font-weight: 600; white-space: nowrap; }
.et-name span { overflow: hidden; text-overflow: ellipsis; }
.et-score, .et-last { padding: 0 var(--spacing-1); border-radius: var(--radius-sm); background: rgba(10, 10, 11, 0.86); font-size: var(--text-xs); color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.et-last { color: #ffd84d; font-weight: 700; }

.et-air { position: fixed; inset: 0; z-index: var(--z-drag); pointer-events: none; overflow: hidden; }
.et-fly { position: absolute; top: 0; left: 0; transform-origin: 0 0; perspective: 700px; will-change: transform; }
.et-flip { position: relative; display: block; transform-style: preserve-3d; }
.et-flip > * { backface-visibility: hidden; }
.et-flip .rear { transform: rotateY(180deg); }
.et-flip .front + .rear { position: absolute; inset: 0; }
.et-suit { display: inline-flex; align-items: center; gap: var(--spacing-2); padding: var(--spacing-1) var(--spacing-3); border-radius: var(--radius-pill); background: #f4eddf; font-size: var(--text-sm); font-weight: 700; }
.is-S { color: #1b1f2a; }
.is-H { color: #c8102e; }
.is-C { color: #0b6b46; }
.is-D { color: #b34700; }

.et-me { padding: 0 var(--spacing-4) calc(var(--spacing-4) + env(safe-area-inset-bottom)); }
.et-turn { display: flex; align-items: center; justify-content: center; gap: var(--spacing-3); min-height: 44px; color: var(--text-secondary); font-size: var(--text-base); }
.et-turn.mine .et-prompt { color: var(--text-primary); font-weight: 700; }
.et-secs { min-width: 2.4em; font-variant-numeric: tabular-nums; }
.et-secs.hurry { color: #ff8a8a; font-weight: 700; }
.et-pass { min-height: 44px; padding: 0 var(--spacing-4); border: 1px solid var(--text-muted); border-radius: var(--radius-md); background: none; color: var(--text-primary); font: inherit; font-weight: 600; cursor: pointer; }
.et-pass.strong { background: var(--color-hazard); border-color: var(--color-hazard); color: #14110a; }
.et-clock { height: 3px; max-width: 320px; margin: var(--spacing-2) auto var(--spacing-4); border-radius: var(--radius-pill); overflow: hidden; }
.et-clock i { display: block; height: 100%; background: var(--color-hazard); transform-origin: left; transition: transform 250ms linear; }
.et-row { position: relative; height: calc(var(--card-w) * 1.42); margin: 0 auto; }
.et-row + .et-row { margin-top: calc(var(--card-w) * -0.62); }
.et-card { position: absolute; top: 0; padding: 0; background: none; border: none; border-radius: var(--radius-md); cursor: pointer; transition: transform var(--duration-snap) var(--ease-snap), left var(--duration-soft) var(--ease-strut), filter var(--duration-snap) var(--ease-snap); }
.et-card.can { transform: translateY(-10px); }
.et-card.cannot { filter: brightness(0.62); cursor: default; }
.et-card.coming { visibility: hidden; }
.et-card.no { animation: no 300ms var(--ease-soft); }
@keyframes no { 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
@media (hover: hover) { .et-card.can:hover { transform: translateY(-18px); } }

.et-net { position: absolute; top: 56px; left: 50%; transform: translateX(-50%); z-index: var(--z-toast); width: max-content; max-width: 90vw; padding: var(--spacing-2) var(--spacing-4); border-radius: var(--radius-pill); background: var(--surface-metal); font-size: var(--text-sm); }

.et-pick, .et-result { width: min(400px, calc(100vw - 32px)); padding: var(--spacing-6); border-radius: var(--radius-lg); background: var(--bg-concrete-light); text-align: center; }
.et-pick h2, .et-result h2 { font-size: var(--text-2xl); font-weight: 700; line-height: 1.2; }
.et-suits { display: grid; grid-template-columns: 1fr 1fr; gap: var(--spacing-3); margin-top: var(--spacing-4); }
.et-suits button { display: flex; flex-direction: column; align-items: center; gap: var(--spacing-1); padding: var(--spacing-4); border: none; border-radius: var(--radius-md); background: #f4eddf; font: inherit; font-weight: 700; cursor: pointer; }
.et-suits .suit { font-size: 40px; }
.et-suits small { font-weight: 500; color: #57534a; }
.et-sub { margin: var(--spacing-1) 0 var(--spacing-4); color: var(--text-secondary); }
.et-result ol { list-style: none; margin-bottom: var(--spacing-6); }
.et-result li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: var(--spacing-3); min-height: 48px; text-align: left; font-size: var(--text-sm); color: var(--text-secondary); }
.et-result li.won { color: var(--text-primary); font-weight: 700; }
.r-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.r-cards { display: flex; align-items: center; }
.r-cards small { margin-left: var(--spacing-1); }
.r-pts { min-width: 3.6em; text-align: right; font-variant-numeric: tabular-nums; }
.et-wait { min-height: 44px; display: grid; place-items: center; font-weight: 600; }
.et-links { display: flex; justify-content: center; gap: var(--spacing-4); margin-top: var(--spacing-2); }
.et-links button { min-height: 44px; padding: 0 var(--spacing-2); background: none; border: none; color: var(--text-secondary); font: inherit; font-size: var(--text-sm); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
@media (min-width: 700px) and (min-height: 700px) {
  .et-center { width: 300px; gap: var(--spacing-3); }
  .et-story { font-size: var(--text-base); }
  .et-piles { gap: var(--spacing-6); --card-w: clamp(76px, 11vh, 108px); }
  .et-seat { width: 132px; }
  .et-disc { width: 60px; height: 60px; font-size: var(--text-xl); }
}
/* Short screens: small phones, then phones on their side. */
@media (max-height: 640px) {
  .et-stage { min-height: 300px; }
  .et-piles { --card-w: 50px; }
  .et-disc { width: 40px; height: 40px; }
  .et-clock { margin-block: 0 var(--spacing-3); }
  .et-me { padding-bottom: calc(var(--spacing-2) + env(safe-area-inset-bottom)); }
}
@media (max-height: 480px) {
  .et-title span { display: inline; margin-left: var(--spacing-2); }
  .et-stage { min-height: 150px; }
  .et-center { flex-direction: row; justify-content: center; width: 330px; gap: var(--spacing-3); }
  .et-story { order: 2; flex: 1; min-height: 0; font-size: var(--text-xs); text-align: left; }
  .et-piles { --card-w: 42px; }
  .et-seat { flex-direction: row; gap: var(--spacing-1); width: auto; }
  .et-seat.me { display: none; }
  .et-disc { width: 32px; height: 32px; flex: none; }
  .et-name { margin: 0 0 0 var(--spacing-2); max-width: 96px; }
  .et-score, .et-last { display: none; }
}
@media (prefers-reduced-motion: reduce) { .et-stock.call, .et-card.no { animation: none; } .et-card, .et-clock i { transition: none; } }
.et-say { position: absolute; bottom: 100%; left: 50%; z-index: 30; transform: translate(-50%, 8px); width: max-content; max-width: 130px; padding: 4px 9px; border-radius: 12px; background: #fff; color: #14110a; font-size: var(--text-xs); font-weight: 600; line-height: 1.25; text-align: center; overflow-wrap: anywhere; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5); pointer-events: none; }
.et-disc[data-speaking] { outline: 3px solid var(--color-neon-green); outline-offset: 2px; }
@media (max-width: 374px) { .et-icon { width: 36px; height: 36px; } .et-title { font-size: var(--text-sm); } }
.your-turn { font-family: var(--font-display); font-size: var(--text-lg); letter-spacing: 0.12em; color: #00ff66; white-space: nowrap; }
.verdict { margin: 0; font-family: var(--font-display); font-size: clamp(2rem, 9vw, 3rem); line-height: 1.1; letter-spacing: 0.08em; color: #ff4d5e; }
.verdict.won { color: #00ff66; }
.icon-word { display: block; margin-top: 1px; font-size: 9px; font-weight: 700; line-height: 1; letter-spacing: 0.04em; }
</style>
