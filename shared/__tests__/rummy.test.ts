import { describe, expect, it } from 'vitest'
import { apply, bot, canUse, deal, fits, matchOver, meldKind, meldsIn, outcome, rummy, runOrder, takeable, type Meld, type Rummy } from '../rummy/engine'
import { makeDeck } from '../cards/deck'
import { dailyTable, seeded, verifyDaily, replayDaily, DAILY_YOU } from '../cards/daily'
import * as T from '../cards/table'

const c = (s: string) => `${s[0]}-${s.slice(1)}-0`
const cards = (s: string) => s.split(' ').filter(Boolean).map(c)

/** A table set by hand. */
function at(hands: string[], extra: Partial<Rummy> = {}): Rummy {
    return { ...deal(hands.length, 0, seeded('x')), hands: hands.map(cards), stock: cards('C2 C3 C4'), pile: cards('D9'), turn: 0, ...extra }
}
const set = (s: string, seat = 0): Meld => ({ kind: 'set', cards: cards(s), by: cards(s).map(() => seat), pts: cards(s).map(() => 5) })
const run = (s: string, seat = 0): Meld => ({ ...set(s, seat), kind: 'run' })

describe('500 Rummy melds', () => {
    it('knows sets and runs, with the Ace at either end but never in the middle', () => {
        expect(meldKind(cards('S7 H7 D7'))).toBe('set')
        expect(meldKind(cards('S3 SA S2'))).toBe('run')
        expect(meldKind(cards('SQ SA SK'))).toBe('run')
        expect(meldKind(cards('SK SA S2'))).toBeNull()
        expect(meldKind(cards('S4 S5 H6'))).toBeNull()
        expect(meldKind(cards('S4 S4 S4'))).toBeNull()
        expect(runOrder(cards('SA SK SQ'))).toEqual(cards('SQ SK SA'))
    })
    it('lays off only where a card fits', () => {
        expect(fits(set('S7 H7 D7'), c('C7'))).toBe(true)
        expect(fits(run('S4 S5 S6'), c('S3'))).toBe(true)
        expect(fits(run('S4 S5 S6'), c('S8'))).toBe(false)
        expect(fits(run('SA S2 S3'), c('SK'))).toBe(false)
        expect(fits(run('SJ SQ SK'), c('SA'))).toBe(true)
    })
    it('finds every meld in a hand', () => {
        expect(meldsIn(cards('SQ SK SA S2 S3')).map(m => m.join()).sort()).toEqual(
            [cards('SA S2 S3').join(), cards('SQ SK SA').join()].sort())
    })
})

describe('500 Rummy turns', () => {
    it('deals thirteen to two and seven to three or four', () => {
        for (const [n, size] of [[2, 13], [3, 7], [4, 7]]) {
            const s = deal(n!, 0, seeded('d'))
            expect(s.hands.map(h => h.length)).toEqual(Array(n).fill(size))
            expect(s.pile.length).toBe(1)
            expect(s.stock.length).toBe(52 - n! * size! - 1)
            expect(s.turn).toBe(0)
        }
    })
    it('lets you take deep from the discards only to use the deepest card', () => {
        const s = at(['S5 S6 H9', 'D2'], { pile: cards('S7 HK D4') })
        expect(takeable(s, 0)).toEqual(cards('S7'))
        expect(apply(s, 0, { kind: 'take', card: c('D4') })).toBe(false)
        expect(apply(s, 0, { kind: 'take', card: c('S7') })).toBe(true)
        expect(s.hands[0]!.length).toBe(6)
        expect(s.pile).toEqual([])
        // Nothing else until the 7 is down.
        expect(apply(s, 0, { kind: 'discard', card: c('HK') })).toBe(false)
        expect(apply(s, 0, { kind: 'meld', cards: cards('S5 S6 S7') })).toBe(true)
        expect(s.must).toBeNull()
        expect(apply(s, 0, { kind: 'discard', card: c('HK') })).toBe(true)
        expect(s.turn).toBe(1)
    })
    it('scores a laid-off card for whoever laid it', () => {
        const s = at(['CK H2', 'D2'], { phase: 'play', melds: [set('SK HK DK', 1)] })
        expect(apply(s, 0, { kind: 'layoff', card: c('CK'), meld: 0 })).toBe(true)
        expect(rummy.view(s, 0).down).toEqual([10, 15])
    })
    it('counts an Ace as 1 under a two and 15 over a King', () => {
        const low = at(['SA S2 S3 H5', 'D2'], { phase: 'play' })
        apply(low, 0, { kind: 'meld', cards: cards('SA S2 S3') })
        expect(rummy.view(low, 0).down[0]).toBe(6)
        const high = at(['SQ SK SA H5', 'D2'], { phase: 'play' })
        apply(high, 0, { kind: 'meld', cards: cards('SQ SK SA') })
        expect(rummy.view(high, 0).down[0]).toBe(35)
    })
    it('ends when a hand is empty and takes away what others still hold', () => {
        const s = at(['S7 H7 D7 C9', 'HA DK'], { phase: 'play' })
        apply(s, 0, { kind: 'meld', cards: cards('S7 H7 D7') })
        apply(s, 0, { kind: 'discard', card: c('C9') })
        expect(s.phase).toBe('show')
        rummy.resume(s, seeded('r'))
        expect(outcome(s)).toMatchObject({ points: [21, -25], winners: [0] })
    })
    it('allows ending only when the draw pile is used up', () => {
        const s = at(['S2 H9', 'D2'])
        expect(apply(s, 0, { kind: 'end' })).toBe(false)
        s.stock = []
        expect(apply(s, 0, { kind: 'draw' })).toBe(false)
        expect(apply(s, 0, { kind: 'end' })).toBe(true)
        expect(s.end!.out).toBeNull()
    })
    it('refuses moves out of turn and cards that are not held', () => {
        const s = at(['S2 H9', 'D2'], { phase: 'play' })
        expect(apply(s, 1, { kind: 'discard', card: c('D2') })).toBe(false)
        expect(apply(s, 0, { kind: 'discard', card: c('D2') })).toBe(false)
        expect(apply(s, 0, { kind: 'meld', cards: cards('S3 S4 S5') })).toBe(false)
        expect(apply(s, 0, { kind: 'layoff', card: c('H9'), meld: 0 })).toBe(false)
    })
    it('matches to 500 with a clear leader', () => {
        expect(matchOver([505, 505])).toBeNull()
        expect(matchOver([495, 100])).toBeNull()
        expect(matchOver([510, 500])).toEqual([0])
    })
})

describe('500 Rummy computer players', () => {
    it('always makes legal moves and finishes, keeping all 52 cards in one place', () => {
        let out = 0
        let takes = 0
        for (let g = 0; g < 600; g++) {
            const rng = seeded('g' + g)
            const s = deal(2 + (g % 3), g, rng)
            let moves = 0
            while (s.phase === 'draw' || s.phase === 'play') {
                const m = bot(s, s.turn, 0.9, rng)
                if (m.kind === 'take') { takes++; expect(canUse(m.card, [...s.hands[s.turn]!, ...s.pile.slice(s.pile.indexOf(m.card))], s.melds)).toBe(true) }
                expect(apply(s, s.turn, m), JSON.stringify(m)).toBe(true)
                expect(++moves).toBeLessThan(400)
            }
            const all = [...s.stock, ...s.pile, ...s.hands.flat(), ...s.melds.flatMap(x => x.cards)]
            expect(all.sort()).toEqual(makeDeck().sort())
            if (s.end!.out !== null) out++
        }
        expect(takes).toBeGreaterThan(100)
        expect(out).toBeGreaterThan(100)
    }, 60_000)
    it('replays and checks a daily deal', () => {
        const day = '2026-12-29'
        const run = dailyTable(rummy, day, 0)
        const { table, rng, botRng } = run
        const moves: unknown[] = []
        for (let i = 0; i < 3000 && table.status === 'playing'; i++) {
            const seat = table.order.indexOf(DAILY_YOU)
            if (table.resumeAt === null && rummy.actors(table.round as Rummy).includes(seat)) {
                const m = bot(table.round as Rummy, seat, 0.9, seeded('me' + i))
                expect(T.move(rummy, table, DAILY_YOU, m, rummy.key(table.round as Rummy, seat), 0, rng)).toBe(true)
                moves.push(m)
            } else T.tick(rummy, table, T.nextDue(table) ?? 0, rng, botRng)
        }
        expect(table.status).toBe('result')
        expect(verifyDaily(rummy, day, moves)).not.toBeNull()
        expect(replayDaily(rummy, day, [{ kind: 'end' }])).toBeNull()
    })
})
