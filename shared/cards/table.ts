/**
 * A table for any game in cards/game.ts: seats, bots, clocks and scores. Pure,
 * with the time passed in. The game server runs it for online tables and the
 * browser runs the same code for bot games.
 */
import { computerName } from '../handles'
import type { CardId, Rng } from './deck'
import type { GameDef } from './game'
import type { SocialClientMsg, SocialServerMsg } from '../tableSocial'

export type Kind = 'solo' | 'private' | 'public'
export type Length = 'round' | 'match'

export const TURN_MS = 30_000
export const AWAY_MS = 8_000
export const MAX_TIMEOUTS = 2
export const PUBLIC_WAIT_MS = 8_000
export const PUBLIC_FULL_MS = 2_500
export const PUBLIC_RESULT_MS = 12_000

export interface Seat { id: string; name: string; bot: boolean; connected: boolean; skill: number; score: number; timeouts: number }

export interface Result {
    winners: string[]
    points: Record<string, number>
    note?: string
    rank?: Record<string, number>
    daily?: Record<string, number>
    /** Set when this round also decided the match. */
    match: string[] | null
}

export interface Table {
    code: string
    kind: Kind
    host: string
    length: Length
    status: 'lobby' | 'playing' | 'result'
    seats: Seat[]
    /** Seat ids in the order the game numbers them. */
    order: string[]
    round: unknown
    result: Result | null
    rounds: number
    n: number
    turnAt: number | null
    /** What the turn clock is for, so another player's move does not restart it. */
    turnFor: string
    botAt: number | null
    resumeAt: number | null
    nextAt: number | null
    /** Who lost the last deal. */
    loser?: string | null
    /** How many seats a bot game was asked for. */
    fill?: number
}

export function newTable(code: string, kind: Kind, host: string, length: Length = 'round'): Table {
    return {
        code, kind, host, length, status: 'lobby', seats: [], order: [], round: null, result: null,
        rounds: 0, n: 0, turnAt: null, turnFor: '', botAt: null, resumeAt: null, nextAt: null,
    }
}

export const humansHere = (t: Table): Seat[] => t.seats.filter(s => !s.bot && s.connected)

/** The host, or the first person here while the host is away. */
export function acting(t: Table): string | null {
    const here = humansHere(t)
    return (here.find(s => s.id === t.host) ?? here[0])?.id ?? null
}

/** Randomness for one bot decision. Today's deal fixes it; other games use `rng`. */
export type BotRng = (t: Table, seat: number, def: GameDef<any, any, any>) => Rng

function newBot(t: Table, rng: Rng): Seat {
    const name = computerName(rng, t.seats.map(s => s.name))
    let id = ''
    do id = `bot-${Math.floor(rng() * 1e9).toString(36)}`
    while (t.seats.some(s => s.id === id))
    return { id, name, bot: true, connected: true, skill: 0.6 + rng() * 0.35, score: 0, timeouts: 0 }
}

const thinkMs = (rng: Rng): number => 700 + Math.floor(rng() * 800)
const seatOf = (t: Table, index: number): Seat => t.seats.find(s => s.id === t.order[index])!

/** Sets the clocks for whatever happens next. */
function arm(def: GameDef<any, any, any>, t: Table, now: number, rng: Rng): void {
    t.botAt = null
    t.resumeAt = null
    if (t.status !== 'playing') { t.turnAt = null; t.turnFor = ''; return }
    const pause = def.pause(t.round)
    if (pause !== null) { t.turnAt = null; t.turnFor = ''; t.resumeAt = now + pause; return }
    const actors = def.actors(t.round).map(i => ({ i, s: seatOf(t, i) }))
    // Once your cards are gone in a bot game, the rest plays out briskly.
    const you = t.kind === 'solo' ? t.order.findIndex(id => !t.seats.find(s => s.id === id)!.bot) : -1
    const watching = you >= 0 && (def.done ? def.done(t.round, you) : !def.hand(t.round, you).length)
    if (actors.some(a => a.s.bot)) t.botAt = now + Math.round(thinkMs(rng) * (watching ? 0.35 : 1))
    const people = actors.filter(a => !a.s.bot)
    if (!people.length || t.kind === 'solo') { t.turnAt = null; t.turnFor = ''; return }
    const turnFor = people.map(a => `${a.s.id}:${a.s.connected}:${def.key(t.round, a.i)}`).join('|')
    // Someone else in the same group finishing must not give the rest more time.
    const same = t.turnAt !== null && people.every(a => t.turnFor.includes(`${a.s.id}:${a.s.connected}:${def.key(t.round, a.i)}`))
    if (!same) t.turnAt = now + (people.some(a => a.s.connected) ? TURN_MS : AWAY_MS)
    t.turnFor = turnFor
}

function armPublic(def: GameDef<any, any, any>, t: Table, now: number): void {
    if (t.kind !== 'public' || t.status === 'playing') return
    const here = humansHere(t).length
    if (!here) t.nextAt = null
    else if (t.status === 'lobby') {
        const at = now + (here >= def.seats.max ? PUBLIC_FULL_MS : PUBLIC_WAIT_MS)
        t.nextAt = t.nextAt === null ? at : Math.min(t.nextAt, at)
    } else if (t.nextAt === null) t.nextAt = now + PUBLIC_RESULT_MS
}

/** Hands a seat from one id to another. The game never notices: it knows numbers. */
function reseat(t: Table, from: string, to: Seat): void {
    const old = t.seats.find(s => s.id === from)!
    // The score belongs to the seat.
    to.score = old.score
    t.seats = t.seats.map(s => (s.id === from ? to : s))
    t.order = t.order.map(id => (id === from ? to.id : id))
    if (t.loser === from) t.loser = to.id
    const r = t.result
    if (!r) return
    const swap = (id: string) => (id === from ? to.id : id)
    r.winners = r.winners.map(swap)
    if (r.match) r.match = r.match.map(swap)
    if (r.rank && from in r.rank) { r.rank[to.id] = r.rank[from]!; delete r.rank[from] }
    if (r.daily && from in r.daily) { r.daily[to.id] = r.daily[from]!; delete r.daily[from] }
    if (from in r.points) { r.points[to.id] = r.points[from]!; delete r.points[from] }
}

export type JoinResult = 'ok' | 'full'

export function join(def: GameDef<any, any, any>, t: Table, id: string, name: string, now: number, rng: Rng): JoinResult {
    const mine = t.seats.find(s => s.id === id)
    if (mine) {
        mine.connected = true
        mine.name = name
        mine.timeouts = 0
        t.n++
        if (t.status === 'playing') arm(def, t, now, rng)
        armPublic(def, t, now)
        return 'ok'
    }
    const seat: Seat = { id, name, bot: false, connected: true, skill: 0, score: 0, timeouts: 0 }
    const bot = t.seats.find(s => s.bot)
    if (bot && (t.kind === 'public' || t.seats.length >= def.seats.max)) {
        reseat(t, bot.id, seat)
        if (t.status === 'playing') arm(def, t, now, rng)
    } else if (t.seats.length < def.seats.max) t.seats.push(seat)
    else {
        const gone = t.status !== 'playing' ? t.seats.find(s => !s.bot && !s.connected) : undefined
        if (!gone) return 'full'
        t.seats = t.seats.map(s => (s === gone ? seat : s))
    }
    if (!acting(t) || !t.seats.some(s => s.id === t.host)) t.host = id
    t.n++
    armPublic(def, t, now)
    return 'ok'
}

export function drop(def: GameDef<any, any, any>, t: Table, id: string, now: number, rng: Rng): void {
    const s = t.seats.find(x => x.id === id && !x.bot)
    if (!s || !s.connected) return
    s.connected = false
    t.n++
    if (t.status === 'playing' && t.resumeAt === null) arm(def, t, now, rng)
    armPublic(def, t, now)
}

/** Leaves for good. Mid-round a bot plays the hand on. */
export function leave(def: GameDef<any, any, any>, t: Table, id: string, now: number, rng: Rng): void {
    const s = t.seats.find(x => x.id === id && !x.bot)
    if (!s) return
    if (t.status === 'playing' && t.order.includes(id)) {
        reseat(t, id, newBot(t, rng))
        if (t.resumeAt === null) arm(def, t, now, rng)
    } else t.seats = t.seats.filter(x => x.id !== id)
    if (t.host === id) t.host = (humansHere(t)[0] ?? t.seats.find(x => !x.bot))?.id ?? t.host
    t.n++
    armPublic(def, t, now)
}

export function addBot(def: GameDef<any, any, any>, t: Table, by: string, rng: Rng): boolean {
    if (t.kind !== 'private' || t.status === 'playing' || by !== acting(t) || t.seats.length >= def.seats.max) return false
    t.seats.push(newBot(t, rng))
    t.n++
    return true
}

export function removeBot(t: Table, by: string): boolean {
    if (t.kind !== 'private' || t.status === 'playing' || by !== acting(t)) return false
    const at = t.seats.map(s => s.bot).lastIndexOf(true)
    if (at < 0) return false
    t.seats.splice(at, 1)
    t.n++
    return true
}

export function setLength(t: Table, by: string, length: Length): boolean {
    if (t.kind !== 'private' || t.status === 'playing' || by !== acting(t)) return false
    if (t.length !== length) { for (const s of t.seats) s.score = 0; t.rounds = 0 }
    t.length = length
    t.n++
    return true
}

function dealRound(def: GameDef<any, any, any>, t: Table, now: number, rng: Rng): boolean {
    const seats = t.seats.filter(s => s.bot || s.connected)
    if (!seats.length) return false
    t.seats = seats
    // A host who has company deals with whoever is there; alone, or at a public table, bots make up the number.
    const want = t.kind === 'private' && t.seats.length >= def.seats.min ? def.seats.min : Math.min(def.seats.max, t.fill ?? def.seats.fill ?? def.seats.min)
    while (t.seats.length < want) t.seats.push(newBot(t, rng))
    if (t.result?.match || t.length === 'round') for (const s of t.seats) s.score = 0
    if (t.result?.match) t.rounds = 0
    for (const s of t.seats) s.timeouts = 0
    if (!t.seats.some(s => s.id === t.host)) t.host = humansHere(t)[0]?.id ?? t.host
    t.order = t.seats.map(s => s.id)
    t.round = def.deal(t.order.length, t.rounds, rng, t.loser ? t.order.indexOf(t.loser) : -1)
    t.rounds++
    t.result = null
    t.status = 'playing'
    t.nextAt = null
    t.turnAt = null
    t.turnFor = ''
    t.n++
    arm(def, t, now, rng)
    return true
}

export function start(def: GameDef<any, any, any>, t: Table, by: string, now: number, rng: Rng): boolean {
    if (t.kind === 'public' || t.status === 'playing' || by !== acting(t)) return false
    return dealRound(def, t, now, rng)
}

function commit(def: GameDef<any, any, any>, t: Table, now: number, rng: Rng): void {
    t.n++
    const out = def.outcome(t.round)
    if (!out) { arm(def, t, now, rng); return }
    out.points.forEach((p, i) => { seatOf(t, i).score += p })
    const match = t.length === 'match' ? def.matchOver(t.order.map((_, i) => seatOf(t, i).score)) : null
    t.result = {
        winners: out.winners.map(i => t.order[i]!),
        points: Object.fromEntries(t.order.map((id, i) => [id, out.points[i]!])),
        note: out.note,
        match: match && match.map(i => t.order[i]!),
        rank: out.rank && Object.fromEntries(t.order.map((id, i) => [id, out.rank![i]!])),
        daily: out.daily && Object.fromEntries(t.order.map((id, i) => [id, out.daily![i]!])),
    }
    t.loser = out.loser === undefined ? null : t.order[out.loser]!
    t.status = 'result'
    t.turnAt = null
    t.turnFor = ''
    t.botAt = null
    t.resumeAt = null
    t.nextAt = null
    armPublic(def, t, now)
}

/** A player's move. `key` is the decision as they saw it. */
export function move(def: GameDef<any, any, any>, t: Table, id: string, m: unknown, key: string, now: number, rng: Rng): boolean {
    const seat = t.order.indexOf(id)
    if (t.status !== 'playing' || seat < 0 || key !== def.key(t.round, seat) || !def.apply(t.round, seat, m, rng)) return false
    const s = t.seats.find(x => x.id === id)
    if (s) s.timeouts = 0
    commit(def, t, now, rng)
    return true
}

/** Runs whatever is due. Returns true when something changed. */
export function tick(def: GameDef<any, any, any>, t: Table, now: number, rng: Rng, botRng?: BotRng): boolean {
    if (t.kind !== 'solo' && !humansHere(t).length) return false
    if (t.nextAt !== null && now >= t.nextAt && t.status !== 'playing') {
        t.nextAt = null
        return dealRound(def, t, now, rng)
    }
    if (t.status !== 'playing') return false
    if (t.resumeAt !== null) {
        if (now < t.resumeAt) return false
        def.resume(t.round, rng)
        commit(def, t, now, rng)
        return true
    }
    if (t.botAt !== null && now >= t.botAt) {
        const i = def.actors(t.round).find(x => seatOf(t, x).bot)
        if (i !== undefined) {
            const r = botRng?.(t, i, def) ?? rng
            def.apply(t.round, i, def.bot(t.round, i, seatOf(t, i).skill, r), r)
            commit(def, t, now, rng)
            return true
        }
        t.botAt = null
    }
    if (t.turnAt !== null && now >= t.turnAt) {
        const late = def.actors(t.round).filter(i => !seatOf(t, i).bot)
        t.turnAt = null
        t.turnFor = ''
        for (const i of late) {
            // An earlier forced move may have moved the game on.
            if (t.status !== 'playing' || !def.actors(t.round).includes(i)) continue
            const seat = seatOf(t, i)
            seat.timeouts++
            def.apply(t.round, i, def.bot(t.round, i, 0.6, rng), rng)
            if (seat.timeouts >= MAX_TIMEOUTS) reseat(t, seat.id, newBot(t, rng))
        }
        commit(def, t, now, rng)
        return true
    }
    return false
}

export function nextDue(t: Table): number | null {
    if (t.kind !== 'solo' && !humansHere(t).length) return null
    const due = [t.turnAt, t.botAt, t.resumeAt, t.nextAt].filter((x): x is number => x !== null)
    return due.length ? Math.min(...due) : null
}

/** Clocks that ran out while nobody was here start afresh when someone returns. */
export function wake(def: GameDef<any, any, any>, t: Table, now: number, rng: Rng): void {
    if (t.status === 'playing') { t.turnAt = null; arm(def, t, now, rng) }
    else {
        t.nextAt = null
        armPublic(def, t, now)
    }
}

// --- What one player may see ---

export interface SeatView { id: string; name: string; bot: boolean; connected: boolean; cards: number; score: number; inRound: boolean }

export interface TableView<V = unknown> {
    n: number
    code: string
    kind: Kind
    length: Length
    status: Table['status']
    host: string | null
    you: string
    /** Your seat number in this round, or -1. */
    me: number
    order: string[]
    seats: SeatView[]
    hand: CardId[]
    key: string
    /** Who the table is waiting for. */
    actors: string[]
    round: number
    turnMs: number | null
    nextMs: number | null
    game: V | null
    result: Result | null
}

export function viewFor<V>(def: GameDef<any, any, V>, t: Table, id: string, now: number): TableView<V> {
    const me = t.order.indexOf(id)
    const has = t.round !== null
    return {
        n: t.n, code: t.code, kind: t.kind, length: t.length, status: t.status, host: acting(t), you: id, me,
        order: [...t.order],
        seats: t.seats.map(s => {
            const i = t.order.indexOf(s.id)
            return { id: s.id, name: s.name, bot: s.bot, connected: s.connected, cards: has && i >= 0 ? def.hand(t.round, i).length : 0, score: s.score, inRound: i >= 0 }
        }),
        hand: has && me >= 0 ? [...def.hand(t.round, me)] : [],
        key: has && me >= 0 ? def.key(t.round, me) : '',
        actors: t.status === 'playing' ? def.actors(t.round).map(i => t.order[i]!) : [],
        round: t.rounds,
        turnMs: t.turnAt === null ? null : Math.max(0, t.turnAt - now),
        nextMs: t.nextAt === null ? null : Math.max(0, t.nextAt - now),
        game: has ? def.view(t.round, me) : null,
        result: t.result,
    }
}

// --- Messages between the website and the server ---

export type CardsClientMsg =
    | SocialClientMsg
    | { t: 'auth'; token: string; name: string }
    | { t: 'move'; key: string; move: unknown }
    | { t: 'start' }
    | { t: 'bot'; add: boolean }
    | { t: 'length'; length: Length }
    | { t: 'leave' }

export type CardsError = 'unauthorized' | 'room-not-found' | 'full'
export type CardsServerMsg = SocialServerMsg | { t: 'view'; view: TableView } | { t: 'error'; code: CardsError }
