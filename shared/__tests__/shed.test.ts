import { describe, expect, it } from 'vitest'
import { shed, fits, legalCards, MAX_TURNS, type Shed } from '../shed/engine'
import * as T from '../cards/table'
import { dailyTable, replayDaily, scoreOf, verifyDaily, seeded, DAILY_YOU, MAX_DAILY_MOVES } from '../cards/daily'

const c = (s: string) => `${s.slice(-1)}-${s.slice(0, -1)}-0`
const cards = (s: string) => (s ? s.split(' ').map(c) : [])
const rng = () => 0.5
function state(hands: string[], over: Partial<Shed> = {}): Shed {
    return {
        phase: 'play', players: hands.length, hands: hands.map(cards), up: hands.map(() => []), down: hands.map(() => cards('3C')),
        stock: [], pile: [], by: [], turn: 0, ready: hands.map(() => true), show: null, burned: 0, out: [], turns: 0, first: 0, ...over,
    }
}
const play = (s: Shed, seat: number, list: string) => shed.apply(s, seat, { kind: 'play', cards: cards(list) }, rng)
const count = (s: Shed) => [...s.hands, ...s.up, ...s.down].flat().length + s.stock.length + s.pile.length + s.burned

describe('shed rules', () => {
    it('knows what goes on what', () => {
        expect(fits(c('5S'), [])).toBe(true)
        expect(fits(c('5S'), cards('9H'))).toBe(false)
        expect(fits(c('9S'), cards('9H'))).toBe(true)
        expect(fits(c('2S'), cards('AH'))).toBe(true)
        expect(fits(c('10S'), cards('AH'))).toBe(true)
        expect(fits(c('3S'), cards('2H'))).toBe(true)
        expect(fits(c('5S'), cards('7H'))).toBe(true)
        expect(fits(c('8S'), cards('7H'))).toBe(false)
        expect(fits(c('10S'), cards('7H'))).toBe(true)
    })
    it('deals three down, three up and three in hand', () => {
        for (let p = 2; p <= 5; p++) {
            const s = shed.deal(p, 0, Math.random, -1)
            expect([...s.down, ...s.up, ...s.hands].every(x => x.length === 3)).toBe(true)
            expect(count(s)).toBe(52)
        }
    })
    it('swaps before play, and the lowest card starts', () => {
        const s = state(['9S 9C KD', '8S JC QC'], { phase: 'swap', ready: [false, false], up: [cards('4D 10C AC'), cards('3S 6H 6D')] })
        expect(shed.actors(s)).toEqual([0, 1])
        expect(shed.apply(s, 0, { kind: 'ready', up: cards('10C AC AC') }, rng)).toBe(false)
        expect(shed.apply(s, 0, { kind: 'ready', up: cards('10C AC 7D') }, rng)).toBe(false)
        expect(shed.apply(s, 0, { kind: 'ready', up: cards('10C AC KD') }, rng)).toBe(true)
        expect(s.hands[0]!.sort()).toEqual(cards('4D 9S 9C').sort())
        shed.apply(s, 1, { kind: 'ready', up: cards('3S 6H 6D') }, rng)
        expect([s.phase, s.turn]).toEqual(['play', 0])
    })
    it('plays equal ranks together and draws back to three', () => {
        const s = state(['9S 9C KD', '8S JC QC'], { stock: cards('4H 5H 6H') })
        expect(play(s, 0, '9S KD')).toBe(false)
        expect(play(s, 0, '9S 9C')).toBe(true)
        expect(s.hands[0]).toEqual(cards('KD 4H 5H'))
        expect(s.turn).toBe(1)
        expect(legalCards(s, 1)).toEqual(cards('JC QC'))
    })
    it('burns with a ten or four of a kind, and that player goes again', () => {
        const s = state(['10S 5C', '8S JC'], { pile: cards('AH'), by: [1] })
        play(s, 0, '10S')
        expect([s.phase, s.show]).toEqual(['show', 'burn'])
        shed.resume(s, rng)
        expect([s.turn, s.pile.length, s.burned]).toEqual([0, 0, 2])
        const f = state(['6S 6C KD', '8S JC'], { pile: cards('6H 6D'), by: [1, 1] })
        play(f, 0, '6S 6C')
        expect(f.show).toBe('burn')
    })
    it('makes you pick up only when nothing fits', () => {
        const s = state(['4S 5C', '8S JC'], { pile: cards('9H'), by: [1] })
        expect(shed.apply(s, 0, { kind: 'take' }, rng)).toBe(true)
        expect(s.hands[0]).toHaveLength(3)
        expect(shed.apply(s, 1, { kind: 'take' }, rng)).toBe(false)
    })
    it('plays face up, then blind', () => {
        const s = state(['', '8S JC'], { up: [cards('9D'), []], down: [cards('4C'), cards('3H')], pile: cards('8H'), by: [1] })
        expect(legalCards(s, 0)).toEqual(cards('9D'))
        play(s, 0, '9D')
        play(s, 1, 'JC')
        expect(shed.apply(s, 0, { kind: 'flip', index: 1 }, rng)).toBe(false)
        expect(shed.apply(s, 0, { kind: 'flip', index: 0 }, rng)).toBe(true)
        expect(s.show).toBe('take')
        shed.resume(s, rng)
        expect(s.hands[0]).toEqual(cards('8H 9D JC 4C'))
        expect(s.turn).toBe(1)
    })
    it('ends when one player is left', () => {
        const s = state(['', '8S'], { down: [cards('AC'), cards('3H')] })
        shed.apply(s, 0, { kind: 'flip', index: 0 }, rng)
        expect(s.phase).toBe('over')
        const o = shed.outcome(s)!
        expect([o.loser, o.rank]).toEqual([1, [1, 2]])
    })
    it('refuses nonsense', () => {
        for (const bad of [null, {}, { kind: 'flip', index: 7 }, { kind: 'play', cards: [1] }, { kind: 'ready' }]) expect(shed.clean(bad)).toBeNull()
    })
    it('finishes thousands of bot deals without losing a card', () => {
        let capped = 0
        let most = 0
        for (let p = 2; p <= 5; p++) for (let n = 0; n < 500; n++) {
            const r = seeded(`sim.${p}.${n}`)
            const s = shed.deal(p, n, r, -1)
            const mine = Array(p).fill(0)
            for (let steps = 0; s.phase !== 'over' && steps < 3000; steps++) {
                if (s.phase === 'show') { shed.resume(s, r); continue }
                const seat = shed.actors(s)[0]!
                mine[seat]++
                expect(shed.apply(s, seat, shed.bot(s, seat, n % 2 ? 1 : 0.7, r), r)).toBe(true)
                expect(count(s)).toBe(52)
            }
            expect(s.phase).toBe('over')
            if (s.turns >= MAX_TURNS) capped++
            most = Math.max(most, ...mine)
        }
        console.log('deals that hit the cap', capped, 'of 2000; most decisions for one seat', most)
    }, 60_000)
})

describe('shed at the table', () => {
    it('checks a daily score by replaying it', () => {
        for (let d = 1; d <= 25; d++) {
            const day = `2027-03-${String(d).padStart(2, '0')}`
            const { table: t, rng: r, botRng } = dailyTable(shed, day, 0)
            const moves: unknown[] = []
            const pick = seeded(`p${d}`)
            let now = 0
            for (let i = 0; i < 4000 && t.status === 'playing'; i++) {
                const seat = t.order.indexOf(DAILY_YOU)
                if (t.resumeAt === null && shed.actors(t.round).includes(seat)) {
                    const m = shed.bot(t.round as Shed, seat, 0.9, pick)
                    expect(T.move(shed, t, DAILY_YOU, m, shed.key(t.round as Shed, seat), now, r)).toBe(true)
                    moves.push(m)
                } else { now = T.nextDue(t)!; T.tick(shed, t, now, r, botRng) }
            }
            expect(moves.length).toBeLessThanOrEqual(MAX_DAILY_MOVES)
            expect(verifyDaily(shed, day, moves)).toEqual(scoreOf(t))
            expect(replayDaily(shed, day, [{ kind: 'take' }, ...moves])).toBeNull()
        }
    })
    it('plays on when nobody touches it', () => {
        const t = T.newTable('A', 'private', 'x')
        T.join(shed, t, 'x', 'X', 0, Math.random); T.join(shed, t, 'y', 'Y', 0, Math.random); T.start(shed, t, 'x', 0, Math.random)
        let now = 0
        for (let i = 0; i < 4000 && t.status === 'playing'; i++) { now = T.nextDue(t)!; T.tick(shed, t, now, Math.random) }
        // Two missed turns each and bots hold both seats; with nobody left, the table waits.
        expect(t.seats.every(x => x.bot)).toBe(true)
        expect(T.nextDue(t)).toBeNull()
    })
})
