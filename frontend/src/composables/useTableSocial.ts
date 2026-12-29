/**
 * Chat and voice at the card tables. One table at a time, kept outside the
 * components so it lasts from the waiting room into the game.
 */
import { ref } from 'vue'
import { useVoiceStore } from '../stores/voiceStore'
import type { SocialClientMsg, SocialServerMsg } from '../../../shared/tableSocial'

export interface ChatLine { id: string; userId: string; name: string; text: string }

const KEEP = 50
const BUBBLE_MS = 4_000

const messages = ref<ChatLine[]>([])
const unread = ref(0)
const open = ref(false)
/** Players silenced on this device: their messages and their voice. */
const muted = ref(new Set<string>())
/** What each player has just said, for the bubble at their seat. */
const bubbles = ref<Record<string, string>>({})
const timers = new Map<string, ReturnType<typeof setTimeout>>()

let sender: ((m: SocialClientMsg) => void) | null = null

export function connectSocial(send: (m: SocialClientMsg) => void): void {
    sender = send
    useVoiceStore().useTransport(() => sender?.({ t: 'voice-join' }))
}

function clearBubble(userId: string): void {
    clearTimeout(timers.get(userId))
    timers.delete(userId)
    const { [userId]: _, ...rest } = bubbles.value
    bubbles.value = rest
}

/** True when the frame was chat or voice, so the table can skip it. */
export function receiveSocial(frame: { t: string }): boolean {
    const m = frame as SocialServerMsg
    if (m.t === 'chat') {
        if (muted.value.has(m.userId)) return true
        messages.value = [...messages.value, m].slice(-KEEP)
        if (!open.value) unread.value++
        clearBubble(m.userId)
        bubbles.value = { ...bubbles.value, [m.userId]: m.text }
        timers.set(m.userId, setTimeout(() => clearBubble(m.userId), BUBBLE_MS))
        return true
    }
    if (m.t === 'voice-token') { void useVoiceStore().onVoiceToken(m.token); return true }
    if (m.t === 'voice-off') {
        if (m.reason === 'unavailable') useVoiceStore().onVoiceUnavailable()
        else useVoiceStore().onVoiceFailed()
        return true
    }
    return false
}

/** Leaving the table ends its chat and voice. */
export function leaveSocial(): void {
    if (!sender) return
    sender = null
    for (const id of [...timers.keys()]) clearBubble(id)
    messages.value = []
    unread.value = 0
    open.value = false
    muted.value = new Set()
    const voice = useVoiceStore()
    voice.useTransport(null)
    void voice.leaveVoice()
}

export function useTableSocial() {
    return {
        messages, unread, open, muted, bubbles,
        say(text: string): void {
            const clean = text.trim()
            if (clean) sender?.({ t: 'chat', text: clean })
        },
        toggle(): void {
            open.value = !open.value
            unread.value = 0
        },
        toggleMuted(userId: string): void {
            const next = new Set(muted.value)
            if (next.has(userId)) next.delete(userId)
            else next.add(userId)
            muted.value = next
            clearBubble(userId)
            const voice = useVoiceStore()
            if (voice.localMutedUserIds.has(userId) !== next.has(userId)) voice.toggleMuteForMe(userId)
        },
    }
}
