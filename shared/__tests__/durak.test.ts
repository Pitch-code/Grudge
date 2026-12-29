import { describe, expect, it } from 'vitest'
import { beats, deck36, durak, legalCards, HAND, type Durak } from '../durak/engine'
import * as T from '../cards/table'
import { dailyTable, replayDaily, scoreOf, verifyDaily, seeded, DAILY_YOU, MAX_DAILY_MOVES } from '../cards/daily'
import { suitOf } from '../cards/deck'

const c = (s: string) => { const [suit, rank] = [s.slice(-1), s.slice(0, -1)]; return `${suit}-${rank}-0` }
const cards = (s: string) => (s ? s.split(' ').map(c) : [])
function state(hands: string[], over: Partial<Durak> = {}): Durak {
    return {
        phase: 'attack', players: hands.length, hands: hands.map(cards), stock: [], trump: 'H', table: [], attacker: 0, defender: 1,
        adder: 0, taking: false, done: Array(hands.length).fill(false), limit: 6, bout: 0, discarded: 0, out: [], ...over,
    }
}
const play = (s: Durak, seat: number, card: string) => durak.apply(s, seat, { kind: 'play', card: c(card) }, Math.random)
const all = (s: Durak) => [...s.hands.flat(), ...s.stock, ...s.table.flatMap(p => (p.d ? [p.a, p.d] : [p.a]))]

describe('durak rules', () => {
    it('beats by a higher card of the suit, or a trump', () => {
        expect(beats(c('9S'), c('7S'), 'H')).toBe(true)
        expect(beats(c('7S'), c('9S'), 'H')).toBe(false)
        expect(beats(c('AC'), c('7S'), 'H')).toBe(false)
        expect(beats(c('6H'), c('AS'), 'H')).toBe(true)
        expect(beats(c('AS'), c('6H'), 'H')).toBe(false)
        expect(beats(c('7H'), c('6H'), 'H')).toBe(true)
    })
    it('deals six each from 36, and the lowest trump starts', () => {
        for (let p = 2; p <= 6; p++) for (let n = 0; n < 40; n++) {
            const s = durak.deal(p, 0, seeded(`${p}.${n}`), -1)
            expect(s.hands.every(h => h.length === HAND)).toBe(true)
            expect(new Set(all(s)).size).toBe(36)
            expect(s.defender).toBe((s.attacker + 1) % p)
            const trumps = s.hands.map(h => Math.min(99, ...h.filter(x => suitOf(x) === s.trump).map(x => deck36().indexOf(x) % 9)))
            expect(trumps[s.attacker]).toBe(Math.min(...trumps) === 99 ? trumps[0] : Math.min(...trumps))
        }
    })
    it('attacks the last durak', () => {
        expect(durak.deal(4, 1, Math.random, 2).defender).toBe(2)
        expect(durak.deal(4, 1, Math.random, 0).attacker).toBe(3)
    })
    it('lets others add only ranks on the table, then passes the attack to a successful defender', () => {
        const s = state(['7S 9C KD', '9S JC QC', '7D 6C AC'])
        expect(play(s, 1, '9S')).toBe(false)
        play(s, 0, '7S')
        expect(legalCards(s, 1)).toEqual(cards('9S'))
        play(s, 1, '9S')
        expect([s.phase, s.adder]).toEqual(['more', 0])
        expect(legalCards(s, 0)).toEqual(cards('9C'))
        durak.apply(s, 0, { kind: 'done' }, Math.random)
        expect([s.phase, s.adder]).toEqual(['more', 2])
        expect(legalCards(s, 2)).toEqual(cards('7D'))
        play(s, 2, '7D')
        expect(s.phase).toBe('defend')
        durak.apply(s, 1, { kind: 'take' }, Math.random)
        // Seat 0 may still pile its nine on the taker.
        expect([s.phase, s.adder]).toEqual(['more', 0])
        durak.apply(s, 0, { kind: 'done' }, Math.random)
        expect([s.phase, s.taking]).toEqual(['show', true])
        durak.resume(s, Math.random)
        expect(s.hands[1]!.sort()).toEqual(cards('7S 9S 7D JC QC').sort())
        // The taker misses the turn.
        expect([s.attacker, s.defender]).toEqual([2, 0])
    })
    it('never takes more attack cards than the defender began with', () => {
        const s = state(['7S 7C 7D', '9S 10C'])
        play(s, 0, '7S')
        durak.apply(s, 1, { kind: 'take' }, Math.random)
        play(s, 0, '7C')
        expect(s.phase).toBe('show')
        expect(s.table).toHaveLength(2)
    })
    it('draws attacker first and defender last, trump card at the very end', () => {
        const s = state(['7S 8C', '9S 10C'], { stock: cards('6D 7D 8D 9D 10D JD QD KD AD 6H') })
        play(s, 0, '7S'); play(s, 1, '9S')
        expect(s.phase).toBe('show')
        durak.resume(s, Math.random)
        expect(s.hands[0]).toEqual(cards('8C 6D 7D 8D 9D 10D'))
        expect(s.hands[1]).toEqual(cards('10C JD QD KD AD 6H'))
        expect([s.attacker, s.defender]).toEqual([1, 0])
    })
    it('names the last holder the durak, and gives places', () => {
        const s = state(['7S', '9S 8C', '9C'])
        play(s, 0, '7S'); play(s, 1, '9S')
        expect(s.phase).toBe('more')
        play(s, 2, '9C')
        durak.apply(s, 1, { kind: 'take' }, Math.random)
        durak.resume(s, Math.random)
        const o = durak.outcome(s)!
        expect(o.loser).toBe(1)
        expect(o.rank).toEqual([1, 3, 2])
        expect(o.points).toEqual([0, 1, 0])
    })
    it('is a draw when the last cards go together', () => {
        const s = state(['7S', '9S'])
        play(s, 0, '7S'); play(s, 1, '9S')
        durak.resume(s, Math.random)
        expect(durak.outcome(s)!.winners).toEqual([0, 1])
        expect(durak.outcome(s)!.loser).toBeUndefined()
    })
    it('refuses nonsense', () => {
        expect(durak.clean({ kind: 'play', card: 5 })).toBeNull()
        expect(durak.clean(null)).toBeNull()
        const s = state(['7S 8C', '9S 10C'])
        expect(durak.apply(s, 0, { kind: 'take' }, Math.random)).toBe(false)
        expect(durak.apply(s, 0, { kind: 'done' }, Math.random)).toBe(false)
        expect(play(s, 0, 'AS')).toBe(false)
    })
    it('finishes thousands of bot deals without losing a card', () => {
        for (let p = 2; p <= 6; p++) for (let n = 0; n < 500; n++) {
            const rng = seeded(`sim.${p}.${n}`)
            const s = durak.deal(p, 0, rng, -1)
            let steps = 0
            while (s.phase !== 'over' && steps++ < 2000) {
                if (s.phase === 'show') { durak.resume(s, rng); continue }
                const seat = durak.actors(s)[0]!
                expect(durak.apply(s, seat, durak.bot(s, seat, n % 2 ? 1 : 0.5, rng), rng)).toBe(true)
                expect(all(s).length + s.discarded).toBe(36)
            }
            expect(s.phase).toBe('over')
            expect(s.hands.filter(h => h.length).length).toBeLessThanOrEqual(1)
            expect(new Set(durak.outcome(s)!.rank).size).toBeGreaterThan(0)
        }
    }, 60_000)
})

describe('durak at the table', () => {
    function run(t: T.Table, rng: () => number, until: () => boolean) {
        let now = 0
        for (let i = 0; i < 5000 && !until(); i++) { now = T.nextDue(t) ?? now; if (!T.tick(durak, t, now, rng)) break }
    }
    it('fills a lone table to four, but deals a pair as two', () => {
        const a = T.newTable('A', 'private', 'x'); T.join(durak, a, 'x', 'X', 0, Math.random); T.start(durak, a, 'x', 0, Math.random)
        expect(a.seats).toHaveLength(4)
        const b = T.newTable('B', 'private', 'x'); T.join(durak, b, 'x', 'X', 0, Math.random); T.join(durak, b, 'y', 'Y', 0, Math.random); T.start(durak, b, 'x', 0, Math.random)
        expect(b.seats).toHaveLength(2)
    })
    it('plays a whole match to three strikes', () => {
        const rng = seeded('match')
        const t = T.newTable('S', 'private', 'x', 'match'); T.join(durak, t, 'x', 'X', 0, rng); t.kind = 'solo'
        for (let i = 0; i < 60 && !t.result?.match; i++) {
            expect(T.start(durak, t, 'x', 0, rng)).toBe(true)
            let now = 0
            for (let k = 0; k < 3000 && t.status === 'playing'; k++) {
                const seat = t.order.indexOf('x')
                if (durak.actors(t.round).includes(seat)) T.move(durak, t, 'x', durak.bot(t.round as Durak, seat, 1, rng), durak.key(t.round as Durak, seat), now, rng)
                else { now = T.nextDue(t)!; T.tick(durak, t, now, rng) }
            }
            expect(t.status).toBe('result')
        }
        expect(Math.max(...t.seats.map(s => s.score))).toBe(3)
        run(t, rng, () => false)
    })
    it('checks a daily score by replaying it', () => {
        for (let d = 1; d <= 25; d++) {
            const day = `2027-02-${String(d).padStart(2, '0')}`
            const { table: t, rng, botRng } = dailyTable(durak, day, 0)
            const moves: unknown[] = []
            const pick = seeded(`p${d}`)
            let now = 0
            for (let i = 0; i < 3000 && t.status === 'playing'; i++) {
                const seat = t.order.indexOf(DAILY_YOU)
                if (t.resumeAt === null && durak.actors(t.round).includes(seat)) {
                    const m = durak.bot(t.round as Durak, seat, 0.9, pick)
                    expect(T.move(durak, t, DAILY_YOU, m, durak.key(t.round as Durak, seat), now, rng)).toBe(true)
                    moves.push(m)
                } else { now = T.nextDue(t)!; T.tick(durak, t, now, rng, botRng) }
            }
            const score = scoreOf(t)!
            expect(score.points).toBeGreaterThanOrEqual(1)
            expect(moves.length).toBeLessThanOrEqual(MAX_DAILY_MOVES)
            expect(verifyDaily(durak, day, moves)).toEqual(score)
            expect(replayDaily(durak, day, [{ kind: 'play', card: 'S-9-9' }, ...moves])).toBeNull()
        }
    })
})
