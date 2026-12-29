<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Bot, Check, Copy, Minus, Plus, Share2, WifiOff } from 'lucide-vue-next'
import Button from '../ui/Button.vue'
import GameSwitch from '../GameSwitch.vue'
import SiteFooter from '../SiteFooter.vue'
import PlayingCard from './PlayingCard.vue'
import EightsRules from './EightsRules.vue'
import EightsTable from './EightsTable.vue'
import { useEights } from '../../composables/useEights'
import { currentRoute, navigate } from '../../utils/routes'
import { siteOrigin } from '../../utils/siteOrigin'
import { normalizeRoomCode, roomCodeProblem } from '@roomCode'
import type { Mode } from '../../../../shared/eights/engine'
import type { Length } from '../../../../shared/eights/table'

const { view, nextAt, busy, reconnecting, problem, playSolo, goOnline, leave, deal, setBot, setOptions, atCode, isSolo, goHome } = useEights()

// --- What the player picked last, kept on this device ---
const saved = (() => { try { return JSON.parse(localStorage.getItem('eightsSetup') ?? '{}') as Record<string, unknown> } catch { return {} } })()
const mode = ref<Mode>(saved.mode === 'action' ? 'action' : 'classic')
const length = ref<Length>(saved.length === 'match' ? 'match' : 'round')
const bots = ref(typeof saved.bots === 'number' && saved.bots >= 1 && saved.bots <= 5 ? Math.floor(saved.bots) : 3)
watch([mode, length, bots], () => {
  try { localStorage.setItem('eightsSetup', JSON.stringify({ mode: mode.value, length: length.value, bots: bots.value })) } catch { /* Storage blocked. */ }
})

const joinCode = ref('')
const joinProblem = ref('')
function join() {
  joinProblem.value = roomCodeProblem(joinCode.value) ?? ''
  if (!joinProblem.value) void goOnline({ kind: 'join', code: normalizeRoomCode(joinCode.value) })
}

// The address names the table. A shared link or a reload enters it, and going
// back to /crazy-eights leaves it.
watch(() => (currentRoute.value.name === 'eights' ? currentRoute.value.code ?? '' : null), (code, was) => {
  if (code === null) return
  if (code && code !== atCode() && !busy.value) void goOnline({ kind: 'join', code })
  else if (!code && was && view.value && !isSolo.value) leave()
}, { immediate: true })

function leaveTable() {
  leave()
  void goHome()
}

const title = document.title
onMounted(() => { document.title = 'Crazy Eights online, free with friends or bots | MercyDeck' })
onUnmounted(() => {
  document.title = title
  // Signing a guest in swaps this page out for a moment; only really going elsewhere leaves the table.
  if (currentRoute.value.name !== 'eights') leave()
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
  const url = `${siteOrigin()}/crazy-eights/${lobby.value.code}`
  if (canShare) {
    try { await navigator.share({ text: 'Play Crazy Eights with me on MercyDeck.', url }) } catch { /* Share sheet closed. */ }
    return
  }
  try {
    await navigator.clipboard.writeText(url)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch { /* Clipboard blocked: the code is on screen. */ }
}
const showRules = ref(false)
const MODES: { id: Mode; name: string; note: string }[] = [
  { id: 'classic', name: 'Classic', note: 'Match suit or number. Only 8s are special.' },
  { id: 'action', name: 'Action', note: '2s make players draw, queens skip, aces reverse.' },
]
const LENGTHS: { id: Length; name: string }[] = [{ id: 'round', name: 'One round' }, { id: 'match', name: 'Full match' }]
</script>

<template>
  <EightsTable v-if="view && view.status !== 'lobby'" :view="view" @leave="leaveTable" />

  <div v-else class="ep">
    <header class="ep-bar">
      <a href="/" class="ep-brand" @click.prevent="navigate({ name: 'home' })"><span>MERCY</span> DECK</a>
    </header>

    <!-- Waiting at an online table -->
    <main v-if="lobby" class="ep-main ep-room">
      <template v-if="lobby.kind === 'public'">
        <h1>{{ people >= 4 ? 'Table full' : 'Finding players' }}</h1>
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
        <template v-if="lobby.kind === 'public'"><li v-for="i in Math.max(0, 4 - lobby.seats.length)" :key="`open-${i}`" class="open">Open seat</li></template>
      </ul>

      <template v-if="lobby.kind === 'private'">
        <template v-if="isHost">
          <div class="ep-line">
            <span>Bots</span>
            <span class="ep-step">
              <button v-focus-ring aria-label="Remove a bot" :disabled="!lobby.seats.some(s => s.bot)" @click="setBot(false)"><Minus :size="16" :stroke-width="2" /></button>
              <b>{{ lobby.seats.filter(s => s.bot).length }}</b>
              <button v-focus-ring aria-label="Add a bot" :disabled="lobby.seats.length >= 6" @click="setBot(true)"><Plus :size="16" :stroke-width="2" /></button>
            </span>
          </div>
          <div class="ep-pills" role="group" aria-label="Rules">
            <button v-for="m in MODES" :key="m.id" v-focus-ring :aria-pressed="lobby.mode === m.id" @click="setOptions(m.id, lobby.length)">{{ m.name }}</button>
          </div>
          <div class="ep-pills" role="group" aria-label="Length">
            <button v-for="l in LENGTHS" :key="l.id" v-focus-ring :aria-pressed="lobby.length === l.id" @click="setOptions(lobby.mode, l.id)">{{ l.name }}</button>
          </div>
          <Button variant="primary" size="lg" block :disabled="people < 2" @click="deal">{{ people < 2 ? 'Waiting for a player' : 'Deal' }}</Button>
        </template>
        <p v-else class="ep-quiet">{{ lobby.mode === 'action' ? 'Action' : 'Classic' }} rules, {{ lobby.length === 'match' ? `first to ${lobby.target}` : 'one round' }}. The host deals when everyone is here.</p>
      </template>
      <button v-focus-ring class="ep-link" @click="leaveTable">Leave table</button>
    </main>

    <!-- The game's home -->
    <main v-else class="ep-main">
      <GameSwitch current="eights" />
      <section class="ep-hero">
        <div class="ep-fan" aria-hidden="true">
          <PlayingCard card="C-8-0" /><PlayingCard card="H-Q-0" /><PlayingCard card="S-8-0" /><PlayingCard card="D-7-0" /><PlayingCard card="H-8-0" />
        </div>
        <h1>Crazy Eights</h1>
        <p>Match the suit or the number. An 8 changes everything.</p>
        <p v-if="problem" class="ep-problem" role="alert">{{ problem }}</p>
        <Button variant="primary" size="lg" block :disabled="busy" @click="goOnline({ kind: 'public' })">{{ busy || reconnecting ? 'Finding a table' : 'Play online' }}</Button>
        <button v-focus-ring class="ep-link" @click="showRules = true">How to play</button>
      </section>

      <section class="ep-panel">
        <h2>Play against bots</h2>
        <div class="ep-line">
          <span>Opponents</span>
          <span class="ep-step">
            <button v-focus-ring aria-label="Fewer bots" :disabled="bots <= 1" @click="bots--"><Minus :size="16" :stroke-width="2" /></button>
            <b>{{ bots }}</b>
            <button v-focus-ring aria-label="More bots" :disabled="bots >= 5" @click="bots++"><Plus :size="16" :stroke-width="2" /></button>
          </span>
        </div>
        <div class="ep-pills" role="group" aria-label="Rules">
          <button v-for="m in MODES" :key="m.id" v-focus-ring :aria-pressed="mode === m.id" @click="mode = m.id">{{ m.name }}</button>
        </div>
        <p class="ep-quiet">{{ MODES.find(m => m.id === mode)!.note }}</p>
        <div class="ep-pills" role="group" aria-label="Length">
          <button v-for="l in LENGTHS" :key="l.id" v-focus-ring :aria-pressed="length === l.id" @click="length = l.id">{{ l.name }}</button>
        </div>
        <Button variant="secondary" size="md" block :disabled="busy" @click="playSolo(bots, mode, length)">Play bots</Button>
      </section>

      <section class="ep-panel">
        <h2>Play with friends</h2>
        <p class="ep-quiet">A private table for up to six. Share the code and deal when you are ready.</p>
        <Button variant="secondary" size="md" block :disabled="busy" @click="goOnline({ kind: 'create' })">Create a table</Button>
        <form class="ep-join" @submit.prevent="join">
          <input v-model="joinCode" v-focus-ring aria-label="Table code" placeholder="Table code" autocomplete="off" autocapitalize="characters" maxlength="8" @input="joinProblem = ''" />
          <Button type="submit" variant="ghost" size="md" :disabled="busy">Join</Button>
        </form>
        <p v-if="joinProblem" class="ep-problem" role="alert">{{ joinProblem }}</p>
      </section>
      <SiteFooter />
    </main>
    <EightsRules v-if="showRules" @close="showRules = false" />
  </div>
</template>

<style scoped>
.ep { min-height: 100vh; padding-top: env(safe-area-inset-top); }
.ep-bar { padding: var(--spacing-3) var(--spacing-4); }
.ep-brand { display: inline-flex; align-items: center; min-height: 44px; gap: 0.3em; font-family: var(--font-display); font-size: var(--text-lg); color: var(--color-alert); text-decoration: none; }
.ep-brand span { color: var(--text-primary); }
.ep-main { width: 100%; max-width: 480px; margin: 0 auto; padding: 0 var(--spacing-4) var(--spacing-8); display: flex; flex-direction: column; gap: var(--spacing-6); }
h1 { font-family: var(--font-display); font-weight: 400; font-size: 2.5rem; line-height: 1.1; }
h2 { font-size: var(--text-xl); }
.ep-hero { display: flex; flex-direction: column; align-items: center; gap: var(--spacing-3); text-align: center; color: var(--text-secondary); }
.ep-hero h1 { color: var(--text-primary); }
.ep-fan { --card-w: 84px; display: flex; justify-content: center; height: 150px; margin-top: var(--spacing-2); }
.ep-fan > * { transform-origin: 50% 130%; margin: 14px -20px 0; }
.ep-fan > :nth-child(1) { transform: rotate(-22deg); }
.ep-fan > :nth-child(2) { transform: rotate(-11deg); }
.ep-fan > :nth-child(3) { z-index: 1; }
.ep-fan > :nth-child(4) { transform: rotate(11deg); z-index: 2; }
.ep-fan > :nth-child(5) { transform: rotate(22deg); z-index: 3; }
.ep-panel { display: flex; flex-direction: column; gap: var(--spacing-3); padding: var(--spacing-4); border-radius: var(--radius-lg); background: var(--surface-metal-dark); }
.ep-quiet { color: var(--text-secondary); font-size: var(--text-sm); }
.ep-line { display: flex; align-items: center; justify-content: space-between; }
.ep-step { display: flex; align-items: center; }
.ep-step b { min-width: 2ch; text-align: center; font-variant-numeric: tabular-nums; }
.ep-step button { display: grid; place-items: center; width: 44px; height: 44px; border: none; background: none; color: var(--text-primary); cursor: pointer; }
.ep-step button:disabled { opacity: 0.3; cursor: default; }
.ep-pills { display: flex; gap: var(--spacing-1); padding: var(--spacing-1); border-radius: var(--radius-md); background: var(--bg-concrete); }
.ep-pills button { flex: 1; min-height: 44px; border: none; border-radius: var(--radius-sm); background: none; color: var(--text-secondary); font: inherit; font-weight: 600; cursor: pointer; }
.ep-pills button[aria-pressed='true'] { background: var(--surface-metal); color: var(--text-primary); }
.ep-join { display: flex; gap: var(--spacing-2); }
.ep-join input { flex: 1; min-width: 0; min-height: 48px; padding: 0 var(--spacing-3); border: 1px solid #34383e; border-radius: var(--radius-md); background: var(--bg-concrete); color: var(--text-primary); font: inherit; letter-spacing: 0.12em; text-transform: uppercase; }
.ep-join input::placeholder { letter-spacing: 0; text-transform: none; color: var(--text-muted); }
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
</style>
