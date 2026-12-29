import { COMPUTER_NAMES } from '../handles'
import { describe, expect, it } from 'vitest'
import { applyMove, deal, drawable, fits, handPoints, mayDraw, mayPass, newDeck, playable, points, rankOf, roundPoints, topOf, type Mode, type Round } from '../eights/engine'
import { bestSuit, chooseMove } from '../eights/bot'
import * as T from '../eights/table'
import { DAILY_YOU, betterDaily, dailyTable, replayDaily, scoreOf, verifyDaily } from '../eights/daily'
import type { Move } from '../eights/engine'

function seeded(seed: number) {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}
const rng = seeded(1)
const round = (o: Partial<Round> & { hands: string[][] }): Round => ({
    mode: 'classic', players: o.hands.map((hand, i) => ({ id: `p${i}`, hand })), turn: 0, dir: 1,
    stock: ['S-3-0', 'S-4-0', 'S-5-0'], discard: ['H-7-0'], suit: 'H', pending: 0, drawn: 0, passes: 0, reshuffles: 0,
    over: false, winners: [], blocked: false, last: null, ...o,
})
const cardsIn = (r: Round) => [...r.stock, ...r.discard, ...r.players.flatMap(p => p.hand)]

describe('dealing', () => {
    it('gives 7 cards to two players and 5 to more, and never opens on an eight', () => {
        for (let s = 0; s < 400; s++) for (const n of [2, 3, 4, 5, 6]) {
            const r = deal(Array.from({ length: n }, (_, i) => `p${i}`), 'classic', 0, seeded(s))
            expect(r.players.every(p => p.hand.length === (n === 2 ? 7 : 5))).toBe(true)
            expect(rankOf(topOf(r))).not.toBe('8')
            expect(new Set(cardsIn(r)).size).toBe(n > 5 ? 104 : 52)
        }
    })
})

describe('classic rules', () => {
    it('matches suit or rank, and an eight goes on anything', () => {
        expect(fits('H-2-0', 'H-7-0', 'H', 0)).toBe(true)
        expect(fits('S-7-0', 'H-7-0', 'H', 0)).toBe(true)
        expect(fits('S-8-0', 'H-7-0', 'H', 0)).toBe(true)
        expect(fits('S-9-0', 'H-7-0', 'H', 0)).toBe(false)
        // After an eight only the named suit counts, not the eight's own.
        expect(fits('S-9-0', 'S-8-0', 'D', 0)).toBe(false)
        expect(fits('D-9-0', 'S-8-0', 'D', 0)).toBe(true)
    })
    it('an eight must name a suit, except as the last card', () => {
        const r = round({ hands: [['S-8-0', 'C-3-0'], ['C-4-0']] })
        expect(applyMove(r, 'p0', { kind: 'play', card: 'S-8-0' }, rng)).toBe(false)
        expect(r.players[0]!.hand).toHaveLength(2)
        expect(applyMove(r, 'p0', { kind: 'play', card: 'S-8-0', suit: 'C' }, rng)).toBe(true)
        expect(r.suit).toBe('C')
        const out = round({ hands: [['S-8-0'], ['C-4-0']] })
        expect(applyMove(out, 'p0', { kind: 'play', card: 'S-8-0' }, rng)).toBe(true)
        expect(out.winners).toEqual(['p0'])
    })
    it('refuses cards you do not hold, wrong cards and other people\'s turns', () => {
        const r = round({ hands: [['H-2-0', 'S-9-0'], ['H-3-0']] })
        const before = JSON.stringify(r)
        expect(applyMove(r, 'p0', { kind: 'play', card: 'H-3-0' }, rng)).toBe(false)
        expect(applyMove(r, 'p0', { kind: 'play', card: 'S-9-0' }, rng)).toBe(false)
        expect(applyMove(r, 'p1', { kind: 'play', card: 'H-3-0' }, rng)).toBe(false)
        expect(applyMove(r, 'p0', { kind: 'pass' }, rng)).toBe(false)
        expect(JSON.stringify(r)).toBe(before)
    })
    it('draws until something fits, one optional draw otherwise', () => {
        const r = round({ hands: [['C-9-0'], ['H-3-0']], stock: ['H-4-0', 'S-4-0'] })
        applyMove(r, 'p0', { kind: 'draw' }, rng)
        expect(r.turn).toBe(0)
        expect(mayDraw(r, r.players[0]!.hand)).toBe(true)
        applyMove(r, 'p0', { kind: 'draw' }, rng)
        expect(playable(r, r.players[0]!.hand)).toEqual(['H-4-0'])
        expect(mayDraw(r, r.players[0]!.hand)).toBe(false)
        const keep = round({ hands: [['H-9-0'], ['H-3-0']] })
        expect(applyMove(keep, 'p0', { kind: 'draw' }, rng)).toBe(true)
        expect(applyMove(keep, 'p0', { kind: 'draw' }, rng)).toBe(false)
    })
    it('reshuffles the played cards but keeps the top one', () => {
        const r = round({ hands: [['C-9-0'], ['H-3-0']], stock: [], discard: ['S-2-0', 'S-3-0', 'H-7-0'] })
        expect(applyMove(r, 'p0', { kind: 'draw' }, rng)).toBe(true)
        expect(topOf(r)).toBe('H-7-0')
        expect(r.last?.reshuffled).toBe(true)
        expect(drawable(r)).toBe(1)
    })
    it('reshuffles at most three times, so a round always ends', () => {
        const r = round({ hands: [['C-9-0'], ['C-3-0']], stock: [], discard: ['S-2-0', 'S-3-0', 'H-7-0'], reshuffles: 3 })
        expect(drawable(r)).toBe(0)
        expect(applyMove(r, 'p0', { kind: 'draw' }, rng)).toBe(false)
        expect(applyMove(r, 'p0', { kind: 'pass' }, rng)).toBe(true)
    })
    it('blocks when everyone passes: lowest hand wins the difference', () => {
        const r = round({ hands: [['C-9-0'], ['C-3-0']], stock: [], discard: ['H-7-0'] })
        expect(mayPass(r, r.players[0]!.hand)).toBe(true)
        applyMove(r, 'p0', { kind: 'pass' }, rng)
        expect(r.over).toBe(false)
        applyMove(r, 'p1', { kind: 'pass' }, rng)
        expect(r).toMatchObject({ over: true, blocked: true, winners: ['p1'] })
        expect(roundPoints(r)).toBe(6)
    })
    it('scores 50 for an eight, 10 for ten and courts, 1 for an ace', () => {
        expect(['S-8-0', 'S-10-0', 'S-J-0', 'S-Q-0', 'S-K-0', 'S-A-0', 'S-7-0'].map(points)).toEqual([50, 10, 10, 10, 10, 1, 7])
        expect(handPoints(newDeck())).toBe(4 * (1 + 2 + 3 + 4 + 5 + 6 + 7 + 50 + 9 + 40))
    })
    it('has no action cards', () => {
        const r = round({ hands: [['H-Q-0', 'S-2-0'], ['H-3-0'], ['H-4-0']] })
        applyMove(r, 'p0', { kind: 'play', card: 'H-Q-0' }, rng)
        expect(r.turn).toBe(1)
    })
})

describe('action rules', () => {
    const hands = () => [['H-Q-0', 'H-A-0', 'H-2-0', 'C-3-0'], ['S-2-0', 'H-8-0', 'C-4-0'], ['H-4-0', 'C-5-0']]
    it('queen skips, ace reverses', () => {
        const q = round({ mode: 'action', hands: hands() })
        applyMove(q, 'p0', { kind: 'play', card: 'H-Q-0' }, rng)
        expect(q.turn).toBe(2)
        const a = round({ mode: 'action', hands: hands() })
        applyMove(a, 'p0', { kind: 'play', card: 'H-A-0' }, rng)
        expect([a.turn, a.dir]).toEqual([2, -1])
        const two = round({ mode: 'action', hands: hands().slice(0, 2) })
        applyMove(two, 'p0', { kind: 'play', card: 'H-A-0' }, rng)
        expect(two.turn).toBe(0)
    })
    it('twos stack, and only a two answers a two', () => {
        const r = round({ mode: 'action', hands: hands(), stock: newDeck().slice(20, 30) })
        applyMove(r, 'p0', { kind: 'play', card: 'H-2-0' }, rng)
        expect(applyMove(r, 'p1', { kind: 'play', card: 'H-8-0', suit: 'S' }, rng)).toBe(false)
        applyMove(r, 'p1', { kind: 'play', card: 'S-2-0' }, rng)
        expect(r.pending).toBe(4)
        applyMove(r, 'p2', { kind: 'draw' }, rng)
        expect(r.players[2]!.hand).toHaveLength(6)
        expect([r.pending, r.turn]).toEqual([0, 0])
    })
})

describe('bots', () => {
    it('name the suit they hold most of', () => {
        expect(bestSuit(['C-3-0', 'C-4-0', 'H-2-0', 'S-8-0'], 'S')).toBe('C')
    })
    it('finish 2,000 rounds with only legal moves and no card lost', () => {
        let blocked = 0
        for (let s = 0; s < 2000; s++) {
            const g = seeded(s)
            const n = 2 + (s % 5)
            const mode: Mode = s % 2 ? 'action' : 'classic'
            const r = deal(Array.from({ length: n }, (_, i) => `p${i}`), mode, s, g)
            const total = cardsIn(r).length
            let moves = 0
            while (!r.over) {
                if (!applyMove(r, r.players[r.turn]!.id, chooseMove(r, 0.8, g), g)) throw new Error(`illegal bot move, seed ${s}`)
                if (cardsIn(r).length !== total || new Set(cardsIn(r)).size !== total) throw new Error(`card lost, seed ${s}`)
                if (++moves > 5000) throw new Error(`never ends, seed ${s}`)
            }
            expect(r.winners.length).toBeGreaterThan(0)
            if (r.blocked) blocked++
        }
        expect(blocked).toBeLessThan(100)
    })
})

describe("today's deal", () => {
    /** Plays a day through with a real clock, as the browser does. */
    function play(day: string, pick: () => number) {
        let now = 1_700_000_000_000
        const { table: t, rng: r } = dailyTable(day, now)
        const moves: Move[] = []
        while (t.status === 'playing') {
            if (t.round!.players[t.round!.turn]!.id === DAILY_YOU) {
                const m = chooseMove(t.round!, 0.5, pick)
                expect(T.move(t, DAILY_YOU, m, t.n, now, r)).toBe(true)
                moves.push(m)
            } else { now = T.nextDue(t)!; T.tick(t, now, r) }
        }
        return { t, moves }
    }
    it('deals everyone the same cards, and a new set each day', () => {
        const hands = (d: string) => JSON.stringify(dailyTable(d, Math.random() * 1e12).table.round)
        expect(hands('2026-12-29')).toBe(hands('2026-12-29'))
        expect(hands('2026-12-29')).not.toBe(hands('2026-12-30'))
    })
    it('replays 300 finished games to the same score the player saw', () => {
        for (let i = 0; i < 300; i++) {
            const day = `2026-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`
            const { t, moves } = play(day, seeded(i))
            expect(verifyDaily(day, moves)).toEqual(scoreOf(t, moves.length))
        }
    })
    it('refuses made-up, unfinished and other days\' games', () => {
        const { moves } = play('2026-12-29', seeded(5))
        expect(verifyDaily('2026-12-29', moves.slice(0, -1))?.moves).not.toBe(moves.length)
        expect(verifyDaily('2026-12-29', [])).toBeNull()
        expect(verifyDaily('2026-12-29', [...moves, { kind: 'draw' }])).toBeNull()
        expect(verifyDaily('2026-12-29', [{ kind: 'play', card: 'S-8-0', suit: 'S' }, { kind: 'play', card: 'S-8-0', suit: 'S' }])).toBeNull()
        expect(replayDaily('2026-12-29', moves.slice(0, 1))).not.toBeNull()
    })
    it('ranks wins by moves, then losses by what was left', () => {
        const s = (won: boolean, moves: number, left: number) => ({ won, moves, left })
        expect([s(false, 3, 40), s(true, 9, 0), s(false, 9, 5), s(true, 6, 0)].sort(betterDaily)).toEqual([s(true, 6, 0), s(true, 9, 0), s(false, 9, 5), s(false, 3, 40)])
    })
})

describe('tables', () => {
    const g = () => seeded(7)
    it('a public table fills with computer players and deals itself', () => {
        const r = g(), t = T.newTable('ABCDEF', 'public', 'u1')
        T.join(t, 'u1', 'Veera', 0, r)
        expect(T.tick(t, T.PUBLIC_WAIT_MS - 1, r)).toBe(false)
        expect(T.tick(t, T.PUBLIC_WAIT_MS, r)).toBe(true)
        expect(t.seats).toHaveLength(4)
        expect(t.seats.filter(s => s.bot).every(s => COMPUTER_NAMES.includes(s.name))).toBe(true)
        expect(new Set(t.seats.map(s => s.id)).size).toBe(4)
    })
    it('a person takes over a bot mid-round, and four people fill the table', () => {
        const r = g(), t = T.newTable('ABCDEF', 'public', 'u1')
        T.join(t, 'u1', 'A', 0, r)
        T.tick(t, 9000, r)
        const hand = t.round!.players.find(p => t.seats.find(s => s.id === p.id)!.bot)!.hand
        T.join(t, 'u2', 'B', 9100, r)
        expect(t.round!.players.find(p => p.id === 'u2')!.hand).toBe(hand)
        T.join(t, 'u3', 'C', 9100, r)
        T.join(t, 'u4', 'D', 9100, r)
        expect(T.join(t, 'u5', 'E', 9100, r)).toBe('full')
    })
    it('never shows anyone else\'s cards', () => {
        const r = g(), t = T.newTable('ABCDEF', 'private', 'u1')
        T.join(t, 'u1', 'A', 0, r)
        T.join(t, 'u2', 'B', 0, r)
        T.start(t, 'u1', 0, r)
        const sent = JSON.stringify(T.viewFor(t, 'u1', 0))
        for (const c of [...t.round!.players[t.round!.players[0]!.id === 'u2' ? 0 : 1]!.hand, ...t.round!.stock]) expect(sent).not.toContain(c)
        expect(T.viewFor(t, 'stranger', 0).hand).toEqual([])
    })
    it('only the host starts, and the next person can while the host is away', () => {
        const r = g(), t = T.newTable('ABCDEF', 'private', 'u1')
        T.join(t, 'u1', 'A', 0, r)
        expect(T.start(t, 'u1', 0, r)).toBe(false)
        T.join(t, 'u2', 'B', 0, r)
        expect(T.start(t, 'u2', 0, r)).toBe(false)
        T.addBot(t, 'u1', r)
        T.drop(t, 'u1', 0, r)
        expect(T.start(t, 'u2', 0, r)).toBe(true)
        expect(t.seats.some(s => s.id === 'u1')).toBe(false)
    })
    it('ignores a second tap made on an old screen', () => {
        const r = g(), t = T.newTable('solo', 'solo', 'me')
        T.join(t, 'me', 'Me', 0, r)
        t.seats.push({ ...t.seats[0]!, id: 'b', bot: true })
        T.start(t, 'me', 0, r)
        while (t.round!.players[t.round!.turn]!.id !== 'me') T.tick(t, 1e9, r)
        const n = t.n
        expect(T.move(t, 'me', { kind: 'draw' }, n, 0, r)).toBe(true)
        expect(T.move(t, 'me', { kind: 'draw' }, n, 0, r)).toBe(false)
    })
    it('gives a seat to a bot after two timeouts, or when someone leaves', () => {
        const r = g(), t = T.newTable('ABCDEF', 'private', 'u1')
        for (const u of ['u1', 'u2', 'u3']) T.join(t, u, u, 0, r)
        T.start(t, 'u1', 0, r)
        T.leave(t, 'u3', 0, r)
        expect(t.seats.filter(s => s.bot)).toHaveLength(1)
        expect(t.round!.players).toHaveLength(3)
        let now = 0
        for (let i = 0; i < 400 && t.status === 'playing' && t.seats.some(s => s.id === 'u2'); i++) {
            now = T.nextDue(t) ?? now
            T.tick(t, now, r)
        }
        expect(t.status === 'result' || !t.seats.some(s => s.id === 'u2')).toBe(true)
    })
    it('stops playing while nobody is here', () => {
        const r = g(), t = T.newTable('ABCDEF', 'public', 'u1')
        T.join(t, 'u1', 'A', 0, r)
        T.tick(t, 9000, r)
        T.drop(t, 'u1', 9100, r)
        expect(T.nextDue(t)).toBeNull()
        expect(T.tick(t, 1e9, r)).toBe(false)
    })
    it('plays whole matches to the target with people coming and going', () => {
        for (let s = 0; s < 150; s++) {
            const r = seeded(s), t = T.newTable('ABCDEF', 'private', 'u0', s % 2 ? 'action' : 'classic', 'match')
            const people = 1 + (s % 4)
            for (let i = 0; i < people; i++) T.join(t, `u${i}`, `u${i}`, 0, r)
            while (t.seats.length < 3) T.addBot(t, 'u0', r)
            let now = 0
            let done = false
            for (let i = 0; i < 40000 && !done; i++) {
                if (t.status === 'playing') {
                    const at = t.round!.players[t.round!.turn]!.id
                    if (at.startsWith('u') && t.seats.find(x => x.id === at)!.connected) {
                        if (!T.move(t, at, chooseMove(t.round!, 0.5, r), t.n, now, r)) throw new Error('refused a legal move')
                    } else { now = T.nextDue(t)!; T.tick(t, now, r) }
                    if (r() < 0.01 && people > 1) T.drop(t, 'u1', now, r)
                    if (r() < 0.02 && people > 1) T.join(t, 'u1', 'u1', now, r)
                    if (r() < 0.002 && people > 2) T.leave(t, 'u2', now, r)
                } else if (t.result?.match) {
                    done = true
                    const best = Math.max(...t.seats.map(x => x.score))
                    expect(best).toBeGreaterThanOrEqual(T.matchTarget(t.round!.players.length))
                } else if (!T.start(t, T.acting(t)!, now, r)) throw new Error('could not start')
            }
            expect(done).toBe(true)
        }
    })
})
