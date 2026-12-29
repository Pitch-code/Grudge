import { COMPUTER_NAMES } from '../handles'
import { describe, expect, it } from 'vitest'
import { hearts, legalCards, pointsOf, toPass, QUEEN, TWO, type Hearts } from '../hearts/engine'
import { makeDeck } from '../cards/deck'
import * as T from '../cards/table'
import { dailyTable, replayDaily, seeded, verifyDaily, DAILY_YOU } from '../cards/daily'

const C = (c: string) => c.split(' ').map(x => `${x[0]}-${x.slice(1)}-0`)
const rigged = (hands: string[], over: Partial<Hearts> = {}): Hearts => ({
    phase: 'play', hands: hands.map(C), passDir: 3, passed: [null, null, null, null], received: [[], [], [], []],
    turn: 0, trick: [], taker: null, trickNo: 1, broken: false, taken: [0, 0, 0, 0], ...over,
})
const play = (s: Hearts, seat: number, card: string) => hearts.apply(s, seat, { kind: 'play', card: C(card)[0]! }, Math.random)

/** Bots play a round out. */
function playOut(s: Hearts, rng: () => number, skill = 0.8): void {
    for (let i = 0; i < 200 && s.phase !== 'over'; i++) {
        if (s.phase === 'trick') { hearts.resume(s, rng); continue }
        const seat = hearts.actors(s)[0]!
        expect(hearts.apply(s, seat, hearts.bot(s, seat, skill, rng), rng)).toBe(true)
    }
    expect(s.phase).toBe('over')
}

describe('hearts rules', () => {
    it('deals 13 distinct cards to each', () => {
        const s = hearts.deal(4, 0, seeded('a'))
        expect(s.hands.map(h => h.length)).toEqual([13, 13, 13, 13])
        expect(new Set(s.hands.flat()).size).toBe(52)
        expect(s.phase).toBe('pass')
    })

    it.each([[0, 1], [1, 3], [2, 2]])('round %i passes %i seats on', (round, step) => {
        const s = hearts.deal(4, round, seeded('b'))
        const given = s.hands.map(h => h.slice(0, 3))
        given.forEach((cards, i) => expect(hearts.apply(s, i, { kind: 'give', cards }, Math.random)).toBe(true))
        given.forEach((cards, i) => cards.forEach(c => expect(s.hands[(i + step) % 4]).toContain(c)))
        expect(s.hands.map(h => h.length)).toEqual([13, 13, 13, 13])
        expect(s.hands[s.turn]).toContain(TWO)
    })

    it('has no pass every fourth round', () => {
        expect(hearts.deal(4, 3, seeded('c')).phase).toBe('play')
        expect(hearts.deal(4, 7, seeded('c')).phase).toBe('play')
    })

    it('refuses a bad pass', () => {
        const s = hearts.deal(4, 0, seeded('d'))
        const h = s.hands[0]!
        for (const cards of [h.slice(0, 2), h.slice(0, 4), [h[0]!, h[0]!, h[1]!], [...h.slice(0, 2), s.hands[1]![0]!]]) {
            expect(hearts.apply(s, 0, { kind: 'give', cards }, Math.random)).toBe(false)
        }
        hearts.apply(s, 0, { kind: 'give', cards: h.slice(0, 3) }, Math.random)
        expect(hearts.apply(s, 0, { kind: 'give', cards: h.slice(3, 6) }, Math.random)).toBe(false)
    })

    it('opens with the two of clubs', () => {
        const s = hearts.deal(4, 3, seeded('e'))
        expect(legalCards(s, s.turn)).toEqual([TWO])
    })

    it('makes you follow suit', () => {
        const s = rigged(['C5', 'C9 D2 H3', 'S2', 'S3'])
        play(s, 0, 'C5')
        expect(legalCards(s, 1)).toEqual(C('C9'))
        expect(play(s, 1, 'D2')).toBe(false)
    })

    it('keeps points off the first trick unless there is nothing else', () => {
        const s = rigged(['C2', 'H5 SQ D4', 'H6 SQ', 'S3'], { trickNo: 0 })
        play(s, 0, 'C2')
        expect(legalCards(s, 1)).toEqual(C('D4'))
        play(s, 1, 'D4')
        expect(legalCards(s, 2)).toEqual(C('H6 SQ'))
    })

    it('holds back heart leads until one is broken', () => {
        const s = rigged(['H5 D4', 'H6', 'H7', 'H8'])
        expect(legalCards(s, 0)).toEqual(C('D4'))
        s.broken = true
        expect(legalCards(s, 0)).toEqual(C('H5 D4'))
        expect(legalCards(rigged(['H5 H9', '', '', '']), 0)).toEqual(C('H5 H9'))
    })

    it('gives the trick to the highest card of the suit led', () => {
        const s = rigged(['C5 D2', 'CK D3', 'SQ D4', 'HA D5'])
        play(s, 0, 'C5'); play(s, 1, 'CK'); play(s, 2, 'SQ'); play(s, 3, 'HA')
        expect(s.taker).toBe(1)
        expect(s.broken).toBe(true)
        hearts.resume(s, Math.random)
        expect(s.taken).toEqual([0, 14, 0, 0])
        expect(s.turn).toBe(1)
    })

    it('scores shooting the moon', () => {
        const s = rigged(['', '', '', ''], { phase: 'over', taken: [0, 26, 0, 0] })
        expect(hearts.outcome(s)).toMatchObject({ points: [26, 0, 26, 26], winners: [1] })
    })

    it('ends a match at 100 only with a single leader', () => {
        expect(hearts.matchOver([99, 3, 4, 5])).toBeNull()
        expect(hearts.matchOver([100, 30, 40, 50])).toEqual([1])
        expect(hearts.matchOver([100, 30, 30, 50])).toBeNull()
    })

    it('bots always move legally and every round adds up', () => {
        const rng = seeded('sim')
        for (let i = 0; i < 600; i++) {
            const s = hearts.deal(4, i, rng)
            playOut(s, rng, i % 3 === 0 ? 0 : 0.8)
            const total = s.taken.reduce((a, b) => a + b, 0)
            expect(total).toBe(26)
        }
    }, 30_000)

    it('a bot passes three different cards it holds', () => {
        const hand = C('S2 SQ C3 C4 C5 C6 D2 D3 D4 D5 H2 H3 HA')
        const out = toPass(hand)
        expect(new Set(out).size).toBe(3)
        expect(out).toContain(QUEEN)
        expect(out.every(c => hand.includes(c))).toBe(true)
        expect(makeDeck().reduce((n, c) => n + pointsOf(c), 0)).toBe(26)
    })
})

describe('the hearts table', () => {
    const rng = seeded('table')
    const run = (t: T.Table, until: () => boolean) => {
        for (let i = 0; i < 20000 && !until(); i++) {
            const due = T.nextDue(t)
            if (due === null) break
            T.tick(hearts, t, due, rng)
        }
    }

    it('fills empty seats with labelled bots and never shows another hand', () => {
        const t = T.newTable('AAAA', 'private', 'a')
        T.join(hearts, t, 'a', 'A', 0, rng)
        T.join(hearts, t, 'b', 'B', 0, rng)
        expect(T.start(hearts, t, 'b', 0, rng)).toBe(false)
        expect(T.start(hearts, t, 'a', 0, rng)).toBe(true)
        expect(t.seats).toHaveLength(4)
        expect(t.seats.filter(s => s.bot).every(s => COMPUTER_NAMES.includes(s.name))).toBe(true)
        const seen = JSON.stringify(T.viewFor(hearts, t, 'a', 0))
        for (const c of (t.round as Hearts).hands[1]!) expect(seen).not.toContain(`"${c}"`)
        expect(T.join(hearts, t, 'c', 'C', 0, rng)).toBe('ok')
        expect(t.seats.filter(s => s.bot)).toHaveLength(1)
    })

    it('one player passing does not restart the clock for the other', () => {
        const t = T.newTable('AAAA', 'private', 'a')
        T.join(hearts, t, 'a', 'A', 0, rng)
        T.join(hearts, t, 'b', 'B', 0, rng)
        T.start(hearts, t, 'a', 0, rng)
        const key = T.viewFor(hearts, t, 'a', 0).key
        T.move(hearts, t, 'a', { kind: 'give', cards: (t.round as Hearts).hands[0]!.slice(0, 3) }, key, 5000, rng)
        expect(t.turnAt).toBe(T.TURN_MS)
    })

    it('hands a seat to a bot after two missed turns, then waits for people', () => {
        const t = T.newTable('AAAA', 'private', 'a', 'match')
        T.join(hearts, t, 'a', 'A', 0, rng)
        T.join(hearts, t, 'b', 'B', 0, rng)
        T.start(hearts, t, 'a', 0, rng)
        run(t, () => false)
        expect(t.seats.every(s => s.bot)).toBe(true)
        expect(T.nextDue(t)).toBeNull()
    })

    it('one person who stays can finish a round after the other walks away', () => {
        const t = T.newTable('AAAA', 'private', 'a')
        T.join(hearts, t, 'a', 'A', 0, rng)
        T.join(hearts, t, 'b', 'B', 0, rng)
        T.start(hearts, t, 'a', 0, rng)
        let now = 0
        for (let i = 0; i < 2000 && t.status === 'playing'; i++) {
            const me = t.order.indexOf('a')
            const s = t.round as Hearts
            if (t.resumeAt === null && hearts.actors(s).includes(me)) {
                expect(T.move(hearts, t, 'a', hearts.bot(s, me, 0.8, rng), hearts.key(s, me), now, rng)).toBe(true)
            } else T.tick(hearts, t, (now = T.nextDue(t)!), rng)
        }
        expect(t.status).toBe('result')
        expect(t.seats.filter(x => !x.bot).map(x => x.id)).toEqual(['a'])
    })

    it('a solo match reaches 100', () => {
        const t = T.newTable('SOLO', 'private', 'a', 'match')
        T.join(hearts, t, 'a', 'A', 0, rng)
        t.kind = 'solo'
        T.start(hearts, t, 'a', 0, rng)
        for (let i = 0; i < 20000 && !t.result?.match; i++) {
            if (t.status === 'result') T.start(hearts, t, 'a', 0, rng)
            const me = t.order.indexOf('a')
            if (hearts.actors(t.round as Hearts).includes(me) && t.resumeAt === null) {
                T.move(hearts, t, 'a', hearts.bot(t.round as Hearts, me, 0.8, rng), hearts.key(t.round as Hearts, me), 0, rng)
            } else T.tick(hearts, t, T.nextDue(t)!, rng)
        }
        expect(t.result?.match).toHaveLength(1)
        expect(Math.max(...t.seats.map(s => s.score))).toBeGreaterThanOrEqual(100)
    })
})

describe("today's hearts deal", () => {
    it('is the same for everyone, and a replay gives the same score', () => {
        for (let d = 1; d <= 20; d++) {
            const day = `2026-11-${String(d).padStart(2, '0')}`
            const { table, rng, botRng } = dailyTable(hearts, day, 0)
            expect((dailyTable(hearts, day, 999).table.round as Hearts).hands).toEqual((table.round as Hearts).hands)
            const moves: unknown[] = []
            const me = table.order.indexOf(DAILY_YOU)
            let now = 0
            while (table.status === 'playing') {
                const s = table.round as Hearts
                if (table.resumeAt === null && hearts.actors(s).includes(me)) {
                    const m = hearts.bot(s, me, 1, seeded(`x${moves.length}`))
                    expect(T.move(hearts, table, DAILY_YOU, m, hearts.key(s, me), now, rng)).toBe(true)
                    moves.push(m)
                } else T.tick(hearts, table, (now = T.nextDue(table)!), rng, botRng)
            }
            const score = verifyDaily(hearts, day, moves)
            expect(score).toEqual({ won: table.result!.winners.includes(DAILY_YOU), points: table.result!.points[DAILY_YOU] })
            expect(verifyDaily(hearts, day, moves.slice(0, -2))).toBeNull()
            expect(replayDaily(hearts, day, [{ kind: 'play', card: 'S-A-9' }])).toBeNull()
        }
    })
})
