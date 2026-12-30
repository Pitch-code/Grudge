<script setup lang="ts">
/**
 * Chat, voice, settings and leave: the same four buttons on every card table
 * and waiting room, in the order Mercy has them.
 */
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { LogOut, MessageCircle, Mic, MicOff, Send, Volume2, VolumeX, X } from 'lucide-vue-next'
import SettingsButton from '../SettingsButton.vue'
import MusicButton from '../MusicButton.vue'
import { useVoiceStore } from '../../stores/voiceStore'
import { useTableSocial } from '../../composables/useTableSocial'
import { TABLE_CHAT_MAX } from '../../../../shared/tableChat'

const props = defineProps<{
  /** A table with other people on it. Bot games have nobody to talk to. */
  online: boolean
  you?: string
  seats?: { id: string; name: string }[]
}>()
defineEmits<{ leave: [] }>()

const { messages, unread, open, muted, say, toggle, toggleMuted } = useTableSocial()
const voice = useVoiceStore()

const others = computed(() => (props.seats ?? []).filter(s => s.id !== props.you))
const QUICK = ['Hello! 👋', 'Good game!', 'Nice move 👏', 'Oh no! 😅', 'Your turn ⏳']

// --- A short note, for a button that cannot do its job here ---
const note = ref('')
let noteTimer: ReturnType<typeof setTimeout> | undefined
function tell(text: string) {
  note.value = text
  clearTimeout(noteTimer)
  noteTimer = setTimeout(() => { note.value = '' }, 4000)
}
onUnmounted(() => clearTimeout(noteTimer))

const ALONE = 'Chat and voice work at online tables. Create a table or take a public seat.'
function chat() {
  if (!props.online) { tell(ALONE); return }
  note.value = ''
  toggle()
}

const live = computed(() => voice.state === 'live')
const busy = computed(() => voice.state === 'requesting-token' || voice.state === 'connecting')
const micLabel = computed(() => (live.value ? (voice.muted ? 'Unmute microphone' : 'Mute microphone') : 'Join voice'))
function mic() {
  if (!props.online) { tell(ALONE); return }
  if (!voice.available) { tell('Voice chat is not switched on yet. Text chat works.'); return }
  if (live.value) void voice.toggleMute()
  else void voice.joinVoice()
}
watch(() => voice.state, s => { if (s === 'error') tell(voice.errorText ?? 'Could not start voice.') })
watch(() => voice.available, ok => { if (!ok && props.online) tell('Voice chat is not switched on yet. Text chat works.') })

const draft = ref('')
const list = ref<HTMLElement | null>(null)
function send(text = draft.value) {
  if (!text.trim()) return
  say(text)
  draft.value = ''
}
async function toEnd() {
  await nextTick()
  if (list.value) list.value.scrollTop = list.value.scrollHeight
}
watch([messages, open], toEnd, { immediate: true })
</script>

<template>
  <div class="tt">
    <button v-focus-ring class="tt-btn" :class="{ on: open && online }" aria-label="Chat" title="Chat" :aria-expanded="online ? open : undefined" @click="chat">
      <MessageCircle :size="18" :stroke-width="2" aria-hidden="true" />
      <span v-if="unread" class="tt-unread">{{ unread > 9 ? '9+' : unread }}</span>
    </button>
    <button v-focus-ring class="tt-btn" :class="{ live, busy }" :aria-label="micLabel" :title="micLabel" :disabled="busy" @click="mic">
      <component :is="live && voice.muted ? MicOff : Mic" :size="18" :stroke-width="2" aria-hidden="true" />
    </button>
    <span class="tt-settings"><MusicButton /></span>
    <span class="tt-settings"><SettingsButton /></span>
    <button v-focus-ring class="tt-btn" aria-label="Leave the table" title="Leave game" @click="$emit('leave')">
      <LogOut :size="18" :stroke-width="2" aria-hidden="true" />
    </button>

    <Teleport to="body">
      <p v-if="note" class="tt-note" role="status">{{ note }}</p>
      <section v-if="open && online" class="tt-panel" aria-label="Table chat" @keydown.esc="open = false">
        <header>
          <h2>Table chat</h2>
          <button v-focus-ring class="tt-close" aria-label="Close chat" @click="open = false"><X :size="18" :stroke-width="2" aria-hidden="true" /></button>
        </header>
        <div v-if="others.length" class="tt-people" aria-label="Mute a player">
          <button
            v-for="s in others" :key="s.id" v-focus-ring :aria-pressed="muted.has(s.id)"
            :title="muted.has(s.id) ? `Unmute ${s.name}` : `Mute ${s.name}`" @click="toggleMuted(s.id)"
          >
            <component :is="muted.has(s.id) ? VolumeX : Volume2" :size="14" :stroke-width="2" aria-hidden="true" />
            <span>{{ s.name }}</span>
          </button>
        </div>
        <ol ref="list" class="tt-list" aria-live="polite">
          <li v-if="!messages.length" class="tt-empty">No messages yet. Say hello.</li>
          <li v-for="m in messages" :key="m.id" :class="{ mine: m.userId === you }">
            <small v-if="m.userId !== you">{{ m.name }}</small>
            <span>{{ m.text }}</span>
          </li>
        </ol>
        <div class="tt-quick">
          <button v-for="q in QUICK" :key="q" v-focus-ring @click="send(q)">{{ q }}</button>
        </div>
        <form @submit.prevent="send()">
          <input v-model="draft" v-focus-ring aria-label="Message" placeholder="Type a message" autocomplete="off" enterkeyhint="send" :maxlength="TABLE_CHAT_MAX" />
          <button v-focus-ring type="submit" class="tt-send" aria-label="Send" :disabled="!draft.trim()"><Send :size="18" :stroke-width="2" aria-hidden="true" /></button>
        </form>
      </section>
    </Teleport>
  </div>
</template>

<style scoped>
.tt { display: flex; align-items: center; gap: 4px; }
.tt-btn, .tt-settings :deep(button) { position: relative; display: grid; place-items: center; width: 40px; height: 40px; min-width: 40px; min-height: 40px; padding: 0; border: 1px solid rgba(255, 255, 255, 0.1); border-radius: var(--radius-pill); background: rgba(255, 255, 255, 0.05); color: var(--text-secondary); cursor: pointer; }
.tt-btn:hover, .tt-settings :deep(button:hover) { color: var(--text-primary); }
.tt-settings { display: inline-flex; }
@media (max-width: 419px) {
  .tt { gap: 2px; }
  .tt-btn, .tt-settings :deep(button) { width: 34px; height: 34px; min-width: 34px; min-height: 34px; }
}
.tt-settings :deep(button) { border-color: rgba(255, 204, 0, 0.5); color: var(--color-hazard); }
.tt-settings :deep(.music-btn.off) { border-color: rgba(255, 255, 255, 0.12); color: var(--text-muted); }
.tt-btn.on { background: rgba(255, 255, 255, 0.16); color: var(--text-primary); }
.tt-btn.live { border-color: var(--color-neon-green); color: var(--color-neon-green); }
.tt-btn.busy { opacity: 0.5; }
.tt-unread { position: absolute; top: -4px; right: -4px; display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px; border-radius: var(--radius-pill); background: var(--color-alert); color: #fff; font-size: 11px; font-weight: 700; }

/* Teleported: above the table, and clear of the hand at the bottom. */
.tt-note { position: fixed; top: calc(env(safe-area-inset-top) + 56px); right: 8px; z-index: 180; max-width: min(320px, calc(100vw - 16px)); padding: var(--spacing-3) var(--spacing-4); border: 1px solid rgba(255, 204, 0, 0.4); border-radius: var(--radius-md); background: #1b1a22; color: var(--text-primary); font-size: var(--text-sm); box-shadow: 0 12px 30px rgba(0, 0, 0, 0.6); }
.tt-panel { position: fixed; top: calc(env(safe-area-inset-top) + 56px); right: 8px; z-index: 180; display: flex; flex-direction: column; gap: var(--spacing-2); width: min(340px, calc(100vw - 16px)); height: min(420px, 55vh); min-height: 220px; padding: var(--spacing-3); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: var(--radius-lg); background: #15141c; color: var(--text-primary); box-shadow: 0 20px 50px rgba(0, 0, 0, 0.7); }
.tt-panel header { display: flex; align-items: center; justify-content: space-between; }
.tt-panel h2 { font-size: var(--text-base); }
.tt-close { display: grid; place-items: center; width: 36px; height: 36px; border: none; background: none; color: var(--text-secondary); cursor: pointer; }
.tt-people, .tt-quick { display: flex; flex: none; gap: 6px; overflow-x: auto; scrollbar-width: none; }
.tt-people button, .tt-quick button { display: inline-flex; flex: none; align-items: center; gap: 4px; min-height: 32px; padding: 0 var(--spacing-3); border: 1px solid rgba(255, 255, 255, 0.12); border-radius: var(--radius-pill); background: rgba(255, 255, 255, 0.04); color: var(--text-secondary); font: inherit; font-size: var(--text-xs); cursor: pointer; }
.tt-people button span { max-width: 9ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tt-people button[aria-pressed='true'] { opacity: 0.5; text-decoration: line-through; }
.tt-list { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 6px; overflow-y: auto; list-style: none; }
.tt-list li { align-self: flex-start; max-width: 85%; padding: 6px 10px; border-radius: 12px; background: #262431; font-size: var(--text-sm); overflow-wrap: anywhere; }
.tt-list li.mine { align-self: flex-end; background: #3b3310; }
.tt-list li small { display: block; color: var(--color-hazard); font-size: 11px; font-weight: 700; }
.tt-list li.tt-empty { align-self: center; margin-top: auto; margin-bottom: auto; background: none; color: var(--text-muted); }
.tt-panel form { display: flex; gap: 6px; }
.tt-panel input { flex: 1; min-width: 0; min-height: 44px; padding: 0 var(--spacing-3); border: 1px solid #34383e; border-radius: var(--radius-pill); background: #0d0c12; color: var(--text-primary); font: inherit; font-size: 16px; }
.tt-send { display: grid; place-items: center; width: 44px; height: 44px; border: none; border-radius: var(--radius-pill); background: var(--color-hazard); color: #14110a; cursor: pointer; }
.tt-send:disabled { opacity: 0.4; cursor: default; }
</style>
