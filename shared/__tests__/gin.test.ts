import { describe, expect, it } from 'vitest'
import { gin, arrange, deadwood, showdown, isRun, isSet, total, MAX_TURNS, DAILY_MID, type Gin } from '../gin/engine'
import * as T from '../cards/table'
import { dailyTable, replayDaily, scoreOf, verifyDaily, seeded, DAILY_YOU, MAX_DAILY_MOVES } from '../cards/daily'

const c = (s: string) => `${s.slice(-1)}-${s.slice(0, -1)}-0`
const cards = (s: string) => (s ? s.split(' ').map(c) : [])
const rng = () => 0.5
function state(a: string, b: string, over: Partial<Gin> = {}): Gin {
    return { phase: 'draw', hands: [cards(a), cards(b)], stock: cards('2C 3C 4C 5C'), pile: cards('KD'), turn: 0, dealer: 1, passes: 0, taken: null, by: 1, last: null, end: null, turns: 5, ...over }
}

describe('gin melds', () => {
    it('knows sets and runs, with the Ace low', () => {
        expect(isSet(cards('7S 7H 7D'))).toBe(true)
        expect(isSet(cards('7S 7H'))).toBe(false)
        expect(isRun(cards('AS 2S 3S'))).toBe(true)
        expect(isRun(cards('QS KS AS'))).toBe(false)
        expect(isRun(cards('4S 5H 6S'))).toBe(false)
    })
    it('arranges for the least deadwood', () => {
        // 7S belongs to the run, not the set, so that 8S and 9S join it.
        const a = arrange(cards('7S 7H 7D 7C 8S 9S KD KH 2C AH'))
        expect(total(a.dead)).toBe(23)
        expect(deadwood(cards('AS 2S 3S 4S 5H 5D 5C JD QD KD'))).toBe(0)
    })
})

describe('gin scoring', () => {
    it('gives a knock the difference, after lay-offs', () => {
        // Knocker: three melds and 4 deadwood. The other lays 6S on the run and 9C on the set.
        const r = showdown([cards('3S 4S 5S 9S 9H 9D JC QC KC 4D'), cards('6S 7S 9C 2H 2D 2C KH QD 8H 3D')], 0)
        expect(r.laid.sort()).toEqual(cards('6S 7S 9C').sort())
        expect(total(r.dead[1]!)).toBe(31)
        expect([r.winner, r.points, r.gin, r.undercut]).toEqual([0, 27, false, false])
    })
    it('pays gin a bonus and allows no lay-offs', () => {
        const r = showdown([cards('3S 4S 5S 9S 9H 9D JC QC KC 10C'), cards('6S 7S 9C 2H 2D 2C KH QD 8H 3D')], 0)
        expect([r.gin, r.laid.length, r.points]).toEqual([true, 0, 6 + 7 + 9 + 10 + 10 + 8 + 3 + 25])
    })
    it('pays an undercut to the other player', () => {
        const r = showdown([cards('3S 4S 5S 9S 9H 9D JC QC KC 8D'), cards('AH 2H 3H 4C 5C 6C 8S 8H 8C 2D')], 0)
        expect([r.undercut, r.winner, r.points]).toEqual([true, 1, 8 - 2 + 25])
    })
})

describe('gin play', () => {
    it('offers the first card to each in turn, then the stock', () => {
        const s = gin.deal(2, 0, Math.random, -1)
        expect(s.hands.map(h => h.length)).toEqual([10, 10])
        expect([s.turn, s.dealer, s.stock.length, s.pile.length]).toEqual([0, 1, 31, 1])
        expect(gin.apply(s, 0, { kind: 'draw', from: 'stock' }, rng)).toBe(false)
        expect(gin.apply(s, 1, { kind: 'pass' }, rng)).toBe(false)
        expect(gin.apply(s, 0, { kind: 'pass' }, rng)).toBe(true)
        expect(gin.apply(s, 1, { kind: 'pass' }, rng)).toBe(true)
        expect(gin.view(s, 0).canPile).toBe(false)
        expect(gin.apply(s, 0, { kind: 'draw', from: 'discard' }, rng)).toBe(false)
        expect(gin.apply(s, 0, { kind: 'draw', from: 'stock' }, rng)).toBe(true)
    })
    it('will not take a discard straight back, or knock over ten', () => {
        const s = state('3S 4S 5S 9S 9H 9D 2D 4H 6C 8H', '6S 7S 9C 2H JD 10C KH QD 7H 3D')
        gin.apply(s, 0, { kind: 'draw', from: 'discard' }, rng)
        expect(gin.apply(s, 0, { kind: 'discard', card: c('KD') }, rng)).toBe(false)
        expect(gin.apply(s, 0, { kind: 'discard', card: c('8H'), knock: true }, rng)).toBe(false)
        expect(gin.apply(s, 0, { kind: 'discard', card: c('8H') }, rng)).toBe(true)
        expect([s.turn, s.phase]).toEqual([1, 'draw'])
    })
    it('voids the deal when two cards are left', () => {
        const s = state('3S 4S 5S 9S 9H 9D 2D 4H 6C 8H', '6S 7S 9C 2H JD 10C KH QD 7H 3D', { stock: cards('2C 3C 4C') })
        gin.apply(s, 0, { kind: 'draw', from: 'stock' }, rng)
        gin.apply(s, 0, { kind: 'discard', card: c('8H') }, rng)
        gin.resume(s, rng)
        expect(gin.outcome(s)!.points).toEqual([0, 0])
    })
    it('shows nothing of the other hand until someone knocks', () => {
        const s = gin.deal(2, 0, seeded('v'), -1)
        for (const seat of [0, 1, -1]) {
            const text = JSON.stringify(gin.view(s, seat))
            expect(s.hands.filter((_, i) => i !== seat).flat().some(x => text.includes(x))).toBe(false)
        }
    })
    it('refuses nonsense', () => {
        for (const bad of [null, {}, { kind: 'draw' }, { kind: 'draw', from: 'hand' }, { kind: 'discard', card: 7 }]) expect(gin.clean(bad)).toBeNull()
    })
    it('finishes many bot deals without losing a card, and scores add up', () => {
        const tally = { knock: 0, gin: 0, undercut: 0, void: 0, smart: 0, turns: 0 }
        for (let n = 0; n < 600; n++) {
            const r = seeded(`sim.${n}`)
            const s = gin.deal(2, n, r, -1)
            while (s.phase !== 'over') {
                if (s.phase === 'show') { gin.resume(s, r); continue }
                expect(gin.apply(s, s.turn, gin.bot(s, s.turn, s.turn === n % 2 ? 1 : 0, r), r)).toBe(true)
                expect(new Set([...s.hands.flat(), ...s.stock, ...s.pile]).size).toBe(52)
            }
            tally.turns = Math.max(tally.turns, s.turns)
            if (!s.end) tally.void++
            else {
                tally[s.end.gin ? 'gin' : s.end.undercut ? 'undercut' : 'knock']++
                if (s.end.winner === n % 2) tally.smart++
                expect(s.end.points).toBeGreaterThanOrEqual(0)
                expect(s.end.points).toBeLessThan(DAILY_MID)
            }
        }
        console.log(tally)
        expect(tally.turns).toBeLessThanOrEqual(MAX_TURNS + 1)
    }, 120_000)
})

describe('gin at the table', () => {
    it('checks a daily score by replaying it', () => {
        for (let d = 1; d <= 15; d++) {
            const day = `2027-03-${String(d).padStart(2, '0')}`
            const { table: t, rng: r, botRng } = dailyTable(gin, day, 0)
            const moves: unknown[] = []
            const pick = seeded(`p${d}`)
            let now = 0
            for (let i = 0; i < 2000 && t.status === 'playing'; i++) {
                const seat = t.order.indexOf(DAILY_YOU)
                if (t.resumeAt === null && gin.actors(t.round).includes(seat)) {
                    const m = gin.bot(t.round as Gin, seat, 0.9, pick)
                    expect(T.move(gin, t, DAILY_YOU, m, gin.key(t.round as Gin, seat), now, r)).toBe(true)
                    moves.push(m)
                } else { now = T.nextDue(t)!; T.tick(gin, t, now, r, botRng) }
            }
            expect(moves.length).toBeLessThanOrEqual(MAX_DAILY_MOVES)
            const score = verifyDaily(gin, day, moves)!
            expect(score).toEqual(scoreOf(t))
            expect(score.won ? score.points < DAILY_MID : score.points >= DAILY_MID).toBe(true)
            expect(replayDaily(gin, day, [{ kind: 'draw', from: 'stock' }, ...moves])).toBeNull()
        }
    }, 60_000)
})
