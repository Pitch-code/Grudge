<script setup lang="ts">
/**
 * The table every classic card game is played on: seats round the felt, your
 * hand fanned below, cards that fly to where they go, the clock and the result.
 * A game supplies what goes in the middle and which cards may be tapped.
 */
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowDownUp, CircleHelp, WifiOff } from 'lucide-vue-next'
import LoungeSeat from './LoungeSeat.vue'
import TableTip from '../TableTip.vue'
import { showTurnBanner } from '../../composables/useGameFeel'
import Button from '../ui/Button.vue'
import Modal from '../ui/Modal.vue'
import TableTools from '../social/TableTools.vue'
import { useTableSocial } from '../../composables/useTableSocial'
import { useVoiceStore } from '../../stores/voiceStore'
import PlayingCard from '../eights/PlayingCard.vue'
import { META } from './meta'
import { useCardGame } from '../../composables/useCardGame'
import { soundEffects } from '../../composables/useSoundEffects'
import { siteOrigin } from '../../utils/siteOrigin'
import { useTableMusic } from '../../composables/useTableMusic'
import type { CardId } from '../../../../shared/cards/deck'
import { TURN_MS, type TableView } from '../../../../shared/cards/table'

const props = defineProps<{
  game: string
  view: TableView<any>
  /** Your cards in the order to show them. */
  hand: CardId[]
  playable: CardId[]
  /** You are being waited for. */
  active: boolean
  picked: CardId[]
  marked: CardId[]
  prompt: string
  action: { label: string; disabled: boolean; run: () => void } | null
  /** A second button, for a game that offers a choice. */
  alt?: { label: string; run: () => void } | null
  /** A line under each seat. */
  notes: Record<string, string>
  /** Where a card that leaves the screen goes: a seat id, a `data-spot` name, or nowhere. */
  exitTo: (card: CardId, before: TableView<any>) => string | null
  /** The round has only just been dealt, so deal it on screen. */
  fresh: boolean
  /** Height a game adds under each seat for its own cards. */
  seatExtra?: number
  /** What to do when nothing in your hand can be played. */
  stuck?: string
  /** A word on what just happened, and what marks it as new. */
  note?: string
  noteKey?: string | number | null
  /** Premium table: how the hand splits into melds and loose cards, in hand order. */
  groups?: { n: number; label: string; ok: boolean }[]
  /** Premium table: changes the order of the loose cards. */
  sort?: (() => void) | null
}>()
const emit = defineEmits<{ card: [CardId]; leave: [] }>()

// The meta list imports the game tables, which import this file, so it is read late.
const meta = computed(() => META[props.game]!)
const store = useCardGame(props.game)
const { deal, turnEndsAt, nextAt, reconnecting, isSolo, daily, dailyBoard } = store

const SUIT_WORD: Record<string, string> = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }
const RANK_WORD: Record<string, string> = { A: 'Ace', J: 'Jack', Q: 'Queen', K: 'King' }
const cardName = (c: CardId) => { const [s, r] = c.split('-'); return `${RANK_WORD[r!] ?? r} of ${SUIT_WORD[s!]}` }
const TINTS = ['#e0455f', '#2f86c9', '#8a55c9', '#d18a1d']
const lounge = computed(() => !!meta.value.lounge)

const { bubbles } = useTableSocial()
const voice = useVoiceStore()

const now = ref(Date.now())
const clock = setInterval(() => { now.value = Date.now() }, 200)
onUnmounted(() => clearInterval(clock))

/** Seats in turn order, you first, so you always sit nearest. */
const around = computed(() => {
  const at = Math.max(0, props.view.seats.findIndex(s => s.id === props.view.you))
  return [...props.view.seats.slice(at), ...props.view.seats.slice(0, at)].filter(s => s.inRound)
})
const angleOf = (id: string) => Math.PI / 2 + (Math.max(0, around.value.findIndex(s => s.id === id)) * 2 * Math.PI) / Math.max(1, around.value.length)

// --- The table takes the space there is; seats sit on its rim ---
const stage = ref<HTMLElement | null>(null)
const box = ref({ w: 390, h: 420 })
const win = ref({ w: typeof window === 'undefined' ? 390 : window.innerWidth, h: typeof window === 'undefined' ? 844 : window.innerHeight })
let sizer: ResizeObserver | undefined
const onResize = () => { win.value = { w: window.innerWidth, h: window.innerHeight } }
onMounted(() => {
  window.addEventListener('resize', onResize)
  if (!stage.value) return
  const read = () => { if (stage.value) box.value = { w: stage.value.clientWidth, h: stage.value.clientHeight } }
  read()
  sizer = new ResizeObserver(read)
  sizer.observe(stage.value)
})
onUnmounted(() => { window.removeEventListener('resize', onResize); sizer?.disconnect() })
const oval = computed(() => {
  const flat = box.value.h < 250
  const ry = Math.max(flat ? 48 : 110, (box.value.h - (flat ? 40 : 100 + (props.seatExtra ?? 0))) / 2)
  const rx = Math.max(110, (box.value.w - (flat ? (props.seatExtra ? 232 : 164) : 92)) / 2)
  if (flat) return { rx: Math.min(rx, ry * 5), ry }
  // Tall phones get a tall table; wide screens a wide one.
  return { rx: Math.min(rx, ry * 1.5, 400), ry: Math.min(ry, rx * 1.3, 300) }
})
function place(id: string) {
  const a = angleOf(id)
  return { left: `${box.value.w / 2 + Math.cos(a) * oval.value.rx}px`, top: `${box.value.h / 2 + Math.sin(a) * oval.value.ry}px` }
}

// --- The premium table: opponents along the top, the middle below them, you at the bottom ---
const short = computed(() => win.value.h < 520)
const others = computed(() => around.value.filter(s => s.id !== props.view.you))
const meSeat = computed(() => around.value.find(s => s.id === props.view.you))
const seatW = computed(() => (short.value ? 140 : win.value.w >= 900 ? 122 : 92))
const seatH = computed(() => (short.value ? 46 : 92))
function placeTop(i: number) {
  const n = others.value.length
  const { w, h } = box.value
  const at = n < 2 ? [0.5] : n === 2 ? [0.18, 0.82] : [0.14, 0.5, 0.86]
  const x = Math.max(seatW.value / 2 + 4, Math.min(w - seatW.value / 2 - 4, w * at[i]!))
  // The ends of the row sit lower, following the curve of the table.
  const drop = short.value || at[i] === 0.5 ? 0 : Math.min(30, h * 0.06)
  return { left: `${x}px`, top: `${seatH.value / 2 + 8 + drop}px` }
}
/** The clear room under the opponents, for the piles and melds. */
const area = computed(() => {
  const top = seatH.value + (short.value ? 10 : 30)
  const w = Math.max(200, Math.min(box.value.w - 20, 820))
  const h = Math.max(96, box.value.h - top - 4)
  return { w, h, cx: box.value.w / 2, cy: top + h / 2 }
})
const centreSize = computed(() => (lounge.value ? { rx: area.value.w / 2, ry: area.value.h / 2, open: true } : { ...oval.value, open: false }))

// --- Your hand, fanned ---
const cardW = computed(() => (win.value.h < 480 ? 46 : win.value.h < 640 ? 56 : win.value.w < 700 ? 64 : 86))
const fan = computed(() => {
  const n = props.hand.length
  const room = Math.min(win.value.w, 900) - 24 - cardW.value * 0.5
  // A big hand keeps enough of each card showing to read it, and scrolls.
  const step = n < 2 ? 0 : Math.max(cardW.value * 0.36, Math.min(cardW.value * 0.7, (room - cardW.value) / (n - 1)))
  const mid = (n - 1) / 2
  // A hand that scrolls lies flatter, so its end cards stay within reach.
  const turn = n < 2 ? 0 : step * (n - 1) + cardW.value > room ? 6 / mid : Math.min(3, 30 / n)
  if (lounge.value) return grouped()
  return {
    width: step * (n - 1) + cardW.value,
    height: cardW.value * 1.65 + 16,
    cards: props.hand.map((c, i) => ({ c, left: i * step, rot: (i - mid) * turn, drop: ((i - mid) ** 2 / Math.max(36, mid * mid)) * cardW.value * 0.126 })),
    labels: [] as { key: string; label: string; ok: boolean; left: number; width: number }[],
  }
})
/** The premium hand lies flat, with a gap between each meld and its name underneath. */
function grouped() {
  const n = props.hand.length
  const cw = cardW.value
  const groups = props.groups?.length ? props.groups : [{ n, label: '', ok: false }]
  const count = groups.filter(g => g.n).length
  const gap = Math.round(cw * 0.2)
  const room = Math.min(win.value.w, 1000) - 40 - cw * count - gap * Math.max(0, count - 1)
  const step = n <= count ? 0 : Math.max(cw * 0.36, Math.min(cw * 0.62, room / (n - count)))
  const cards: { c: CardId; left: number; rot: number; drop: number }[] = []
  const labels: { key: string; label: string; ok: boolean; left: number; width: number }[] = []
  let x = 0
  let at = 0
  for (const g of groups) {
    if (!g.n) continue
    const width = step * (g.n - 1) + cw
    for (let k = 0; k < g.n; k++) cards.push({ c: props.hand[at + k]!, left: x + k * step, rot: 0, drop: 0 })
    if (g.label) labels.push({ key: props.hand[at]!, label: g.label, ok: g.ok, left: x, width })
    at += g.n
    x += width + gap
  }
  return { width: Math.max(cw, x - gap), height: cw * 1.42 + 42, cards, labels }
}
const inGroup = computed(() => {
  const out = new Set<CardId>()
  let at = 0
  for (const g of props.groups ?? []) {
    if (g.ok) for (const c of props.hand.slice(at, at + g.n)) out.add(c)
    at += g.n
  }
  return out
})

const refused = ref<CardId | null>(null)
let refusedTimer: ReturnType<typeof setTimeout> | undefined
onUnmounted(() => clearTimeout(refusedTimer))
function tap(c: CardId) {
  if (props.playable.includes(c)) { emit('card', c); return }
  if (!props.active) return
  refused.value = c
  clearTimeout(refusedTimer)
  refusedTimer = setTimeout(() => { refused.value = null }, 350)
}

const secondsLeft = computed(() => (turnEndsAt.value === null ? null : Math.max(0, Math.ceil((turnEndsAt.value - now.value) / 1000))))
const clockShare = computed(() => (turnEndsAt.value === null ? 0 : Math.max(0, Math.min(1, (turnEndsAt.value - now.value) / TURN_MS))))
const nextIn = computed(() => (nextAt.value === null ? null : Math.max(0, Math.ceil((nextAt.value - now.value) / 1000))))
const waiting = (id: string) => props.view.actors.includes(id)

// --- Your turn, and how it ended ---
watch(() => props.active, on => { if (on && props.view.status === 'playing') showTurnBanner() })
const promptText = computed(() => (props.active ? props.prompt.replace(/^Your turn\.?\s*/, '') : props.prompt))

// --- Cards in the air ---
const root = ref<HTMLElement | null>(null)
const air = ref<HTMLElement | null>(null)
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface Spot { x: number; y: number; w: number; zone: string; node: HTMLElement }
/** Every card on screen: its centre, width and a copy of its face. */
function spots(): Map<string, Spot> {
  const out = new Map<string, Spot>()
  for (const el of root.value?.querySelectorAll<HTMLElement>('[data-fly]') ?? []) {
    const face = el.firstElementChild as HTMLElement | null
    if (!face) continue
    const r = el.getBoundingClientRect()
    out.set(el.dataset.fly!, { x: r.left + r.width / 2, y: r.top + r.height / 2, w: face.offsetWidth, zone: el.dataset.zone!, node: face })
  }
  return out
}
function seatPoint(id: string) {
  const r = root.value?.querySelector(`[data-seat="${CSS.escape(id)}"] .ct-disc, [data-spot="${CSS.escape(id)}"]`)?.getBoundingClientRect()
  return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: 24 } : null
}

interface Point { x: number; y: number; w: number }
function fly(face: HTMLElement, from: Point, to: Point, delay: number, done?: () => void, fade = false) {
  if (!air.value) { done?.(); return }
  const w = Math.max(from.w, to.w)
  const h = w * 1.42
  const box = document.createElement('span')
  box.className = 'ct-fly'
  box.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;--card-w:${w}px;`
  box.appendChild(face.cloneNode(true))
  air.value.appendChild(box)
  const at = (p: Point, extra = 0) => `translate(${p.x - w / 2}px, ${p.y - h / 2 - extra}px) scale(${p.w / w})`
  const lift = Math.min(50, Math.hypot(to.x - from.x, to.y - from.y) * 0.15)
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, w: (from.w + to.w) / 2 }
  const anim = box.animate(
    [{ transform: at(from), opacity: 1 }, { transform: at(mid, lift), opacity: 1 }, { transform: at(to), opacity: fade ? 0.2 : 1 }],
    { duration: 460, delay, easing: 'cubic-bezier(0.3, 0.7, 0.3, 1)', fill: 'both' },
  )
  const land = () => { box.remove(); done?.() }
  anim.onfinish = land
  anim.oncancel = land
}

/** Moves every card that changed place from where it was to where it is now. */
function animate(before: Map<string, Spot>, old: TableView<any> | null) {
  const after = spots()
  const centre = (root.value?.querySelector('[data-spot="stock"]') ?? stage.value)?.getBoundingClientRect()
  const deck = centre && { x: centre.left + centre.width / 2, y: centre.top + centre.height / 2, w: cardW.value * 0.6 }
  let dealt = 0
  for (const [id, to] of after) {
    const was = before.get(id)
    // Cards that only close up in the hand slide there by themselves.
    if (was && was.zone === to.zone) continue
    const el = root.value!.querySelector<HTMLElement>(`[data-fly="${CSS.escape(id)}"]`)!
    const from = was ?? (el.dataset.from ? seatPoint(el.dataset.from) : deck)
    if (!from) continue
    el.style.visibility = 'hidden'
    fly(to.node, from, to, old ? 0 : dealt++ * 55, () => { el.style.visibility = '' })
  }
  if (!old) return
  let gone = 0
  for (const [id, was] of before) {
    if (after.has(id)) continue
    const seat = props.exitTo(id, old)
    const to = seat ? seatPoint(seat) : null
    if (to) fly(was.node, was, to, gone++ * 40, undefined, true)
  }
}

const dealing = () => {
  soundEffects.playCardShuffle()
  if (!calm() && !document.hidden) void nextTick(() => animate(new Map(), null))
}
watch(() => props.view, (v, old) => {
  if (v.n === old.n) return
  if (v.status === 'playing' && (old.status !== 'playing' || v.round !== old.round)) { dealing(); return }
  soundEffects.playCardThrow()
  if (calm() || document.hidden) return
  const before = spots()
  void nextTick(() => animate(before, old))
}, { flush: 'pre' })
onMounted(() => { if (props.view.status === 'playing' && props.fresh) dealing() })

// --- Result ---
const result = computed(() => (props.view.status === 'result' ? props.view.result : null))
const showResult = ref(false)
let resultTimer: ReturnType<typeof setTimeout> | undefined
watch(result, r => {
  clearTimeout(resultTimer)
  if (r) resultTimer = setTimeout(() => { showResult.value = true }, 900)
  else showResult.value = false
}, { immediate: true })
onUnmounted(() => clearTimeout(resultTimer))
const nameOf = (id?: string | null) => (id === props.view.you ? 'You' : props.view.seats.find(s => s.id === id)?.name ?? 'Player')
const iWon = computed(() => !!(result.value?.match ?? result.value?.winners)?.includes(props.view.you))
/** Said first and largest, so nobody has to work out whether they won. */
const verdict = computed(() => {
  const r = result.value
  if (!r || props.view.me < 0) return ''
  if (!iWon.value) return 'YOU LOST'
  return (r.match ?? r.winners).length > 1 && !r.rank && props.game !== 'durak' && props.game !== 'shed' ? 'YOU TIED' : 'YOU WON'
})
const headline = computed(() => {
  const r = result.value
  if (!r) return ''
  if (r.match) return r.match.includes(props.view.you) ? 'You won the match' : `${nameOf(r.match[0])} won the match`
  if (meta.value.headline) return meta.value.headline(r, props.view.you, nameOf)
  if (r.winners.includes(props.view.you)) return r.winners.length > 1 ? 'You tied for the win' : 'You won'
  return r.winners.length > 1 ? 'A tie' : `${nameOf(r.winners[0])} won`
})
const ranked = computed(() => {
  const r = result.value
  if (!r) return []
  const dir = meta.value.lowWins ? 1 : -1
  return props.view.seats.filter(s => s.id in r.points)
    .map(s => ({ ...s, got: r.points[s.id]!, won: (r.match ?? r.winners).includes(s.id) }))
    .sort((a, b) => (r.rank ? r.rank[a.id]! - r.rank[b.id]! : dir * (props.view.length === 'match' ? a.score - b.score : a.got - b.got)))
})
const canDeal = computed(() => (isSolo.value && daily.value !== 'scored') || (props.view.kind === 'private' && props.view.host === props.view.you))

useTableMusic(() => !!result.value)

const showRules = ref(false)
const confirmLeave = ref(false)
const shared = ref(false)
async function dare() {
  const url = `${siteOrigin()}/${props.game}${props.view.kind === 'private' ? `/${props.view.code}` : ''}`
  const text = iWon.value ? `I just won at ${meta.value.name} on MercyDeck. Come and get your revenge.` : `I want a rematch at ${meta.value.name} on MercyDeck. Show no pity.`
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
  if (props.view.status === 'playing' && props.view.me >= 0) confirmLeave.value = true
  else emit('leave')
}
const theme = computed(() => ({
  '--accent': meta.value.theme.accent, '--felt-1': meta.value.theme.felt1, '--felt-2': meta.value.theme.felt2, '--felt-3': meta.value.theme.felt3,
  '--card-w': `${cardW.value}px`,
}))
</script>

<template>
  <div ref="root" class="ct" :class="{ 'ct--lounge': lounge }" :style="theme">
    <header class="ct-bar">
      <button v-focus-ring class="ct-icon" aria-label="How to play" @click="showRules = true"><CircleHelp :size="20" :stroke-width="2" aria-hidden="true" /><small class="icon-word">RULES</small></button>
      <p class="ct-title">{{ meta.name }}<span>{{ daily ? (daily === 'scored' ? "Today's deal" : "Today's deal, practice") : view.length === 'match' ? meta.matchLabel : 'One deal' }}</span></p>
      <TableTools :online="!isSolo" :you="view.you" :seats="view.seats" @leave="askLeave" />
    </header>

    <div class="ct-play">
    <div v-if="lounge" class="ct-board" aria-hidden="true"><div class="ct-cloth" /></div>
    <main ref="stage" class="ct-stage">
      <div v-if="!lounge" class="ct-table" :style="{ width: `${oval.rx * 2}px`, height: `${oval.ry * 2}px` }"><div class="ct-felt" /></div>
      <div class="ct-center" :style="lounge ? { left: `${area.cx}px`, top: `${area.cy}px` } : undefined"><slot name="center" :angle-of="angleOf" :oval="centreSize" /></div>
      <ul v-if="lounge" class="ct-seats" aria-label="Players">
        <li v-for="(s, i) in others" :key="s.id" :data-seat="s.id" class="ct-top" :style="placeTop(i)">
          <LoungeSeat
            :seat="s" :you="false" :turn="view.status === 'playing' && waiting(s.id)" :flash="view.status === 'playing' && waiting(s.id)"
            :cards="s.cards" :note="notes[s.id]" :say="bubbles[s.id]" :speaking="voice.speakingUserIds.has(s.id)" :left="1" :side="short"
          />
        </li>
      </ul>
      <ul v-else class="ct-seats" aria-label="Players">
        <li v-for="(s, i) in around" :key="s.id" :data-seat="s.id" class="ct-seat" :class="{ on: waiting(s.id), away: !s.connected }" :style="place(s.id)">
          <span v-if="bubbles[s.id]" class="ct-say">{{ bubbles[s.id] }}</span>
          <span class="ct-disc" :data-speaking="voice.speakingUserIds.has(s.id) || undefined" :style="{ '--tint': TINTS[i % TINTS.length], '--left': s.id === view.you && turnEndsAt !== null ? clockShare : 1 }">
            <span class="ct-face">
              <WifiOff v-if="!s.connected" :size="20" :stroke-width="2" aria-label="Away" /><b v-else>{{ s.name.charAt(0).toUpperCase() }}</b>
            </span>
            <span v-if="s.id !== view.you" class="ct-count" :aria-label="`${s.cards} cards`">{{ s.cards }}</span>
          </span>
          <span class="ct-name" :class="{ 'turn-flash': view.status === 'playing' && waiting(s.id) }"><span>{{ s.id === view.you ? 'You' : s.name.replace(/^BOT /, '') }}</span></span>
          <span class="ct-note">{{ notes[s.id] }}</span>
          <slot name="seat" :seat="s" />
        </li>
      </ul>
    </main>

    <section class="ct-me" aria-label="Your hand">
      <slot name="mine" />
      <div v-if="!lounge" class="ct-turn" :class="{ mine: active }">
        <b v-if="active" class="your-turn">YOUR TURN</b><span class="ct-prompt" role="status">{{ promptText }}</span>
        <span v-if="active && secondsLeft !== null" class="ct-secs" :class="{ hurry: secondsLeft <= 10 }">{{ secondsLeft }}s</span>
        <button v-if="alt" v-focus-ring class="ct-act ct-alt" @click="alt.run()">{{ alt.label }}</button>
        <button v-if="action" v-focus-ring class="ct-act" :disabled="action.disabled" @click="action.run()">{{ action.label }}</button>
      </div>
      <div class="ct-scroll"><div class="ct-hand" :style="{ width: `${fan.width}px`, height: `${fan.height}px` }">
        <button
          v-for="(f, i) in fan.cards" :key="f.c" v-focus-ring class="ct-card"
          :class="{ can: playable.includes(f.c), cannot: !lounge && active && !playable.includes(f.c), picked: picked.includes(f.c), marked: marked.includes(f.c) && !inGroup.has(f.c), no: refused === f.c }"
          :style="{ left: `${f.left}px`, zIndex: i + 1, '--rot': `${f.rot}deg`, '--drop': `${f.drop}px` }"
          :aria-label="cardName(f.c)" :aria-disabled="!playable.includes(f.c)" :aria-pressed="picked.includes(f.c) || undefined"
          :data-card="f.c" @click="tap(f.c)"
        ><span :data-fly="f.c" data-zone="hand" class="ct-fill"><PlayingCard :card="f.c" plain /></span></button>
        <p
          v-for="g in fan.labels" :key="g.key" class="ct-group" :class="{ ok: g.ok }"
          :style="{ left: `${g.left}px`, width: `${g.width}px`, top: `${cardW * 1.42 + 19}px` }"
        ><span><i aria-hidden="true">{{ g.ok ? '✓' : '✕' }}</i>{{ g.label }}</span></p>
      </div></div>
      <div v-if="lounge" class="ct-dock">
        <div class="ct-you" :data-seat="meSeat?.id">
          <LoungeSeat
            v-if="meSeat" :seat="meSeat" you :turn="view.status === 'playing' && waiting(meSeat.id)" :flash="view.status === 'playing' && waiting(meSeat.id)"
            :cards="meSeat.cards" :note="notes[meSeat.id]" :say="bubbles[meSeat.id]" :speaking="voice.speakingUserIds.has(meSeat.id)"
            :left="turnEndsAt !== null ? clockShare : 1" :side="short"
          />
        </div>
        <div class="ct-turn" :class="{ mine: active }">
          <b v-if="active" class="your-turn">YOUR TURN</b><span class="ct-prompt" role="status">{{ promptText }}</span>
          <span v-if="active && secondsLeft !== null" class="ct-secs" :class="{ hurry: secondsLeft <= 10 }">{{ secondsLeft }}s</span>
        </div>
        <div class="ct-buttons">
          <button v-if="alt" v-focus-ring class="ct-act ct-alt" @click="alt.run()">{{ alt.label }}</button>
          <button v-if="action" v-focus-ring class="ct-act ct-main" :disabled="action.disabled" @click="action.run()">{{ action.label }}</button>
          <button v-if="sort" v-focus-ring class="ct-act ct-sort" @click="sort()"><ArrowDownUp :size="16" :stroke-width="2.5" aria-hidden="true" />Sort</button>
        </div>
      </div>
    </section>
    </div>

    <div ref="air" class="ct-air" aria-hidden="true" />
    <p v-if="reconnecting" class="ct-net" role="status">Connection lost. Getting you back to the table.</p>

    <Modal :open="showResult && !!result" :close-on-esc="false" aria-label="Deal result">
      <div v-if="result" class="ct-result">
        <p v-if="verdict" class="verdict" :class="{ won: iWon }">{{ verdict }}</p>
        <h2>{{ headline }}</h2>
        <p v-if="result.note" class="ct-flash">{{ result.note }}</p>
        <ol>
          <li class="head"><span class="r-name">Player</span><span>{{ meta.gotLabel }}</span><span v-if="view.length === 'match'">{{ meta.totalLabel }}</span></li>
          <li v-for="s in ranked" :key="s.id" :class="{ won: s.won }">
            <span class="r-name">{{ s.id === view.you ? 'You' : s.name }}</span><span>{{ meta.cell(s.got, result.rank?.[s.id]) }}</span><span v-if="view.length === 'match'">{{ s.score }}</span>
          </li>
        </ol>
        <p class="ct-sub">{{ meta.footnote }}</p>
        <template v-if="daily === 'scored'">
          <p v-if="dailyBoard?.rank" class="ct-sub">You are number {{ dailyBoard.rank }} of {{ dailyBoard.played }} today.</p>
          <Button variant="primary" size="md" block @click="emit('leave')">See today's board</Button>
        </template>
        <Button v-else-if="canDeal" variant="primary" size="md" block @click="deal">{{ daily ? 'Play it again' : result.match ? 'New match' : view.length === 'match' ? 'Next deal' : 'Deal again' }}</Button>
        <p v-else class="ct-wait">{{ nextIn !== null ? `Next deal in ${nextIn}` : `Waiting for ${nameOf(view.host)} to deal` }}</p>
        <div class="ct-links">
          <button v-focus-ring @click="dare">{{ shared ? 'Link copied' : 'Dare a friend' }}</button>
          <button v-if="daily !== 'scored'" v-focus-ring @click="emit('leave')">Leave table</button>
        </div>
      </div>
    </Modal>

    <Modal :open="confirmLeave" close-on-backdrop aria-label="Leave the table?" @close="confirmLeave = false">
      <div class="ct-result">
        <h2>Leave the table?</h2>
        <p class="ct-sub">{{ daily === 'scored' ? 'Your deal is saved. Come back today to finish it.' : isSolo ? 'This game will not be saved.' : 'A computer player will play the rest of your hand.' }}</p>
        <Button variant="danger" size="md" block @click="emit('leave')">Leave</Button>
        <div class="ct-links"><button v-focus-ring @click="confirmLeave = false">Keep playing</button></div>
      </div>
    </Modal>

    <TableTip v-if="!result" :stuck="active ? stuck : ''" :note="note" :note-key="noteKey" />

    <component :is="meta.rules" v-if="showRules" @close="showRules = false" />
  </div>
</template>

<style scoped>
.ct {
  position: fixed; inset: 0; z-index: var(--z-cards); display: flex; flex-direction: column; overflow: hidden auto;
  padding-top: env(safe-area-inset-top);
  background:
    radial-gradient(ellipse 90% 55% at 50% 38%, color-mix(in srgb, var(--accent) 20%, transparent), transparent 70%),
    linear-gradient(180deg, #12101a, #08070c);
}
.ct-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-1); padding: var(--spacing-1) var(--spacing-2); }
.ct-icon { align-content: center; display: grid; place-items: center; width: 44px; height: 44px; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: var(--radius-pill); background: rgba(255, 255, 255, 0.05); color: var(--text-secondary); cursor: pointer; }
.ct-icon:hover { color: var(--text-primary); }
.ct-title { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: var(--text-base); font-weight: 700; text-align: center; line-height: 1.2; }
.ct-title span { display: block; font-size: var(--text-xs); font-weight: 500; color: var(--text-secondary); }

.ct-stage { position: relative; flex: 1; min-height: 330px; }
/* A dark lacquered rail with a line of light round the cloth. */
.ct-table {
  position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
  padding: 12px; border-radius: 50%;
  background: linear-gradient(160deg, #34323f 0%, #14131b 35%, #0b0a10 65%, #2a2834 100%);
  box-shadow: 0 24px 50px rgba(0, 0, 0, 0.65), inset 0 1px 1px rgba(255, 255, 255, 0.22);
}
.ct-felt {
  width: 100%; height: 100%; border-radius: 50%; border: 2px solid var(--accent);
  background: radial-gradient(ellipse at 50% 38%, var(--felt-1) 0%, var(--felt-2) 52%, var(--felt-3) 100%);
  box-shadow: 0 0 18px color-mix(in srgb, var(--accent) 55%, transparent), inset 0 0 26px color-mix(in srgb, var(--accent) 35%, transparent), inset 0 8px 24px rgba(0, 0, 0, 0.55);
}
.ct-center { position: absolute; top: 50%; left: 50%; }

.ct-seats { list-style: none; }
.ct-seat { position: absolute; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; width: 92px; }
.ct-disc { position: relative; display: grid; place-items: center; width: 52px; height: 52px; padding: 3px; border-radius: 50%; background: rgba(255, 255, 255, 0.14); box-shadow: 0 6px 16px rgba(0, 0, 0, 0.6); }
.ct-seat.on .ct-disc { background: conic-gradient(var(--accent) calc(var(--left) * 360deg), rgba(255, 255, 255, 0.14) 0); animation: glow 1.4s ease-in-out infinite; }
@keyframes glow { 50% { box-shadow: 0 0 22px var(--accent); } }
.ct-face { display: grid; place-items: center; width: 100%; height: 100%; border-radius: 50%; background: linear-gradient(150deg, var(--tint), color-mix(in srgb, var(--tint) 45%, #000)); color: #fff; font-size: var(--text-lg); }
.ct-seat.away { opacity: 0.55; }
.ct-count { position: absolute; right: -8px; bottom: -3px; display: grid; place-items: center; min-width: 21px; height: 25px; padding: 0 3px; border-radius: 4px; border: 1px solid rgba(255, 255, 255, 0.35); background: #191722; font-size: var(--text-xs); font-weight: 700; font-variant-numeric: tabular-nums; }
.ct-name, .ct-note { max-width: 100%; padding: 0 7px; border-radius: var(--radius-pill); background: rgba(12, 10, 18, 0.82); font-size: var(--text-xs); white-space: nowrap; }
.ct-name { display: flex; margin-top: 5px; font-weight: 700; }
.ct-name span { overflow: hidden; text-overflow: ellipsis; }
.ct-note:empty { display: none; }
.ct-note { margin-top: 2px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }

.ct-me { position: relative; flex: none; padding: 0 var(--spacing-3) calc(var(--spacing-3) + env(safe-area-inset-bottom)); }
.ct-turn { position: relative; z-index: 20; display: flex; align-items: center; justify-content: center; gap: var(--spacing-3); min-height: 46px; margin-bottom: var(--spacing-3); color: var(--text-secondary); font-size: var(--text-base); text-align: center; }
.ct-turn.mine .ct-prompt { color: var(--text-primary); font-weight: 700; }
.ct-secs { min-width: 2.4em; font-variant-numeric: tabular-nums; }
.ct-secs.hurry { color: #ff8a8a; font-weight: 700; }
.ct-act { flex: none; min-height: 44px; padding: 0 var(--spacing-4); border: none; border-radius: var(--radius-pill); background: var(--accent); color: #14060b; font: inherit; font-weight: 700; cursor: pointer; box-shadow: 0 0 18px color-mix(in srgb, var(--accent) 55%, transparent); }
.ct-alt { background: none; border: 2px solid var(--accent); color: var(--text-primary); }
.ct-act:disabled { opacity: 0.35; box-shadow: none; cursor: default; }
.ct-scroll { overflow: auto hidden; scrollbar-width: none; margin: 0 calc(var(--spacing-3) * -1); padding: 0 var(--spacing-4); }
.ct-hand { position: relative; flex: none; margin: 0 auto; }
.ct-card { position: absolute; top: 16px; padding: 0; border: none; border-radius: var(--radius-md); background: none; cursor: pointer; transform-origin: 50% 120%; transform: translateY(var(--drop)) rotate(var(--rot)); transition: transform var(--duration-snap) var(--ease-snap), left var(--duration-soft) var(--ease-strut), filter var(--duration-snap) var(--ease-snap); }
.ct-fill { display: block; }
.ct-card.can { transform: translateY(calc(var(--drop) - 14px)) rotate(var(--rot)); }
.ct-card.picked { transform: translateY(calc(var(--drop) - 22px)) rotate(var(--rot)); }
.ct-card.cannot { filter: brightness(0.5); }
.ct-card.picked :deep(.pc), .ct-card.marked :deep(.pc) { box-shadow: 0 0 0 3px var(--accent), 0 0 16px var(--accent); }
.ct-card.no { animation: no 0.3s; }
@keyframes no { 25% { margin-left: -5px; } 75% { margin-left: 5px; } }

.ct-air { position: fixed; inset: 0; z-index: var(--z-drag); pointer-events: none; overflow: hidden; }
.ct-net { position: absolute; top: 56px; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 24px); padding: var(--spacing-2) var(--spacing-4); border-radius: var(--radius-pill); background: #5a1a1a; font-size: var(--text-sm); }
.ct-result { display: flex; flex-direction: column; gap: var(--spacing-3); width: min(400px, calc(100vw - 32px)); padding: var(--spacing-6); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: var(--radius-lg); background: var(--bg-concrete-light); text-align: center; }
.ct-result h2 { font-size: var(--text-2xl); }
.ct-flash { color: var(--color-hazard); font-weight: 700; }
.ct-sub, .ct-wait { color: var(--text-secondary); font-size: var(--text-sm); }
.ct-result ol { list-style: none; text-align: right; font-variant-numeric: tabular-nums; }
.ct-result li { display: flex; gap: var(--spacing-2); padding: var(--spacing-2) var(--spacing-2); border-radius: var(--radius-sm); }
.ct-result li > span:not(.r-name) { flex: none; min-width: 3em; }
.ct-result li.head > span:not(.r-name), .ct-result li:not(.head) > span:not(.r-name) { width: 4.6em; }
@media (max-width: 420px) { .ct-result li > span:not(.r-name) { font-size: var(--text-sm); } .ct-result li.head > span { font-size: var(--text-xs); } }
.ct-result li.head { font-size: var(--text-xs); color: var(--text-muted); }
.ct-result li.won { background: rgba(255, 204, 0, 0.12); font-weight: 700; }
.r-name { flex: 1; min-width: 0; overflow: hidden; text-align: left; text-overflow: ellipsis; white-space: nowrap; }
.ct-links { display: flex; justify-content: center; gap: var(--spacing-6); }
.ct-links button { min-height: 44px; border: none; background: none; color: var(--text-secondary); font: inherit; font-size: var(--text-sm); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }

/* A phone on its side: everything draws closer, and names sit beside the seats. */
@media (max-height: 520px) {
  .ct-bar { padding-top: 0; padding-bottom: 0; }
  .ct-stage { min-height: 140px; }
  .ct-seat { flex-flow: column wrap; align-content: center; justify-content: center; height: 40px; width: 150px; column-gap: 4px; }
  .ct-disc { width: 38px; height: 38px; }
  .ct-face { font-size: var(--text-base); }
  .ct-face svg { width: 16px; height: 16px; }
  .ct-name, .ct-note { max-width: 96px; margin: 0; }
  .ct-turn { min-height: 34px; margin-bottom: var(--spacing-1); }
  .ct-card.picked { transform: translateY(calc(var(--drop) - 20px)) rotate(var(--rot)); }
  .ct-act { min-height: 34px; }
  .ct-me { padding-bottom: env(safe-area-inset-bottom); }
}
.ct-say { position: absolute; bottom: 100%; left: 50%; z-index: 30; transform: translate(-50%, 8px); width: max-content; max-width: 130px; padding: 4px 9px; border-radius: 12px; background: #fff; color: #14110a; font-size: var(--text-xs); font-weight: 600; line-height: 1.25; text-align: center; overflow-wrap: anywhere; box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5); pointer-events: none; }
.ct-disc[data-speaking] { outline: 3px solid var(--color-neon-green); outline-offset: 2px; }
@media (max-width: 374px) { .ct-icon { width: 36px; height: 36px; } .ct-title { font-size: var(--text-sm); } }

/* The play area: for the classic games it simply passes its height to the stage and hand. */
.ct-play { position: relative; display: flex; flex: 1 0 auto; flex-direction: column; }

/* The premium table: green cloth in a gold-edged wooden rail, under warm lamps. */
.ct--lounge {
  background:
    radial-gradient(circle at 8% 14%, rgba(255, 170, 70, 0.28), transparent 22%),
    radial-gradient(circle at 92% 18%, rgba(255, 170, 70, 0.24), transparent 20%),
    radial-gradient(circle at 80% 4%, rgba(190, 80, 200, 0.2), transparent 26%),
    radial-gradient(circle at 20% 92%, rgba(120, 60, 200, 0.18), transparent 30%),
    linear-gradient(180deg, #2a1420 0%, #150b12 45%, #070406 100%);
}
.ct--lounge .ct-title { font-family: Georgia, 'Times New Roman', serif; font-size: var(--text-xl); color: #ffd873; text-shadow: 0 2px 0 #6d4210, 0 0 18px rgba(255, 190, 70, 0.45); }
.ct--lounge .ct-title span { font-family: var(--font-body); color: #e8d3a0; text-shadow: none; }
/* Six buttons and a name on the narrowest phones: everything a little smaller. */
@media (max-width: 359px) {
  .ct-icon, .ct :deep(.tt-btn), .ct :deep(.tt-settings button) { width: 30px; height: 30px; min-width: 30px; min-height: 30px; }
  .ct :deep(.tt) { gap: 1px; }
  .ct .ct-title { font-size: var(--text-xs); }
  .ct .ct-title span { font-size: 10px; }
}
.ct--lounge .ct-icon { border-color: rgba(233, 189, 85, 0.6); background: #14101a; color: #ffe7a6; }
.ct-board {
  position: absolute; inset: 34px 6px 34px; padding: 10px; border-radius: 44% / 22%;
  background: linear-gradient(160deg, #6a3a1c, #2b160b 30%, #1a0d07 65%, #5a3018);
  box-shadow: 0 0 0 2px #b9872f, 0 26px 50px rgba(0, 0, 0, 0.7), inset 0 2px 2px rgba(255, 255, 255, 0.25);
}
.ct-cloth {
  width: 100%; height: 100%; border-radius: inherit; border: 3px solid #d9a94a;
  background:
    radial-gradient(ellipse 72% 62% at 50% 46%, transparent 68%, rgba(255, 224, 140, 0.13) 68.5%, transparent 69.5%),
    radial-gradient(ellipse at 50% 40%, var(--felt-1) 0%, var(--felt-2) 55%, var(--felt-3) 100%);
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.6);
}
@media (min-width: 900px) and (min-height: 521px) { .ct-board { inset: 46px max(12px, calc(50% - 620px)) 40px; border-radius: 260px / 50%; } }
.ct--lounge .ct-stage { min-height: 290px; }
.ct-top { position: absolute; transform: translate(-50%, -50%); --seat-w: 88px; }
.ct--lounge .ct-hand { margin-bottom: 2px; }
.ct--lounge .ct-card { transform-origin: 50% 100%; }
.ct--lounge .ct-card.marked :deep(.pc) { box-shadow: 0 0 0 2px var(--accent); }
.ct--lounge .ct-card.picked :deep(.pc) { box-shadow: 0 0 0 3px var(--accent), 0 0 18px var(--accent); }
.ct--lounge :deep(.pc--back) { background: linear-gradient(150deg, #5b2a86, #240d45); box-shadow: 0 0 0 2px #e0b04e, 0 3px 8px rgba(0, 0, 0, 0.5); }
.ct-group { position: absolute; display: flex; justify-content: center; pointer-events: none; }
.ct-group span { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px 1px 3px; border-radius: var(--radius-pill); background: rgba(6, 14, 9, 0.82); color: #f4ecd8; font-size: var(--text-xs); white-space: nowrap; }
.ct-group i { display: grid; place-items: center; width: 15px; height: 15px; border-radius: 50%; background: #c33a30; color: #fff; font-size: 9px; font-style: normal; font-weight: 700; }
.ct-group.ok i { background: #27a545; }
.ct-dock { position: relative; z-index: 20; display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: var(--spacing-2); --seat-w: 88px; --face: 48px; }
.ct-you { min-width: 88px; }
.ct-dock .ct-turn { margin: 0; min-height: 0; flex-direction: column; gap: 2px; }
.ct-dock .ct-prompt { padding: 3px 10px; border-radius: 10px; background: rgba(6, 12, 8, 0.78); font-size: var(--text-sm); line-height: 1.25; }
.ct-dock .ct-secs { font-size: var(--text-sm); color: #ffe7a6; }
.ct-buttons { display: flex; flex-direction: column; align-items: stretch; gap: 6px; min-width: 96px; }
.ct--lounge .ct-act { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; border: 1px solid rgba(255, 235, 170, 0.7); border-radius: 12px; background: linear-gradient(180deg, #ffd36a, #c9831c); color: #241302; text-transform: uppercase; letter-spacing: 0.04em; box-shadow: 0 5px 14px rgba(0, 0, 0, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.6); }
.ct--lounge .ct-alt { background: linear-gradient(180deg, #d8483c, #8e1c18); color: #fff; }
.ct--lounge .ct-sort { background: linear-gradient(180deg, #43306f, #21143f); color: #ffe7a6; }
.ct--lounge .ct-act:disabled { opacity: 0.45; }
@media (min-width: 700px) {
  .ct-dock { max-width: 1000px; margin: 0 auto; grid-template-columns: 1fr auto 1fr; }
  .ct-you { grid-column: 2; grid-row: 1; }
  .ct-dock .ct-turn { grid-column: 1; grid-row: 1; justify-self: end; }
  .ct-buttons { grid-column: 3; grid-row: 1; flex-direction: row; justify-self: start; }
  .ct-dock { --seat-w: 122px; --face: 56px; }
  .ct-top { --seat-w: 118px; --face: 66px; }
}
@media (max-height: 520px) {
  .ct--lounge .ct-stage { min-height: 150px; }
  .ct--lounge .ct-title { font-size: var(--text-base); }
  .ct-board { inset: 8px 4px 8px; border-radius: 120px / 50%; padding: 6px; }
  .ct-dock, .ct-top { --face: 36px; --seat-w: 84px; }
  .ct-buttons { flex-direction: row; }
  .ct--lounge .ct-act { min-height: 32px; }
}
.your-turn { font-family: var(--font-display); font-size: var(--text-lg); letter-spacing: 0.12em; color: #00ff66; white-space: nowrap; }
.verdict { margin: 0; font-family: var(--font-display); font-size: clamp(2rem, 9vw, 3rem); line-height: 1.1; letter-spacing: 0.08em; color: #ff4d5e; }
.verdict.won { color: #00ff66; }
.icon-word { display: block; margin-top: 1px; font-size: 9px; font-weight: 700; line-height: 1; letter-spacing: 0.04em; }
</style>
