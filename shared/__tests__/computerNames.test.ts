import { describe, expect, it } from 'vitest'
import { COMPUTER_NAMES, computerName, randomHandle } from '../handles'
import { seeded } from '../cards/daily'

describe('computer player names', () => {
    it('never repeat at one table and never say BOT', () => {
        for (let n = 0; n < 500; n++) {
            const rng = seeded(`n${n}`)
            const taken: string[] = []
            for (let i = 0; i < 6; i++) taken.push(computerName(rng, taken))
            expect(new Set(taken).size).toBe(6)
            expect(taken.every(x => COMPUTER_NAMES.includes(x) && !/bot/i.test(x))).toBe(true)
        }
    })
    it('uses as much randomness as a guest handle, so seeded deals are unchanged', () => {
        const a = seeded('same'), b = seeded('same')
        computerName(a, [])
        randomHandle(b)
        expect(a()).toBe(b())
    })
})
