/**
 * A Crazy Eights table: seats, bots, rounds, scores and clocks. Pure, with the
 * time passed in. The game server runs it for online tables and the browser
 * runs the same code for bot games.
 */
import { computerName } from '../handles'
import { MAX_PLAYERS, applyMove, deal, drawable, handPoints, roundPoints, topOf, type CardId, type Happened, type Mode, type Move, type Rng, type Round, type Suit } from './engine'
import { chooseMove } from './bot'
import type { SocialClientMsg, SocialServerMsg } from '../tableSocial'

export type Kind = 'solo' | 'private' | 'public'
/** One round, or rounds until someone reaches the target score. */
export type Length = 'round' | 'match'

export const PUBLIC_SEATS = 4
export const TURN_MS = 30_000
/** A player who has dropped out gets this long before the table plays for them. */
export const AWAY_MS = 8_000
/** Turns in a row that may time out before a bot takes the seat. */
export const MAX_TIMEOUTS = 2
export const PUBLIC_WAIT_MS = 8_000
export const PUBLIC_FULL_MS = 2_500
export const PUBLIC_RESULT_MS = 12_000

export interface Seat {
    id: string
    name: string
    bot: boolean
    connected: boolean
    skill: number
    score: number
    wins: number
    timeouts: number
}

export interface Result {
    winners: string[]
    points: number
    blocked: boolean
    hands: Record<string, CardId[]>
    /** Set when this round also decided the match. */
    match: string[] | null
}

export interface Table {
    code: string
    kind: Kind
    host: string
    mode: Mode
    length: Length
    status: 'lobby' | 'playing' | 'result'
    seats: Seat[]
    round: Round | null
    result: Result | null
    rounds: number
    /** Who leads the next round. */
    lead: number
    /** Goes up with every change, so a screen can tell a late tap from a new one. */
    n: number
    turnAt: number | null
    botAt: number | null
    nextAt: number | null
}

export function newTable(code: string, kind: Kind, host: string, mode: Mode = 'classic', length: Length = 'round'): Table {
    return {
        code, kind, host, mode, length, status: 'lobby', seats: [], round: null, result: null,
        rounds: 0, lead: 0, n: 0, turnAt: null, botAt: null, nextAt: null,
    }
}

export const capacity = (t: Table): number => (t.kind === 'public' ? PUBLIC_SEATS : MAX_PLAYERS)
export const humansHere = (t: Table): Seat[] => t.seats.filter(s => !s.bot && s.connected)
/** The first to 100 with two players, plus 50 for each one more. */
export const matchTarget = (players: number): number => Math.max(100, players * 50)

/** The host, or the first person here while the host is away. */
export function acting(t: Table): string | null {
    const here = humansHere(t)
    return (here.find(s => s.id === t.host) ?? here[0])?.id ?? null
}

function newBot(t: Table, rng: Rng): Seat {
    const name = computerName(rng, t.seats.map(s => s.name))
    let id = ''
    do id = `bot-${Math.floor(rng() * 1e9).toString(36)}`
    while (t.seats.some(s => s.id === id))
    return { id, name, bot: true, connected: true, skill: 0.55 + rng() * 0.4, score: 0, wins: 0, timeouts: 0 }
}

const thinkMs = (rng: Rng): number => 900 + Math.floor(rng() * 1100)

/** Sets the clock for whoever is on turn. */
function armTurn(t: Table, now: number, rng: Rng): void {
    t.turnAt = null
    t.botAt = null
    if (t.status !== 'playing' || !t.round || t.round.over) return
    const s = t.seats.find(x => x.id === t.round!.players[t.round!.turn]!.id)!
    if (s.bot) t.botAt = now + thinkMs(rng)
    else if (t.kind !== 'solo') t.turnAt = now + (s.connected ? TURN_MS : AWAY_MS)
}

/** When a public table should deal by itself. */
function armPublic(t: Table, now: number): void {
    if (t.kind !== 'public' || t.status === 'playing') return
    const here = humansHere(t).length
    if (!here) t.nextAt = null
    else if (t.status === 'lobby') {
        const at = now + (here >= PUBLIC_SEATS ? PUBLIC_FULL_MS : PUBLIC_WAIT_MS)
        t.nextAt = t.nextAt === null ? at : Math.min(t.nextAt, at)
    } else if (t.nextAt === null) t.nextAt = now + PUBLIC_RESULT_MS
}

/** Hands a seat from one id to another, cards and all. */
function reseat(t: Table, from: string, to: Seat): void {
    t.seats = t.seats.map(s => (s.id === from ? to : s))
    const p = t.round?.players.find(x => x.id === from)
    if (p) p.id = to.id
    if (t.round) {
        const r = t.round
        if (r.last?.by === from) r.last.by = to.id
        if (r.last?.target === from) r.last.target = to.id
        r.winners = r.winners.map(id => (id === from ? to.id : id))
    }
    if (t.result) {
        const res = t.result
        res.winners = res.winners.map(id => (id === from ? to.id : id))
        if (res.match) res.match = res.match.map(id => (id === from ? to.id : id))
        const hand = res.hands[from]
        if (hand) { delete res.hands[from]; res.hands[to.id] = hand }
    }
}

export type JoinResult = 'ok' | 'full'

export function join(t: Table, id: string, name: string, now: number, rng: Rng): JoinResult {
    const mine = t.seats.find(s => s.id === id)
    if (mine) {
        const wasAway = !mine.connected
        mine.connected = true
        mine.name = name
        mine.timeouts = 0
        t.n++
        if (wasAway && t.status === 'playing' && t.round && t.round.players[t.round.turn]!.id === id) armTurn(t, now, rng)
        armPublic(t, now)
        return 'ok'
    }
    const seat: Seat = { id, name, bot: false, connected: true, skill: 0, score: 0, wins: 0, timeouts: 0 }
    // At a public table a person takes over a bot's seat at once, mid-round
    // included. At a private one the host chose the bots, so they stay while
    // there is room.
    const bot = t.seats.find(s => s.bot)
    if (bot && (t.kind === 'public' || t.seats.length >= capacity(t))) {
        const onTurn = t.status === 'playing' && t.round!.players[t.round!.turn]!.id === bot.id
        reseat(t, bot.id, seat)
        if (onTurn) armTurn(t, now, rng)
    } else if (t.seats.length < capacity(t)) t.seats.push(seat)
    else {
        // Someone who dropped out before the deal does not hold a seat for ever.
        const gone = t.status !== 'playing' ? t.seats.find(s => !s.bot && !s.connected) : undefined
        if (!gone) return 'full'
        t.seats = t.seats.map(s => (s === gone ? seat : s))
    }
    if (!acting(t) || !t.seats.some(s => s.id === t.host)) t.host = id
    t.n++
    armPublic(t, now)
    return 'ok'
}

/** The connection dropped. The seat waits. */
export function drop(t: Table, id: string, now: number, rng: Rng): void {
    const s = t.seats.find(x => x.id === id && !x.bot)
    if (!s || !s.connected) return
    s.connected = false
    t.n++
    if (t.status === 'playing' && t.round!.players[t.round!.turn]!.id === id) armTurn(t, now, rng)
    armPublic(t, now)
}

/** Leaves for good. Mid-round a bot plays the hand on. */
export function leave(t: Table, id: string, now: number, rng: Rng): void {
    const s = t.seats.find(x => x.id === id && !x.bot)
    if (!s) return
    if (t.status === 'playing' && t.round!.players.some(p => p.id === id)) {
        const onTurn = t.round!.players[t.round!.turn]!.id === id
        reseat(t, id, newBot(t, rng))
        if (onTurn) armTurn(t, now, rng)
    } else t.seats = t.seats.filter(x => x.id !== id)
    if (t.host === id) t.host = (humansHere(t)[0] ?? t.seats.find(x => !x.bot))?.id ?? t.host
    t.n++
    armPublic(t, now)
}

export function addBot(t: Table, by: string, rng: Rng): boolean {
    if (t.kind !== 'private' || t.status === 'playing' || by !== acting(t) || t.seats.length >= capacity(t)) return false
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

export function setOptions(t: Table, by: string, mode: Mode, length: Length): boolean {
    if (t.kind !== 'private' || t.status === 'playing' || by !== acting(t)) return false
    // A different kind of game starts from zero.
    if (t.length !== length) for (const s of t.seats) s.score = 0
    t.mode = mode
    t.length = length
    t.n++
    return true
}

function dealRound(t: Table, now: number, rng: Rng): boolean {
    // Only people who are here are dealt in.
    const seats = t.seats.filter(s => s.bot || s.connected)
    if (t.kind === 'public') while (seats.length < PUBLIC_SEATS) {
        t.seats = seats
        seats.push(newBot(t, rng))
    }
    if (seats.length < 2) return false
    t.seats = seats
    if (t.result?.match) for (const s of t.seats) s.score = 0
    for (const s of t.seats) s.timeouts = 0
    if (!t.seats.some(s => s.id === t.host)) t.host = humansHere(t)[0]?.id ?? t.host
    if (t.rounds === 0) t.lead = Math.floor(rng() * seats.length)
    t.round = deal(seats.map(s => s.id), t.mode, t.lead, rng)
    t.lead = (t.lead + 1) % seats.length
    t.rounds++
    t.result = null
    t.status = 'playing'
    t.nextAt = null
    t.n++
    armTurn(t, now, rng)
    return true
}

/** The host starts the first round, or the next one. */
export function start(t: Table, by: string, now: number, rng: Rng): boolean {
    if (t.kind === 'public' || t.status === 'playing' || by !== acting(t)) return false
    return dealRound(t, now, rng)
}

function finish(t: Table, now: number): void {
    const r = t.round!
    const pts = roundPoints(r)
    for (const s of t.seats) if (r.winners.includes(s.id)) { s.wins++; s.score += pts }
    const inRound = t.seats.filter(s => r.players.some(p => p.id === s.id))
    const top = Math.max(...inRound.map(s => s.score))
    const done = t.length === 'match' && top >= matchTarget(r.players.length)
    t.result = {
        winners: [...r.winners],
        points: pts,
        blocked: r.blocked,
        hands: Object.fromEntries(r.players.map(p => [p.id, [...p.hand]])),
        match: done ? inRound.filter(s => s.score === top).map(s => s.id) : null,
    }
    t.status = 'result'
    t.turnAt = null
    t.botAt = null
    t.nextAt = null
    armPublic(t, now)
}

function commit(t: Table, now: number, rng: Rng): void {
    t.n++
    if (t.round!.over) finish(t, now)
    else armTurn(t, now, rng)
}

/** A player's move. `n` is the table as they saw it, so a double tap counts once. */
export function move(t: Table, id: string, m: Move, n: number, now: number, rng: Rng): boolean {
    if (t.status !== 'playing' || n !== t.n || !applyMove(t.round!, id, m, rng)) return false
    const s = t.seats.find(x => x.id === id)
    if (s) s.timeouts = 0
    commit(t, now, rng)
    return true
}

/** Runs whatever is due. Returns true when something changed. */
export function tick(t: Table, now: number, rng: Rng): boolean {
    // Nobody is watching: the table waits instead of playing to itself.
    if (t.kind !== 'solo' && !humansHere(t).length) return false
    if (t.nextAt !== null && now >= t.nextAt && t.status !== 'playing') {
        t.nextAt = null
        return dealRound(t, now, rng)
    }
    if (t.status !== 'playing' || !t.round) return false
    const id = t.round.players[t.round.turn]!.id
    const seat = t.seats.find(s => s.id === id)!
    if (seat.bot && t.botAt !== null && now >= t.botAt) {
        applyMove(t.round, id, chooseMove(t.round, seat.skill, rng), rng)
        commit(t, now, rng)
        return true
    }
    if (!seat.bot && t.turnAt !== null && now >= t.turnAt) {
        seat.timeouts++
        // The table finishes the whole turn for them, draws included.
        const r = t.round
        for (let guard = 0; guard < 120; guard++) {
            const drawn = r.drawn
            applyMove(r, id, chooseMove(r, 0.5, rng), rng)
            if (r.over || r.players[r.turn]!.id !== id || r.drawn <= drawn) break
        }
        if (!r.over && seat.timeouts >= MAX_TIMEOUTS) reseat(t, id, newBot(t, rng))
        commit(t, now, rng)
        return true
    }
    return false
}

/** When `tick` next has something to do. */
export function nextDue(t: Table): number | null {
    if (t.kind !== 'solo' && !humansHere(t).length) return null
    const due = [t.turnAt, t.botAt, t.nextAt].filter((x): x is number => x !== null)
    return due.length ? Math.min(...due) : null
}

/** Clocks that ran out while nobody was here start afresh when someone returns. */
export function wake(t: Table, now: number, rng: Rng): void {
    if (t.status === 'playing') armTurn(t, now, rng)
    else {
        t.nextAt = null
        armPublic(t, now)
    }
}

// --- What one player may see ---

export interface SeatView { id: string; name: string; bot: boolean; connected: boolean; cards: number; score: number; wins: number; inRound: boolean }

export interface TableView {
    n: number
    code: string
    kind: Kind
    mode: Mode
    length: Length
    target: number
    status: Table['status']
    host: string | null
    you: string
    seats: SeatView[]
    hand: CardId[]
    turn: string | null
    dir: 1 | -1
    top: CardId | null
    suit: Suit | null
    stock: number
    drawable: number
    pending: number
    drawn: number
    last: Happened | null
    /** Time left, not a clock time, so a phone with the wrong time still counts right. */
    turnMs: number | null
    nextMs: number | null
    result: (Result & { left: Record<string, number> }) | null
}

export function viewFor(t: Table, id: string, now: number): TableView {
    const r = t.round
    const playing = t.status === 'playing' && !!r
    return {
        n: t.n, code: t.code, kind: t.kind, mode: t.mode, length: t.length,
        target: matchTarget(r && t.status !== 'lobby' ? r.players.length : Math.max(2, t.seats.length)),
        status: t.status, host: acting(t), you: id,
        seats: t.seats.map(s => {
            const p = r?.players.find(x => x.id === s.id)
            return { id: s.id, name: s.name, bot: s.bot, connected: s.connected, cards: p?.hand.length ?? 0, score: s.score, wins: s.wins, inRound: !!p }
        }),
        hand: r?.players.find(p => p.id === id)?.hand.slice() ?? [],
        turn: playing ? r.players[r.turn]!.id : null,
        dir: r?.dir ?? 1,
        top: r ? topOf(r) : null,
        suit: r?.suit ?? null,
        stock: r?.stock.length ?? 0,
        drawable: r ? drawable(r) : 0,
        pending: r?.pending ?? 0,
        drawn: r?.drawn ?? 0,
        last: r?.last ?? null,
        turnMs: t.turnAt === null ? null : Math.max(0, t.turnAt - now),
        nextMs: t.nextAt === null ? null : Math.max(0, t.nextAt - now),
        result: t.result && { ...t.result, left: Object.fromEntries(Object.entries(t.result.hands).map(([k, h]) => [k, handPoints(h)])) },
    }
}

// --- Messages between the website and the server ---

export type EightsClientMsg =
    | SocialClientMsg
    | { t: 'auth'; token: string; name: string }
    | { t: 'move'; n: number; move: Move }
    | { t: 'start' }
    | { t: 'bot'; add: boolean }
    | { t: 'options'; mode: Mode; length: Length }
    | { t: 'leave' }

export type EightsError = 'unauthorized' | 'room-not-found' | 'full' | 'replaced'
export type EightsServerMsg =
    | SocialServerMsg
    | { t: 'view'; view: TableView }
    | { t: 'error'; code: EightsError }
