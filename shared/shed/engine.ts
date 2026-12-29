/**
 * Shed, 2 to 5 players, one 52-card pack.
 * - Each player gets three cards face down, three face up on them, and three in hand.
 * - Before play you may swap hand cards with your face-up ones.
 * - On your turn play one card, or several of one rank, equal to or higher than
 *   the top of the pile, then draw back up to three while the stock lasts.
 * - 2 goes on anything and anything goes on it. 7 asks for 7 or lower next.
 *   10 goes on anything and burns the pile; so do four of a kind on top. Whoever
 *   burns plays again.
 * - If you cannot play, you pick up the pile.
 * - With hand and stock empty you play your face-up cards, then the face-down
 *   ones blind: a card that does not fit goes to you with the pile.
 * - The last player holding cards loses. The lowest card in hand starts.
 */
import { makeDeck, rankOf, shuffle, type CardId, type Rng } from '../cards/deck'
import type { GameDef, Outcome } from '../cards/game'

export const MAX_PLAYERS = 5
export const SHOW_MS = 1200
export const STRIKES = 3
/** A deal that goes round for ever is settled by who holds most. */
export const MAX_TURNS = 600

const ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
export const value = (c: CardId): number => ORDER.indexOf(rankOf(c))

export interface Shed {
    /** swap: choosing face-up cards. show: a burn or a failed blind card is on view. */
    phase: 'swap' | 'play' | 'show' | 'over'
    players: number
    hands: CardId[][]
    up: CardId[][]
    down: CardId[][]
    stock: CardId[]
    pile: CardId[]
    /** Who put down each card of the pile. */
    by: number[]
    turn: number
    ready: boolean[]
    show: 'burn' | 'take' | null
    burned: number
    out: number[]
    turns: number
    first: number
}
export type ShedMove =
    | { kind: 'ready'; up: CardId[] }
    | { kind: 'play'; cards: CardId[] }
    | { kind: 'flip'; index: number }
    | { kind: 'take' }

export type Zone = 'hand' | 'up' | 'down'
export interface ShedView {
    phase: Shed['phase']
    turn: number
    ready: boolean[]
    up: CardId[][]
    down: number[]
    stock: number
    /** The top few cards of the pile, and who played each. */
    top: CardId[]
    topBy: number[]
    pile: number
    show: Shed['show']
    burned: number
    out: number[]
    zone: Zone
    legal: CardId[]
    canTake: boolean
}

/** May `card` go on this pile? */
export function fits(card: CardId, pile: CardId[]): boolean {
    const top = pile[pile.length - 1]
    if (!top || rankOf(card) === '2' || rankOf(card) === '10' || rankOf(top) === '2') return true
    if (rankOf(top) === '7') return value(card) <= value(top)
    return value(card) >= value(top)
}

const holds = (s: Shed, i: number): number => s.hands[i]!.length + s.up[i]!.length + s.down[i]!.length
export const zoneOf = (s: Shed, seat: number): Zone => (s.hands[seat]!.length ? 'hand' : s.up[seat]!.length ? 'up' : 'down')
function turnOf(s: Shed): number {
    return s.phase === 'play' ? s.turn : -1
}

export function legalCards(s: Shed, seat: number): CardId[] {
    if (seat < 0 || turnOf(s) !== seat) return []
    const zone = zoneOf(s, seat)
    return zone === 'down' ? [] : (zone === 'hand' ? s.hands : s.up)[seat]!.filter(c => fits(c, s.pile))
}

function deal(players: number, roundNo: number, rng: Rng): Shed {
    const cards = shuffle(makeDeck(), rng)
    const take = (n: number) => cards.splice(0, n)
    const down = Array.from({ length: players }, () => take(3))
    const up = Array.from({ length: players }, () => take(3))
    const hands = Array.from({ length: players }, () => take(3))
    return {
        phase: 'swap', players, hands, up, down, stock: cards, pile: [], by: [], turn: 0,
        ready: Array(players).fill(false), show: null, burned: 0, out: [], turns: 0, first: roundNo % players,
    }
}

/** The lowest card in hand starts; 2 and 10 do not count. */
function starter(s: Shed): number {
    let best = s.first
    let low = 99
    for (let k = 0; k < s.players; k++) {
        const i = (s.first + k) % s.players
        for (const c of s.hands[i]!) if (rankOf(c) !== '2' && rankOf(c) !== '10' && value(c) < low) { low = value(c); best = i }
    }
    return best
}

/** The next seat after `seat` still holding cards. */
function after(s: Shed, seat: number): number {
    for (let k = 1; k <= s.players; k++) {
        const i = (seat + k) % s.players
        if (holds(s, i)) return i
    }
    return seat
}

/** Notes who has finished; true when the deal is over. */
function settle(s: Shed, seat: number): boolean {
    if (!holds(s, seat) && !s.out.includes(seat)) s.out.push(seat)
    if (s.out.length < s.players - 1) return false
    s.phase = 'over'
    s.show = null
    return true
}

/** What follows cards landing on the pile. */
function landed(s: Shed, seat: number): void {
    const top = s.pile.slice(-4)
    const burn = rankOf(s.pile[s.pile.length - 1]!) === '10' || (top.length === 4 && top.every(c => rankOf(c) === rankOf(top[0]!)))
    if (settle(s, seat)) return
    if (burn) { s.phase = 'show'; s.show = 'burn' } else s.turn = after(s, seat)
}

function apply(s: Shed, seat: number, m: ShedMove): boolean {
    if (m.kind === 'ready') {
        if (s.phase !== 'swap' || s.ready[seat] !== false) return false
        const six = [...s.hands[seat]!, ...s.up[seat]!]
        if (m.up.length !== 3 || new Set(m.up).size !== 3 || !m.up.every(c => six.includes(c))) return false
        s.up[seat] = [...m.up]
        s.hands[seat] = six.filter(c => !m.up.includes(c))
        s.ready[seat] = true
        s.turns++
        if (s.ready.every(Boolean)) { s.phase = 'play'; s.turn = starter(s) }
        return true
    }
    if (seat < 0 || turnOf(s) !== seat) return false
    const zone = zoneOf(s, seat)
    if (m.kind === 'take') {
        if (zone === 'down' || !s.pile.length || legalCards(s, seat).length) return false
        s.hands[seat]!.push(...s.pile)
        s.pile = []
        s.by = []
        s.turn = after(s, seat)
    } else if (m.kind === 'flip') {
        const card = zone === 'down' ? s.down[seat]![m.index] : undefined
        if (!card) return false
        const ok = fits(card, s.pile)
        s.down[seat]!.splice(m.index, 1)
        s.pile.push(card)
        s.by.push(seat)
        if (ok) landed(s, seat)
        else { s.phase = 'show'; s.show = 'take' }
    } else {
        const legal = legalCards(s, seat)
        const { cards } = m
        if (!cards.length || new Set(cards).size !== cards.length || !cards.every(c => legal.includes(c) && rankOf(c) === rankOf(cards[0]!))) return false
        const from = zone === 'hand' ? s.hands : s.up
        from[seat] = from[seat]!.filter(c => !cards.includes(c))
        for (const c of cards) { s.pile.push(c); s.by.push(seat) }
        while (s.hands[seat]!.length < 3 && s.stock.length) s.hands[seat]!.push(s.stock.shift()!)
        landed(s, seat)
    }
    s.turns++
    if (s.turns >= MAX_TURNS && (s.phase as string) !== 'over') { s.phase = 'over'; s.show = null }
    return true
}

function resume(s: Shed): void {
    if (s.phase !== 'show') return
    const seat = s.turn
    if (s.show === 'burn') {
        s.burned += s.pile.length
        s.turn = holds(s, seat) ? seat : after(s, seat)
    } else {
        s.hands[seat]!.push(...s.pile)
        s.turn = after(s, seat)
    }
    s.pile = []
    s.by = []
    s.show = null
    s.phase = 'play'
}

function outcome(s: Shed): Outcome | null {
    if (s.phase !== 'over') return null
    const seats = Array.from({ length: s.players }, (_, i) => i)
    // Everyone not yet out is placed by how little they hold.
    const left = seats.filter(i => !s.out.includes(i)).sort((a, b) => holds(s, a) - holds(s, b))
    const order = [...s.out, ...left]
    const loser = order[order.length - 1]!
    return {
        points: seats.map(i => (i === loser ? 1 : 0)), winners: seats.filter(i => i !== loser), loser,
        rank: seats.map(i => order.indexOf(i) + 1),
        note: s.turns >= MAX_TURNS ? 'A very long deal: settled by the cards held.' : undefined,
    }
}

function matchOver(totals: number[]): number[] | null {
    if (Math.max(...totals) < STRIKES) return null
    const low = Math.min(...totals)
    return totals.flatMap((p, i) => (p === low ? [i] : []))
}

// --- The computer player. It reads its own hand and what is face up. ---

/** How good a card is to have waiting face up. */
const keep = (c: CardId): number => (rankOf(c) === '10' ? 100 : rankOf(c) === '2' ? 90 : value(c))
const plain = (c: CardId): boolean => rankOf(c) !== '2' && rankOf(c) !== '10'

function choose(s: Shed, seat: number): ShedMove {
    const legal = legalCards(s, seat)
    if (!legal.length) return { kind: 'take' }
    const low = legal.filter(plain).sort((a, b) => value(a) - value(b))
    const tens = legal.filter(c => rankOf(c) === '10')
    // A fat pile is worth burning rather than feeding.
    if (tens.length && s.pile.length >= 6) return { kind: 'play', cards: [tens[0]!] }
    const pick = low[0] ?? legal.find(c => rankOf(c) === '2') ?? tens[0]!
    return { kind: 'play', cards: plain(pick) ? legal.filter(c => rankOf(c) === rankOf(pick)) : [pick] }
}

function bot(s: Shed, seat: number, skill: number, rng: Rng): ShedMove {
    const smart = rng() < skill
    if (s.phase === 'swap') {
        const six = [...s.hands[seat]!, ...s.up[seat]!]
        return { kind: 'ready', up: (smart ? six.sort((a, b) => keep(b) - keep(a)) : s.up[seat]!).slice(0, 3) }
    }
    if (zoneOf(s, seat) === 'down') return { kind: 'flip', index: Math.floor(rng() * s.down[seat]!.length) }
    if (smart) return choose(s, seat)
    const legal = legalCards(s, seat)
    return legal.length ? { kind: 'play', cards: [legal[Math.floor(rng() * legal.length)]!] } : { kind: 'take' }
}

const isCard = (v: unknown): v is CardId => typeof v === 'string' && v.length <= 8
const isCards = (v: unknown): v is CardId[] => Array.isArray(v) && v.length <= 4 && v.every(isCard)

export const shed: GameDef<Shed, ShedMove, ShedView> = {
    id: 'shed',
    name: 'Shed',
    seats: { min: 2, max: MAX_PLAYERS, fill: 4 },
    deal: (players, roundNo, rng) => deal(players, roundNo, rng),
    actors: s => (s.phase === 'swap' ? s.ready.flatMap((r, i) => (r ? [] : [i])) : turnOf(s) < 0 ? [] : [s.turn]),
    apply: (s, seat, m) => apply(s, seat, m),
    bot,
    pause: s => (s.phase === 'show' ? SHOW_MS : null),
    resume,
    outcome,
    matchOver,
    done: (s, seat) => !holds(s, seat),
    key: (s, seat) => (s.phase === 'swap' ? `swap.${s.ready[seat]}` : `${s.phase}.${s.turns}.${s.turn}`),
    hand: (s, seat) => s.hands[seat] ?? [],
    view: (s, seat) => ({
        phase: s.phase, turn: s.phase === 'show' ? s.turn : turnOf(s), ready: [...s.ready], up: s.up.map(u => [...u]),
        down: s.down.map(d => d.length), stock: s.stock.length, top: s.pile.slice(-4), topBy: s.by.slice(-4), pile: s.pile.length,
        show: s.show, burned: s.burned, out: [...s.out], zone: seat >= 0 ? zoneOf(s, seat) : 'hand', legal: legalCards(s, seat),
        canTake: turnOf(s) === seat && seat >= 0 && zoneOf(s, seat) !== 'down' && !!s.pile.length && !legalCards(s, seat).length,
    }),
    clean(m) {
        if (!m || typeof m !== 'object') return null
        const { kind, up, cards, index } = m as Record<string, unknown>
        if (kind === 'take') return { kind }
        if (kind === 'ready') return isCards(up) ? { kind, up } : null
        if (kind === 'play') return isCards(cards) ? { kind, cards } : null
        return kind === 'flip' && (index === 0 || index === 1 || index === 2) ? { kind, index } : null
    },
}
