/// <reference types="@cloudflare/workers-types" />

/**
 * Chat and voice for one card table. Each room owns one of these; only a
 * signed-in player with a seat can use it.
 */
import { cleanChatText } from '../../shared/tableChat'
import { chatAllowed } from './chatLimit'
import { addParticipant, createMeeting, deactivateMeeting, voiceConfigured, type VoiceEnv } from './voice'
import type { SocialServerMsg } from '../../shared/tableSocial'

const MEETING = 'voiceMeetingId'
const VOICE_GAP_MS = 3_000

export interface Speaker { userId: string; name: string; isHost: boolean }

export class TableSocial {
    private said = new Map<string, number[]>()
    private tokens = new Map<string, string>()
    private asked = new Map<string, number>()
    private meeting: Promise<string> | null = null
    private n = 0

    constructor(private storage: DurableObjectStorage, private env: VoiceEnv) {}

    /** The chat frame to show the whole table, or null if it is dropped. */
    chat(from: Speaker, raw: unknown, now: number): SocialServerMsg | null {
        const text = cleanChatText(raw)
        if (!text) return null
        let times = this.said.get(from.userId)
        if (!times) this.said.set(from.userId, (times = []))
        if (!chatAllowed(times, now)) return null
        return { t: 'chat', id: `${now}-${++this.n}`, userId: from.userId, name: from.name, text }
    }

    /** The answer to one player asking to join voice, or null to stay quiet. */
    async voice(from: Speaker, table: string, now: number): Promise<SocialServerMsg | null> {
        if (!voiceConfigured(this.env)) return { t: 'voice-off', reason: 'unavailable' }
        const cached = this.tokens.get(from.userId)
        if (cached) return { t: 'voice-token', token: cached }
        if (now - (this.asked.get(from.userId) ?? 0) < VOICE_GAP_MS) return null
        this.asked.set(from.userId, now)
        try {
            const id = await this.meetingId(table)
            const token = await addParticipant(this.env, id, { name: from.name, customParticipantId: from.userId, isHost: from.isHost })
            this.tokens.set(from.userId, token)
            return { t: 'voice-token', token }
        } catch (err) {
            console.error('voice join failed:', err)
            return { t: 'voice-off', reason: 'failed' }
        }
    }

    /** One meeting per table, even when two players ask at once. */
    private meetingId(table: string): Promise<string> {
        this.meeting ??= (async () => {
            const saved = await this.storage.get<string>(MEETING)
            if (saved) return saved
            const made = await createMeeting(this.env, `MercyDeck ${table}`)
            await this.storage.put(MEETING, made)
            return made
        })().catch((err) => { this.meeting = null; throw err })
        return this.meeting
    }

    /** Call before the room is wiped. */
    async close(): Promise<void> {
        const saved = await this.storage.get<string>(MEETING)
        if (saved && voiceConfigured(this.env)) await deactivateMeeting(this.env, saved)
        this.meeting = null
        this.tokens.clear()
    }
}
