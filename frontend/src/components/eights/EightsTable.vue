<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { ArrowLeft, CircleHelp, RotateCcw, RotateCw, WifiOff } from 'lucide-vue-next'
import Button from '../ui/Button.vue'
import Modal from '../ui/Modal.vue'
import PlayingCard from './PlayingCard.vue'
import SuitMark from './SuitMark.vue'
import EightsRules from './EightsRules.vue'
import { useEights } from '../../composables/useEights'
import { soundEffects } from '../../composables/useSoundEffects'
import { siteOrigin } from '../../utils/siteOrigin'
import { RANKS, SUITS, fits, rankOf, suitOf, type CardId, type Suit } from '../../../../shared/eights/engine'
import { TURN_MS, type TableView } from '../../../../shared/eights/table'

const props = defineProps<{ view: TableView }>()
const emit = defineEmits<{ leave: [] }>()
const { act, deal, turnEndsAt, nextAt, reconnecting, isSolo } = useEights()

const SUIT_WORD: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' }
const RANK_WORD: Record<string, string> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' }
const cardName = (c: CardId) => `${RANK_WORD[rankOf(c)] ?? rankOf(c)} of ${SUIT_WORD[suitOf(c)].toLowerCase()}`

const now = ref(Date.now())
const clock = setInterval(() => { now.value = Date.now() }, 250)
onUnmounted(() => clearInterval(clock))

const me = computed(() => props.view.seats.find(s => s.id === props.view.you))
const others = computed(() => {
  const at = props.view.seats.findIndex(s => s.id === props.view.you)
  const list = [...props.view.seats.slice(at + 1), ...props.view.seats.slice(0, Math.max(0, at))]
  return list.filter(s => s.inRound)
})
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

watch(() => props.view.n, () => {
  const l = props.view.last
  if (props.view.status === 'lobby' || !l) return
  if (l.kind === 'play') soundEffects.playCardThrow()
  else if (l.kind !== 'pass') soundEffects.playCardPick()
})
watch(() => props.view.status, (s) => { if (s === 'playing') soundEffects.playCardShuffle() })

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
const showResult = ref(false)
let resultTimer: ReturnType<typeof setTimeout> | undefined
// A beat to see the last card land.
watch(result, (r) => {
  clearTimeout(resultTimer)
  if (r) resultTimer = setTimeout(() => { showResult.value = true }, 900)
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
const canDeal = computed(() => isSolo.value || (props.view.kind === 'private' && props.view.host === props.view.you))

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
  <div class="et" :style="{ '--card-w': `${cardW}px` }">
    <header class="et-bar">
      <button v-focus-ring class="et-icon" aria-label="Leave the table" @click="askLeave"><ArrowLeft :size="20" :stroke-width="2" aria-hidden="true" /></button>
      <p class="et-title">Crazy Eights<span>{{ view.mode === 'action' ? 'Action' : 'Classic' }}<template v-if="view.length === 'match'"> · first to {{ view.target }}</template></span></p>
      <button v-focus-ring class="et-icon" aria-label="Rules" @click="showRules = true"><CircleHelp :size="20" :stroke-width="2" aria-hidden="true" /></button>
    </header>

    <ul class="et-seats" aria-label="Other players">
      <li v-for="s in others" :key="s.id" class="et-seat" :class="{ on: view.turn === s.id, away: !s.connected }">
        <span class="et-fan" aria-hidden="true">
          <PlayingCard v-for="i in Math.min(s.cards, 5)" :key="i" back :style="{ '--card-w': '20px', marginLeft: i > 1 ? '-13px' : 0 }" />
        </span>
        <span class="et-name"><WifiOff v-if="!s.connected" :size="14" :stroke-width="2" aria-label="Away" /><span>{{ s.name.replace(/^BOT /, '') }}</span></span>
        <span class="et-count" :class="{ low: s.cards === 1 }"><b v-if="s.bot" class="et-bot">BOT</b>{{ s.cards === 1 ? 'Last card' : `${s.cards} cards` }}</span>
        <span v-if="view.length === 'match'" class="et-score">{{ s.score }} pts</span>
      </li>
    </ul>

    <main class="et-felt">
      <component :is="view.dir === 1 ? RotateCw : RotateCcw" v-if="view.mode === 'action'" class="et-dir" :size="16" :stroke-width="2" :aria-label="view.dir === 1 ? 'Play goes clockwise' : 'Play goes anticlockwise'" />
      <p class="et-story">{{ story }}</p>
      <div class="et-piles">
        <button v-focus-ring class="et-stock" :class="{ call: canDraw && !hasPlay }" :disabled="!canDraw" :aria-label="view.pending ? `Draw ${view.pending} cards` : 'Draw a card'" @click="act({ kind: 'draw' })">
          <PlayingCard back class="under" />
          <PlayingCard back />
          <span class="et-left">{{ view.stock }}</span>
        </button>
        <div class="et-top" role="img" :aria-label="view.top ? `Top card: ${cardName(view.top)}. Follow ${view.suit ? SUIT_WORD[view.suit] : ''}` : ''">
          <Transition name="land">
            <PlayingCard v-if="view.top" :key="view.top" :card="view.top" class="et-shown" />
          </Transition>
        </div>
      </div>
      <p v-if="view.suit" class="et-suit" :class="`is-${view.suit}`"><SuitMark :suit="view.suit" />{{ SUIT_WORD[view.suit] }}</p>
    </main>

    <section class="et-me" aria-label="Your hand">
      <div class="et-turn" :class="{ mine: myTurn }">
        <span class="et-prompt" role="status">{{ prompt }}</span>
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
          class="et-card"
          :class="{ can: canPlay(c), cannot: myTurn && !canPlay(c), no: refused === c }"
          :style="{ left: `${i * step(row.length)}px`, zIndex: i + 1 }"
          :aria-label="cardName(c)"
          :aria-disabled="!canPlay(c)"
          @click="tap(c)"
        ><PlayingCard :card="c" /></button>
      </div>
    </section>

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
        <h2>{{ headline }}</h2>
        <p class="et-sub"><template v-if="result.blocked">Nobody could play. Lowest hand wins. </template>{{ iWon ? '+' : '' }}{{ result.points }} points<template v-if="view.length === 'match'"> · first to {{ view.target }}</template></p>
        <ol>
          <li v-for="s in ranked" :key="s.id" :class="{ won: s.won }">
            <span class="r-name">{{ s.id === view.you ? 'You' : s.name }}</span>
            <span class="r-cards" aria-hidden="true"><PlayingCard v-for="(c, i) in s.hand.slice(0, 8)" :key="c" :card="c" :style="{ '--card-w': '26px', marginLeft: i ? '-10px' : 0 }" /><small v-if="s.hand.length > 8">+{{ s.hand.length - 8 }}</small></span>
            <span class="r-pts">{{ view.length === 'match' ? s.score : s.won ? 'Won' : `${s.left} left` }}</span>
          </li>
        </ol>
        <Button v-if="canDeal" variant="primary" size="md" block @click="deal">{{ result.match ? 'New match' : 'Next round' }}</Button>
        <p v-else class="et-wait">{{ nextIn !== null ? `Next round in ${nextIn}` : `Waiting for ${nameOf(view.host)} to deal` }}</p>
        <div class="et-links">
          <button v-focus-ring @click="dare">{{ shared ? 'Link copied' : 'Dare a friend' }}</button>
          <button v-focus-ring @click="emit('leave')">Leave table</button>
        </div>
      </div>
    </Modal>

    <Modal :open="confirmLeave" close-on-backdrop aria-label="Leave the table?" @close="confirmLeave = false">
      <div class="et-result">
        <h2>Leave the table?</h2>
        <p class="et-sub">{{ isSolo ? 'This game will not be saved.' : 'A bot will play the rest of your hand.' }}</p>
        <Button variant="danger" size="md" block @click="emit('leave')">Leave</Button>
        <div class="et-links"><button v-focus-ring @click="confirmLeave = false">Keep playing</button></div>
      </div>
    </Modal>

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
.et-bar { display: flex; align-items: center; justify-content: space-between; padding: var(--spacing-1) var(--spacing-2); }
.et-icon { display: grid; place-items: center; width: 44px; height: 44px; background: none; border: none; border-radius: var(--radius-md); color: var(--text-secondary); cursor: pointer; }
.et-icon:hover { color: var(--text-primary); }
.et-title { font-size: var(--text-base); font-weight: 700; text-align: center; line-height: 1.2; }
.et-title span { display: block; font-size: var(--text-xs); font-weight: 500; color: var(--text-secondary); }

.et-seats { list-style: none; display: flex; flex-wrap: wrap; justify-content: center; gap: var(--spacing-2); padding: 0 var(--spacing-3); }
.et-seat {
  display: flex; flex-direction: column; align-items: center; flex: 1 1 100px; min-width: 100px; max-width: 130px;
  padding: var(--spacing-2) var(--spacing-1); border-radius: var(--radius-lg);
  background: var(--surface-metal-dark); border: 2px solid transparent; transition: border-color var(--duration-snap) var(--ease-snap);
}
.et-seat.on { border-color: var(--color-hazard); }
.et-seat.away { opacity: 0.55; }
.et-fan { display: flex; height: 30px; }
.et-name { display: flex; align-items: center; gap: var(--spacing-1); max-width: 104px; font-size: var(--text-xs); font-weight: 600; white-space: nowrap; overflow: hidden; }
.et-name svg { flex: none; }
.et-name span { overflow: hidden; text-overflow: ellipsis; }
.et-bot { margin-right: var(--spacing-1); font-size: 10px; letter-spacing: 0.16em; color: #9fd8ff; }
.et-count, .et-score { font-size: var(--text-xs); color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.et-count.low { color: #ffd84d; font-weight: 700; }

.et-felt {
  position: relative; flex: 1; min-height: 180px; margin: var(--spacing-3); align-self: center; width: calc(100% - 2 * var(--spacing-3)); max-width: 1080px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--spacing-3);
  border-radius: 28px; border: 1px solid #1c4a44;
  background: radial-gradient(ellipse at 50% 42%, #14534b 0%, #0b332f 55%, #071f1d 100%);
}
.et-dir { position: absolute; top: var(--spacing-3); right: var(--spacing-3); color: #9cc9c1; }
.et-story { min-height: 1.5em; padding: 0 var(--spacing-8); font-size: var(--text-sm); color: #c4ddd8; text-align: center; }
.et-piles { display: flex; align-items: center; gap: var(--spacing-6); --card-w: clamp(76px, 13vh, 108px); }
.et-stock { position: relative; padding: 0; background: none; border: none; border-radius: var(--radius-md); cursor: pointer; }
.et-stock:disabled { cursor: default; }
.et-stock .under { position: absolute; top: 4px; left: 4px; z-index: -1; }
.et-stock { isolation: isolate; }
.et-stock.call { animation: call 1.4s var(--ease-soft) infinite; }
@keyframes call { 50% { transform: translateY(-5px); } }
.et-left { position: absolute; bottom: -10px; left: 50%; transform: translateX(-50%); padding: 0 var(--spacing-2); border-radius: var(--radius-pill); background: #071f1d; color: #dcebe8; font-size: var(--text-xs); font-variant-numeric: tabular-nums; }
.et-top { position: relative; width: var(--card-w); height: calc(var(--card-w) * 1.42); }
.et-shown { position: absolute; inset: 0; }
.land-enter-active { transition: transform var(--duration-soft) var(--ease-strut), opacity var(--duration-snap) var(--ease-snap); z-index: 1; }
.land-enter-from { transform: translateY(-46px) rotate(-9deg) scale(1.12); opacity: 0; }
.land-leave-active { transition: opacity 1ms linear var(--duration-soft); }
.land-leave-to { opacity: 0; }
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
@media (min-width: 700px) { .et-seat { flex-basis: 140px; max-width: 160px; } .et-name { max-width: 132px; } }
/* Short screens: small phones, then phones on their side. */
@media (max-height: 640px) {
  .et-fan { display: none; }
  .et-seat { padding: var(--spacing-1); }
  .et-score { display: none; }
  .et-felt { min-height: 168px; margin-block: var(--spacing-2); gap: var(--spacing-2); }
  .et-piles { --card-w: 62px; }
  .et-clock { margin-bottom: var(--spacing-3); }
  .et-me { padding-bottom: calc(var(--spacing-2) + env(safe-area-inset-bottom)); }
}
@media (max-height: 480px) {
  .et-title span { display: inline; margin-left: var(--spacing-2); }
  .et-seats { flex-wrap: nowrap; }
  .et-seat { flex-direction: row; justify-content: center; gap: var(--spacing-2); flex: 0 1 auto; min-width: 0; max-width: none; padding: 0 var(--spacing-2); }
  .et-felt { flex-direction: row; min-height: 88px; gap: var(--spacing-6); border-radius: var(--radius-lg); }
  .et-story { order: 2; min-width: 12em; padding: 0; }
  .et-piles { --card-w: 48px; }
  .et-left { bottom: -4px; }
  .et-clock { margin-block: 0 var(--spacing-3); }
}
@media (prefers-reduced-motion: reduce) { .et-stock.call, .et-card.no { animation: none; } .et-card, .land-enter-active, .et-clock i { transition: none; } }
</style>
