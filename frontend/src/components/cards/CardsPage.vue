<script setup lang="ts">
/** A classic card game's home, lobby and table, laid out like the Mercy lobby. */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ArrowRight, Bot, Check, ChevronRight, Copy, Flame, Hash, Minus, Plus, Share2, ShieldCheck, WifiOff } from 'lucide-vue-next'
import Avatar from '../Avatar.vue'
import Button from '../ui/Button.vue'
import Modal from '../ui/Modal.vue'
import GameSwitch from '../GameSwitch.vue'
import SiteFooter from '../SiteFooter.vue'
import TableArt from './TableArt.vue'
import { META } from './meta'
import { useAuthStore } from '../../stores/authStore'
import { openAccountModal, openClaim } from '../../composables/useAccountModal'
import { useCardGame } from '../../composables/useCardGame'
import { currentRoute, navigate } from '../../utils/routes'
import { siteOrigin } from '../../utils/siteOrigin'
import { normalizeRoomCode, roomCodeProblem } from '@roomCode'
import type { Length } from '../../../../shared/cards/table'

// App.vue keys this page by game, so the game never changes under it.
const props = defineProps<{ game: string }>()
const meta = META[props.game]!
const { def, view, nextAt, busy, reconnecting, problem, playSolo, goOnline, leave, deal, setBot, setLength, atCode, isSolo, goHome, daily, today, todaySave, dailyBoard, dailyStreak, playDaily, loadDaily } = useCardGame(props.game)
const auth = useAuthStore()

const SETUP = `${props.game}Setup`
const saved = (() => { try { return JSON.parse(localStorage.getItem(SETUP) ?? '{}') as Record<string, unknown> } catch { return {} } })()
const length = ref<Length>(saved.length === 'match' ? 'match' : 'round')
/** Some games seat a range of players; the rest always fill the table. */
const flexible = def.seats.max > def.seats.min
const usual = def.seats.fill ?? def.seats.min
const opponents = ref(typeof saved.opponents === 'number' && saved.opponents >= def.seats.min - 1 && saved.opponents < def.seats.max ? saved.opponents : usual - 1)
watch([length, opponents], () => {
  try { localStorage.setItem(SETUP, JSON.stringify({ length: length.value, opponents: opponents.value })) } catch { /* Storage blocked. */ }
})
const LENGTHS: { id: Length; name: string }[] = [{ id: 'round', name: 'One deal' }, { id: 'match', name: meta.matchLabel }]

const joinCode = ref('')
const joinProblem = ref('')
function join() {
  joinProblem.value = roomCodeProblem(joinCode.value) ?? ''
  if (joinProblem.value) return
  showJoin.value = false
  void goOnline({ kind: 'join', code: normalizeRoomCode(joinCode.value) })
}

// The address names the table. A shared link or a reload enters it, and going
// back to the game's home leaves it.
const mine = () => { const r = currentRoute.value; return r.name === 'cards' && r.game === props.game ? r : null }
watch(() => (mine() ? mine()!.code ?? '' : null), (code, was) => {
  if (code === null) return
  if (code && code !== atCode() && !busy.value) void goOnline({ kind: 'join', code })
  else if (!code && was && view.value && !isSolo.value) leave()
}, { immediate: true })

/** A private table made from here takes the length picked on this page. */
let wanted: Length | null = null
watch(view, v => {
  if (!wanted || !v || v.host !== v.you || v.status !== 'lobby') return
  if (v.length !== wanted) setLength(wanted)
  wanted = null
})
function createTable() {
  wanted = length.value
  void goOnline({ kind: 'create' })
}

function leaveTable() {
  leave()
  void goHome()
  void loadDaily()
}

const title = document.title
onMounted(() => {
  document.title = `${meta.name} online, free with friends or bots | MercyDeck`
  void loadDaily()
})
onUnmounted(() => {
  document.title = title
  // Signing a guest in swaps this page out for a moment; only really going elsewhere leaves the table.
  if (!mine()) leave()
})

const lobby = computed(() => (view.value?.status === 'lobby' ? view.value : null))
const isHost = computed(() => !!lobby.value && lobby.value.host === lobby.value.you)
const people = computed(() => lobby.value?.seats.filter(s => s.bot || s.connected).length ?? 0)
const now = ref(Date.now())
const clock = setInterval(() => { now.value = Date.now() }, 250)
onUnmounted(() => clearInterval(clock))
const nextIn = computed(() => (nextAt.value === null ? null : Math.max(0, Math.ceil((nextAt.value - now.value) / 1000))))

const canShare = typeof navigator !== 'undefined' && !!navigator.share
const copied = ref(false)
async function invite() {
  if (!lobby.value) return
  const url = `${siteOrigin()}/${props.game}/${lobby.value.code}`
  if (canShare) {
    try { await navigator.share({ text: `Play ${meta.name} with me on MercyDeck.`, url }) } catch { /* Share sheet closed. */ }
    return
  }
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch { /* Clipboard blocked: the code is on screen. */ }
}
const showRules = ref(false)
const showJoin = ref(false)
const showBots = ref(false)
function startBots() {
  showBots.value = false
  playSolo(length.value, opponents.value + 1)
}
const dateLabel = computed(() => new Date(`${today.value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase())
const score = computed(() => todaySave.value?.score ?? null)
const started = computed(() => !!todaySave.value?.moves.length && !score.value)
const myName = computed(() => (score.value ? auth.username : null))
</script>

<template>
  <component :is="meta.table" v-if="view && view.status !== 'lobby'" :key="daily ?? view.code" :view="view" @leave="leaveTable" />

  <div v-else class="ep" :style="{ '--accent': meta.theme.accent }">
    <header class="ep-bar">
      <a href="/" class="ep-brand" @click.prevent="navigate({ name: 'home' })"><span>MERCY</span> DECK</a>
      <button v-if="auth.isAuthenticated && !lobby" v-focus-ring class="ep-me" @click="openAccountModal()"><Avatar :uid="auth.user?.id" :name="auth.username" :size="24" /><span>{{ auth.username }}</span></button>
    </header>

    <!-- Waiting at an online table -->
    <main v-if="lobby" class="ep-main ep-room">
      <template v-if="lobby.kind === 'public'">
        <h1>{{ people >= def.seats.max ? 'Table full' : 'Finding players' }}</h1>
        <p class="ep-quiet">{{ nextIn !== null ? `Dealing in ${nextIn}. ` : '' }}Bots fill empty seats, marked BOT.</p>
      </template>
      <template v-else>
        <h1 class="ep-code">{{ lobby.code }}</h1>
        <Button variant="secondary" size="md" block @click="invite">
          <component :is="copied ? Check : canShare ? Share2 : Copy" :size="16" :stroke-width="2" aria-hidden="true" />{{ copied ? 'Link copied' : 'Invite friends' }}
        </Button>
      </template>

      <ul class="ep-people">
        <li v-for="s in lobby.seats" :key="s.id" :class="{ away: !s.connected }">
          <Bot v-if="s.bot" :size="16" :stroke-width="2" aria-hidden="true" /><WifiOff v-else-if="!s.connected" :size="16" :stroke-width="2" aria-label="Away" />
          <span>{{ s.name }}</span><small v-if="s.id === lobby.you">You</small><small v-else-if="s.id === lobby.host && lobby.kind === 'private'">Host</small>
        </li>
        <li v-for="i in Math.max(0, (lobby.kind === 'public' ? usual : def.seats.max) - lobby.seats.length)" :key="`open-${i}`" class="open">Open seat</li>
      </ul>

      <template v-if="lobby.kind === 'private'">
        <template v-if="isHost">
          <div class="ep-pills" role="group" aria-label="Length">
            <button v-for="l in LENGTHS" :key="l.id" v-focus-ring :aria-pressed="lobby.length === l.id" @click="setLength(l.id)">{{ l.name }}</button>
          </div>
          <div v-if="flexible" class="ep-line">
            <span>Bots</span>
            <span class="ep-step">
              <button v-focus-ring aria-label="Remove a bot" :disabled="!lobby.seats.some(s => s.bot)" @click="setBot(false)"><Minus :size="16" :stroke-width="2" /></button>
              <b>{{ lobby.seats.filter(s => s.bot).length }}</b>
              <button v-focus-ring aria-label="Add a bot" :disabled="lobby.seats.length >= def.seats.max" @click="setBot(true)"><Plus :size="16" :stroke-width="2" /></button>
            </span>
          </div>
          <Button variant="primary" size="lg" block @click="deal">Deal</Button>
          <p class="ep-quiet">{{ flexible ? `Deals to whoever is here. On your own, ${usual - 1} bots join you.` : 'Empty seats get a bot when you deal.' }}</p>
        </template>
        <p v-else class="ep-quiet">{{ lobby.length === 'match' ? meta.matchLabel : 'One deal' }}. The host deals when everyone is here.</p>
      </template>
      <button v-focus-ring class="ep-link" @click="leaveTable">Leave table</button>
    </main>

    <!-- The game's home, laid out like the Mercy lobby -->
    <main v-else class="ep-home">
      <GameSwitch :current="game" />
      <h1>{{ meta.name }}</h1>
      <p class="ep-lead">{{ meta.lead }} <button v-focus-ring class="ep-inline" @click="showRules = true">How to play</button></p>
      <p v-if="problem" class="ep-problem" role="alert">{{ problem }}</p>

      <div class="ep-grid">
        <section class="card daily" :class="{ done: score }">
          <div class="daily-head"><h2>TODAY'S DEAL</h2><span>{{ dateLabel }}</span></div>
          <p v-if="dailyStreak" class="streak" :class="{ risk: !score }"><Flame :size="14" :stroke-width="2" aria-hidden="true" /><b>{{ dailyStreak }}-day streak</b><small v-if="!score">Play today to keep it</small></p>
          <template v-if="score">
            <p class="ep-text strong">{{ meta.scoreLine(score) }}</p>
            <p class="ep-text">A new deal comes tomorrow. Replays are for practice.</p>
            <Button variant="ghost" size="md" block class="push" :disabled="busy" @click="playDaily(true)">Replay the deal</Button>
          </template>
          <template v-else>
            <p class="ep-text">The same cards for every player in the world. One scored attempt.</p>
            <Button variant="secondary" size="md" block class="push yellow" :disabled="busy" @click="playDaily()">{{ started ? 'Continue' : 'Play' }}</Button>
          </template>
        </section>

        <section class="card create">
          <h2 class="eyebrow">PLAY WITH FRIENDS</h2>
          <div class="pills" role="group" aria-label="Length">
            <button v-for="l in LENGTHS" :key="l.id" v-focus-ring :aria-pressed="length === l.id" @click="length = l.id">{{ l.name }}</button>
          </div>
          <p class="ep-text">{{ meta.seatsNote }}</p>
          <p class="ep-note">{{ length === 'match' ? meta.matchNote : 'A single deal, a few minutes long.' }}</p>
          <div class="create-row">
            <Button variant="primary" size="md" block :disabled="busy" @click="createTable">{{ busy ? 'One moment' : 'Create a table' }}</Button>
            <button v-if="auth.isAuthenticated && auth.isAnonymous" v-focus-ring class="claim" @click="openClaim('lobby')"><ShieldCheck :size="16" :stroke-width="2" aria-hidden="true" />{{ auth.claimPending ? 'CONFIRM EMAIL' : 'CLAIM ACCOUNT' }}</button>
            <button v-else v-focus-ring class="claim" @click="showRules = true">HOW TO PLAY</button>
          </div>
        </section>

        <div class="modes">
          <button v-focus-ring class="card mode" @click="showJoin = true">
            <Hash class="cyan" :size="16" :stroke-width="2" aria-hidden="true" />
            <span><b>Join with code</b><small>Enter a friend's table code</small></span>
            <ChevronRight :size="16" :stroke-width="2" aria-hidden="true" />
          </button>
          <button v-focus-ring class="card mode" @click="showBots = true">
            <Bot :size="16" :stroke-width="2" aria-hidden="true" />
            <span><b>Play vs bots</b><small>{{ opponents }} {{ opponents === 1 ? 'opponent' : 'opponents' }}, {{ length === 'match' ? meta.matchLabel.toLowerCase() : 'one deal' }}</small></span>
            <ChevronRight :size="16" :stroke-width="2" aria-hidden="true" />
          </button>
        </div>

        <section class="card open">
          <div class="open-art"><TableArt :art="meta.art" :theme="meta.theme" /></div>
          <div class="open-body">
            <p class="eyebrow yellow-text">PUBLIC TABLE<span> · ONE DEAL</span></p>
            <h2>OPEN TABLE</h2>
            <p class="ep-text">Take a seat. The cards are dealt 8 seconds after you sit down.</p>
            <Button variant="secondary" size="md" block class="push yellow" :disabled="busy" @click="goOnline({ kind: 'public' })">{{ busy || reconnecting ? 'Finding a seat' : 'Take a seat' }}</Button>
          </div>
        </section>

        <section class="card board">
          <div class="board-head"><h2>Today's top</h2><span v-if="dailyBoard?.played">{{ dailyBoard.played }} played</span></div>
          <ol v-if="dailyBoard?.top.length">
            <li v-for="(row, i) in dailyBoard.top" :key="i" :class="{ mine: row.name === myName }">
              <span class="rank">{{ i + 1 }}</span><Avatar :name="row.name" :size="24" /><span class="who">{{ row.name }}</span>
              <span class="metric" :class="{ won: row.won }">{{ meta.scoreWord(row) }}</span>
            </li>
          </ol>
          <p v-else class="ep-note">No scores yet today. Be the first on the board.</p>
          <p v-if="dailyBoard?.rank" class="ep-note push">You are number {{ dailyBoard.rank }} today.</p>
          <button v-else-if="!score" v-focus-ring class="board-link push" :disabled="busy" @click="playDaily()">Play today's deal <ArrowRight :size="14" :stroke-width="2" aria-hidden="true" /></button>
        </section>
      </div>
      <SiteFooter />
    </main>

    <Modal :open="showJoin" close-on-backdrop aria-label="Join with code" @close="showJoin = false">
      <form class="ep-sheet" @submit.prevent="join">
        <h2>Join with code</h2>
        <input v-model="joinCode" v-focus-ring aria-label="Table code" placeholder="Table code" autocomplete="off" autocapitalize="characters" maxlength="8" @input="joinProblem = ''" />
        <p v-if="joinProblem" class="ep-problem" role="alert">{{ joinProblem }}</p>
        <Button type="submit" variant="primary" size="md" block :disabled="busy">Join</Button>
      </form>
    </Modal>

    <Modal :open="showBots" close-on-backdrop aria-label="Play vs bots" @close="showBots = false">
      <div class="ep-sheet">
        <h2>Play vs bots</h2>
        <div v-if="flexible" class="ep-line">
          <span>Opponents</span>
          <span class="ep-step">
            <button v-focus-ring aria-label="Fewer bots" :disabled="opponents <= def.seats.min - 1" @click="opponents--"><Minus :size="16" :stroke-width="2" /></button>
            <b>{{ opponents }}</b>
            <button v-focus-ring aria-label="More bots" :disabled="opponents >= def.seats.max - 1" @click="opponents++"><Plus :size="16" :stroke-width="2" /></button>
          </span>
        </div>
        <div class="ep-pills" role="group" aria-label="Length">
          <button v-for="l in LENGTHS" :key="l.id" v-focus-ring :aria-pressed="length === l.id" @click="length = l.id">{{ l.name }}</button>
        </div>
        <p class="ep-quiet">{{ length === 'match' ? meta.matchNote : 'A single deal, a few minutes long.' }}</p>
        <Button variant="primary" size="md" block @click="startBots">Play</Button>
      </div>
    </Modal>
    <component :is="meta.rules" v-if="showRules" @close="showRules = false" />
  </div>
</template>

<style scoped>
.ep { min-height: 100vh; padding-top: env(safe-area-inset-top); }
.ep-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--spacing-4); padding: var(--spacing-2) var(--spacing-4); border-bottom: 1px solid rgba(255, 255, 255, 0.07); }
.ep-me { display: inline-flex; align-items: center; gap: var(--spacing-2); min-width: 0; min-height: 44px; padding: 0 var(--spacing-3); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: var(--radius-md); background: none; color: var(--text-primary); font: inherit; font-size: var(--text-sm); cursor: pointer; }
.ep-me span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ep-brand { display: inline-flex; align-items: center; min-height: 44px; gap: 0.3em; font-family: var(--font-display); font-size: var(--text-lg); color: var(--color-alert); text-decoration: none; }
.ep-brand span { color: var(--text-primary); }
.ep-main { width: 100%; max-width: 480px; margin: 0 auto; padding: 0 var(--spacing-4) var(--spacing-8); display: flex; flex-direction: column; gap: var(--spacing-6); }
h1 { font-family: var(--font-display); font-weight: 400; font-size: 2.5rem; line-height: 1.1; }
h2 { font-size: var(--text-xl); }
.ep-quiet { color: var(--text-secondary); font-size: var(--text-sm); }
.ep-line { display: flex; align-items: center; justify-content: space-between; }
.ep-step { display: flex; align-items: center; }
.ep-step b { min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; }
.ep-step button { display: grid; place-items: center; width: 44px; height: 44px; border: none; background: none; color: var(--text-primary); cursor: pointer; }
.ep-step button:disabled { opacity: 0.3; cursor: default; }
.ep-pills { display: flex; gap: var(--spacing-1); padding: var(--spacing-1); border-radius: var(--radius-md); background: var(--bg-concrete); }
.ep-pills button { flex: 1; min-height: 44px; border: none; border-radius: var(--radius-sm); background: none; color: var(--text-secondary); font: inherit; font-weight: 600; cursor: pointer; }
.ep-pills button[aria-pressed='true'] { background: var(--surface-metal); color: var(--text-primary); }
.ep-problem { color: #ff9a9a; font-size: var(--text-sm); }
.ep-link { min-height: 44px; background: none; border: none; color: var(--text-secondary); font: inherit; font-size: var(--text-sm); text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.ep-room { gap: var(--spacing-4); text-align: center; padding-top: var(--spacing-6); }
.ep-code { letter-spacing: 0.12em; }
.ep-people { list-style: none; display: grid; gap: var(--spacing-2); }
.ep-people li { display: flex; align-items: center; gap: var(--spacing-2); min-height: 48px; padding: 0 var(--spacing-4); border-radius: var(--radius-md); background: var(--surface-metal-dark); font-weight: 600; }
.ep-people li.open { background: none; border: 1px dashed #34383e; color: var(--text-muted); font-weight: 500; }
.ep-people li.away { opacity: 0.55; }
.ep-people span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ep-people small { margin-left: auto; color: var(--text-secondary); font-weight: 500; }

/* Home: the Mercy lobby's grid and cards */
.ep-home { width: 100%; max-width: 600px; margin: 0 auto; padding: var(--spacing-8) var(--spacing-4); display: flex; flex-direction: column; gap: var(--spacing-3); }
.ep-home h1 { margin-top: var(--spacing-4); text-align: center; letter-spacing: 0.04em; }
.ep-lead { margin-bottom: var(--spacing-4); text-align: center; color: var(--text-secondary); }
.ep-inline { padding: var(--spacing-2) 0; border: none; background: none; color: var(--text-primary); font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.ep-home > .ep-problem { text-align: center; }
.ep-grid { display: flex; flex-direction: column; gap: var(--spacing-6); }
.card { display: flex; flex-direction: column; gap: var(--spacing-3); padding: var(--spacing-4); border: 1px solid rgba(255, 255, 255, 0.07); border-radius: var(--radius-md); background: rgba(255, 255, 255, 0.025); }
.ep-text { font-size: var(--text-sm); line-height: 1.45; color: var(--text-secondary); }
.ep-text.strong { color: var(--text-primary); font-weight: 600; }
.ep-note { font-size: var(--text-xs); color: #9a9aa3; }
.push { margin-top: auto; }
.yellow.btn { border-color: var(--color-hazard); color: var(--color-hazard); }
.yellow.btn:hover:not(:disabled) { background: var(--color-hazard); color: #000; box-shadow: none; }
.daily { background: linear-gradient(180deg, rgba(255, 204, 0, 0.05), rgba(255, 255, 255, 0.02)); border-color: rgba(255, 204, 0, 0.14); }
.daily.done { background: rgba(255, 255, 255, 0.02); border-color: rgba(255, 255, 255, 0.12); }
.daily-head { display: flex; align-items: center; gap: var(--spacing-2); }
.daily-head h2 { font-family: var(--font-display); font-weight: 400; font-size: var(--text-base); letter-spacing: 0.12em; }
.daily-head span { font-size: var(--text-xs); letter-spacing: 0.12em; color: var(--text-secondary); }
.streak { align-self: flex-start; display: inline-flex; align-items: center; gap: var(--spacing-2); padding: var(--spacing-1) var(--spacing-3); border: 1px solid rgba(255, 204, 0, 0.3); border-radius: var(--radius-pill); background: rgba(255, 204, 0, 0.08); font-size: var(--text-xs); white-space: nowrap; }
.streak svg { color: var(--color-hazard); }
.streak.risk { border-color: var(--color-alert); background: rgba(255, 42, 42, 0.07); }
.streak.risk svg, .streak small { color: #ff8a8a; }
.eyebrow { font-family: var(--font-body); font-size: var(--text-xs); font-weight: 600; letter-spacing: 0.16em; }
.yellow-text { color: var(--color-hazard); }
.yellow-text span { color: var(--text-secondary); }
.pills { display: flex; padding: 2px; border: 1px solid rgba(255, 255, 255, 0.08); border-radius: var(--radius-sm); }
.pills button { flex: 1; min-height: 40px; padding: 0 var(--spacing-4); border: none; border-radius: var(--radius-sm); background: none; color: var(--text-secondary); font: inherit; font-size: var(--text-xs); letter-spacing: 0.12em; text-transform: uppercase; cursor: pointer; }
.pills button[aria-pressed='true'] { background: rgba(255, 204, 0, 0.1); color: var(--color-hazard); }
.create-row { display: flex; flex-direction: column; gap: var(--spacing-3); }
.create-row > * { flex: 1 1 50%; min-width: 0; }
.claim { display: flex; align-items: center; justify-content: center; gap: var(--spacing-2); min-height: 48px; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: var(--radius-md); background: #2c3034; color: var(--text-primary); font-family: var(--font-display); font-size: var(--text-base); letter-spacing: 0.06em; cursor: pointer; }
.claim svg { color: var(--color-hazard); }
.modes { display: flex; flex-direction: column; gap: var(--spacing-3); }
.mode { flex-direction: row; align-items: center; min-height: 60px; color: var(--text-secondary); font: inherit; text-align: left; cursor: pointer; }
.mode:hover { background: rgba(255, 255, 255, 0.045); }
.mode svg { flex: none; }
.mode span { flex: 1; min-width: 0; }
.mode b { display: block; color: var(--text-primary); font-size: var(--text-base); }
.mode small { font-size: var(--text-xs); }
.cyan { color: var(--color-neon-blue); }
.open { gap: 0; padding: 0; overflow: hidden; background: #100a10; border-color: color-mix(in srgb, var(--accent) 35%, transparent); }
.open-art { position: relative; aspect-ratio: 440 / 216; }
.open-body { display: flex; flex-direction: column; gap: var(--spacing-2); padding: var(--spacing-4); }
.open-body h2 { font-family: var(--font-display); font-weight: 400; font-size: var(--text-2xl); letter-spacing: 0.04em; }
.board-head { display: flex; align-items: baseline; justify-content: space-between; }
.board-head h2 { font-size: var(--text-sm); }
.board-head span { font-size: var(--text-xs); color: var(--text-secondary); }
.board ol { list-style: none; }
.board li { display: flex; align-items: center; gap: var(--spacing-3); padding: var(--spacing-2) 0; border-bottom: 1px solid rgba(255, 255, 255, 0.05); font-size: var(--text-sm); color: var(--text-secondary); }
.board li:last-child { border-bottom: none; }
.rank { width: 1.25rem; font-variant-numeric: tabular-nums; }
.who { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.metric { font-size: var(--text-xs); color: #ff8a8a; font-variant-numeric: tabular-nums; }
.metric.won { color: var(--color-neon-green); }
.board li.mine .who, .board li.mine .rank { color: var(--color-hazard); }
.board-link { display: inline-flex; align-items: center; gap: var(--spacing-1); align-self: flex-start; min-height: 32px; padding: 0; border: none; background: none; color: #d9b84a; font: inherit; font-size: var(--text-xs); cursor: pointer; }
.ep-sheet { display: flex; flex-direction: column; gap: var(--spacing-4); width: min(400px, calc(100vw - 32px)); padding: var(--spacing-6); border-radius: var(--radius-lg); background: var(--bg-concrete-light); }
.ep-sheet input { min-height: 48px; padding: 0 var(--spacing-3); border: 1px solid #34383e; border-radius: var(--radius-md); background: var(--bg-concrete); color: var(--text-primary); font: inherit; letter-spacing: 0.12em; text-transform: uppercase; }
.ep-sheet input::placeholder { letter-spacing: 0; text-transform: none; color: var(--text-muted); }
@media (min-width: 601px) {
  .create { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .create > * { grid-column: 1 / -1; }
  .create > .eyebrow { grid-column: 1; grid-row: 1; }
  .create > .pills { grid-column: 2; grid-row: 1; }
  .create-row { flex-direction: row; }
}
@media (min-width: 1000px) {
  .ep-home { max-width: 964px; }
  .ep-grid { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: var(--spacing-4) var(--spacing-8); align-items: stretch; }
  .daily { grid-column: 1; grid-row: 1; }
  .create { grid-column: 2; grid-row: 1; }
  .board { grid-column: 1; grid-row: 2 / span 2; }
  .modes { grid-column: 2; grid-row: 2; flex-direction: row; }
  .modes > * { flex: 1; min-width: 0; }
  .open { grid-column: 2; grid-row: 3; display: grid; grid-template-columns: minmax(0, 1fr) 55%; min-height: 200px; }
  .open-art { grid-column: 2; grid-row: 1; aspect-ratio: auto; margin: var(--spacing-4) var(--spacing-4) var(--spacing-4) 0; border-radius: var(--radius-sm); overflow: hidden; }
  .open-body { grid-column: 1; grid-row: 1; }
}
</style>
