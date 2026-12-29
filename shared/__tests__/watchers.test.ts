import { describe, expect, it } from 'vitest'
import { GAMES } from '../cards/registry'
import { seeded } from '../cards/daily'

/** Someone at the table but not in the deal has seat -1. Their view must never fail. */
describe('watching a table', () => {
    it('works at every moment of every game', () => {
        for (const def of Object.values(GAMES) as any[]) {
            for (let p = def.seats.min; p <= def.seats.max; p++) for (let n = 0; n < 20; n++) {
                const r = seeded(`${def.id}.${p}.${n}`)
                const s = def.deal(p, n, r, -1)
                for (let i = 0; i < 3000 && !def.outcome(s); i++) {
                    expect(() => def.view(s, -1)).not.toThrow()
                    if (def.pause(s) !== null) { def.resume(s, r); continue }
                    const seat = def.actors(s)[0]!
                    expect(def.apply(s, seat, def.bot(s, seat, 0.8, r), r)).toBe(true)
                }
                expect(() => def.view(s, -1)).not.toThrow()
            }
        }
    }, 60_000)
})
