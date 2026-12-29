import { describe, expect, it } from 'vitest'
import { TableSocial } from './social'

const storage = { get: async () => undefined, put: async () => {} } as unknown as DurableObjectStorage
const ann = { userId: 'u-1', name: 'Ann', isHost: false }

describe('TableSocial chat', () => {
    it('cleans a message and names who sent it', () => {
        const line = new TableSocial(storage, {}).chat(ann, '  hi\nthere  ', 1000)
        expect(line).toMatchObject({ t: 'chat', userId: 'u-1', name: 'Ann', text: 'hi there' })
    })

    it('drops empty and non-text messages, and cuts long ones', () => {
        const social = new TableSocial(storage, {})
        expect(social.chat(ann, '   ', 1000)).toBeNull()
        expect(social.chat(ann, { text: 'x' }, 1000)).toBeNull()
        expect(social.chat(ann, 'a'.repeat(500), 1000)).toMatchObject({ text: 'a'.repeat(120) })
    })

    it('holds back a player who floods the table, but not the others', () => {
        const social = new TableSocial(storage, {})
        expect(social.chat(ann, 'one', 1000)).not.toBeNull()
        expect(social.chat(ann, 'two', 1100)).toBeNull()
        expect(social.chat({ ...ann, userId: 'u-2' }, 'me', 1100)).not.toBeNull()
    })
})

describe('TableSocial voice', () => {
    it('says voice is unavailable until it is switched on', async () => {
        expect(await new TableSocial(storage, {}).voice(ann, 'ABC', 1000)).toEqual({ t: 'voice-off', reason: 'unavailable' })
    })
})
