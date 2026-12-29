/**
 * Hearts, four players. Standard rules:
 * - 13 cards each. Before play, pass three cards: left, right, across, then a
 *   round with no pass, and repeat.
 * - The two of clubs leads the first trick. Follow suit if you can. The highest
 *   card of the suit led takes the trick.
 * - No heart and no queen of spades on the first trick, unless you hold nothing else.
 * - Hearts cannot be led until one has been played, unless you hold only hearts.
 * - Each heart taken is 1 point, the queen of spades 13. Lowest score wins.
 * - Taking all 26 ("shooting the moon") scores 0, and 26 to everyone else.
 * - A match ends once someone reaches 100 and one player alone is lowest.
 */
import { makeDeck, rankOf, shuffle, suitOf, type CardId, type Rng, type Suit } from '../cards/deck'
import type { GameDef, Outcome } from '../cards/game'

export const PLAYERS = 4
export const MATCH_POINTS = 100
export const TRICK_PAUSE_MS = 1300
export const QUEEN: CardId = 'S-Q-0'
export const TWO: CardId = 'C-2-0'
/** Seats to the left that the cards go: left, right, across, keep. */
const PASS = [1, 3, 2, 0]

export interface Played { seat: number; card: CardId }
export interface Hearts {
    phase: 'pass' | 'play' | 'trick' | 'over'
    hands: CardId[][]
    /** 0 left, 1 right, 2 across, 3 no pass. */
    passDir: number
    passed: (CardId[] | null)[]
    received: CardId[][]
    turn: number
    trick: Played[]
    /** Who takes the trick on the table. */
    taker: number | null
    trickNo: number
    broken: boolean
    taken: number[]
}
export type HeartsMove = { kind: 'give'; cards: CardId[] } | { kind: 'play'; card: CardId }

export interface HeartsView {
    phase: Hearts['phase']
    passDir: number
    gave: boolean[]
    turn: number
    trick: Played[]
    taker: number | null
    trickNo: number
    broken: boolean
    taken: number[]
    /** The cards you may play now. */
    legal: CardId[]
    /** The three you were passed, until you play your first card. */
    received: CardId[]
}

const ORDER = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
export const high = (c: CardId): number => ORDER.indexOf(rankOf(c))
export const pointsOf = (c: CardId): number => (suitOf(c) === 'H' ? 1 : c === QUEEN ? 13 : 0)

export function legalCards(s: Hearts, seat: number): CardId[] {
    const hand = s.hands[seat] ?? []
    if (s.phase !== 'play' || s.turn !== seat) return []
    const led = s.trick[0] && suitOf(s.trick[0].card)
    if (!led) {
        if (s.trickNo === 0) return hand.filter(c => c === TWO)
        const plain = hand.filter(c => suitOf(c) !== 'H')
        return !s.broken && plain.length ? plain : [...hand]
    }
    const follow = hand.filter(c => suitOf(c) === led)
    if (follow.length) return follow
    if (s.trickNo === 0) {
        const clean = hand.filter(c => !pointsOf(c))
        if (clean.length) return clean
    }
    return [...hand]
}

function deal(_players: number, roundNo: number, rng: Rng): Hearts {
    const deck = shuffle(makeDeck(), rng)
    const s: Hearts = {
        phase: 'pass', hands: [0, 1, 2, 3].map(i => deck.slice(i * 13, i * 13 + 13)), passDir: roundNo % 4,
        passed: [null, null, null, null], received: [[], [], [], []], turn: 0, trick: [], taker: null,
        trickNo: 0, broken: false, taken: [0, 0, 0, 0],
    }
    if (s.passDir === 3) begin(s)
    return s
}

function begin(s: Hearts): void {
    s.phase = 'play'
    s.turn = s.hands.findIndex(h => h.includes(TWO))
}

function swap(s: Hearts): void {
    const step = PASS[s.passDir]!
    s.hands = s.hands.map((h, i) => h.filter(c => !s.passed[i]!.includes(c)))
    for (let i = 0; i < PLAYERS; i++) {
        const to = (i + step) % PLAYERS
        s.received[to] = [...s.passed[i]!]
        s.hands[to]!.push(...s.passed[i]!)
    }
    begin(s)
}

function apply(s: Hearts, seat: number, m: HeartsMove): boolean {
    const hand = s.hands[seat]
    if (!hand) return false
    if (m.kind === 'give') {
        if (s.phase !== 'pass' || s.passed[seat]) return false
        if (m.cards.length !== 3 || new Set(m.cards).size !== 3 || !m.cards.every(c => hand.includes(c))) return false
        s.passed[seat] = [...m.cards]
        if (s.passed.every(Boolean)) swap(s)
        return true
    }
    if (!legalCards(s, seat).includes(m.card)) return false
    hand.splice(hand.indexOf(m.card), 1)
    s.received[seat] = []
    s.trick.push({ seat, card: m.card })
    if (suitOf(m.card) === 'H') s.broken = true
    if (s.trick.length < PLAYERS) s.turn = (seat + 1) % PLAYERS
    else {
        const led = suitOf(s.trick[0]!.card)
        s.taker = s.trick.filter(p => suitOf(p.card) === led).sort((a, b) => high(b.card) - high(a.card))[0]!.seat
        s.phase = 'trick'
    }
    return true
}

function resume(s: Hearts): void {
    if (s.phase !== 'trick') return
    const taker = s.taker!
    s.taken[taker]! += s.trick.reduce((n, p) => n + pointsOf(p.card), 0)
    s.trick = []
    s.taker = null
    s.trickNo++
    s.turn = taker
    s.phase = s.hands.every(h => !h.length) ? 'over' : 'play'
}

function outcome(s: Hearts): Outcome | null {
    if (s.phase !== 'over') return null
    const moon = s.taken.indexOf(26)
    const points = moon < 0 ? [...s.taken] : s.taken.map((_, i) => (i === moon ? 0 : 26))
    const low = Math.min(...points)
    return { points, winners: points.flatMap((p, i) => (p === low ? [i] : [])), note: moon < 0 ? undefined : 'Shot the moon!' }
}

function matchOver(totals: number[]): number[] | null {
    if (Math.max(...totals) < MATCH_POINTS) return null
    const low = Math.min(...totals)
    const best = totals.flatMap((p, i) => (p === low ? [i] : []))
    return best.length === 1 ? best : null
}

// --- The computer player. It reads its own hand and the cards on the table only. ---

const isSuit = (s: Suit) => (c: CardId) => suitOf(c) === s
const highest = (cards: CardId[]): CardId => cards.reduce((a, b) => (high(b) > high(a) ? b : a))
const lowest = (cards: CardId[]): CardId => cards.reduce((a, b) => (high(b) < high(a) ? b : a))

/** Three cards it would rather not hold. */
export function toPass(hand: CardId[]): CardId[] {
    const count = (s: Suit) => hand.filter(isSuit(s)).length
    const spades = count('S')
    const worth = (c: CardId): number => {
        const suit = suitOf(c)
        // With few spades, the queen and the cards above her are a trap.
        if (suit === 'S') return (c === QUEEN || high(c) > high(QUEEN)) && spades < 5 ? 40 + high(c) : high(c) - 6
        const short = (suit === 'C' || suit === 'D') && count(suit) <= 3 ? 8 : 0
        return high(c) + (suit === 'H' ? 4 : 0) + short - (c === TWO ? 3 : 0)
    }
    return [...hand].sort((a, b) => worth(b) - worth(a)).slice(0, 3)
}

function choose(s: Hearts, seat: number): CardId {
    const legal = legalCards(s, seat)
    const hand = s.hands[seat]!
    if (!s.trick.length) {
        const holdsQueen = hand.some(c => suitOf(c) === 'S' && high(c) >= high(QUEEN))
        // Low spades flush the queen out of someone else's hand.
        const flush = legal.filter(c => suitOf(c) === 'S' && high(c) < high(QUEEN))
        if (!holdsQueen && flush.length) return lowest(flush)
        const safe = legal.filter(c => c !== QUEEN)
        return lowest(safe.length ? safe : legal)
    }
    const led = suitOf(s.trick[0]!.card)
    const best = highest(s.trick.map(p => p.card).filter(isSuit(led)))
    if (suitOf(legal[0]!) !== led || !legal.every(isSuit(led))) {
        // Cannot follow: get rid of the worst.
        if (legal.includes(QUEEN)) return QUEEN
        const bigSpade = legal.filter(c => suitOf(c) === 'S' && high(c) > high(QUEEN))
        if (bigSpade.length) return highest(bigSpade)
        const hearts = legal.filter(isSuit('H'))
        return highest(hearts.length ? hearts : legal)
    }
    const under = legal.filter(c => high(c) < high(best))
    const points = s.trick.some(p => pointsOf(p.card))
    if (led === 'S' && under.includes(QUEEN)) return QUEEN
    if (s.trick.length === PLAYERS - 1 && !points) {
        const free = legal.filter(c => c !== QUEEN)
        return highest(free.length ? free : legal)
    }
    if (under.length) return highest(under)
    const notQueen = legal.filter(c => c !== QUEEN)
    return s.trick.length === PLAYERS - 1 ? highest(notQueen.length ? notQueen : legal) : lowest(notQueen.length ? notQueen : legal)
}

function bot(s: Hearts, seat: number, skill: number, rng: Rng): HeartsMove {
    const smart = rng() < skill
    if (s.phase === 'pass') {
        return { kind: 'give', cards: smart ? toPass(s.hands[seat]!) : shuffle([...s.hands[seat]!], rng).slice(0, 3) }
    }
    const legal = legalCards(s, seat)
    return { kind: 'play', card: smart ? choose(s, seat) : legal[Math.floor(rng() * legal.length)]! }
}

const isCard = (v: unknown): v is CardId => typeof v === 'string' && v.length <= 8

export const hearts: GameDef<Hearts, HeartsMove, HeartsView> = {
    id: 'hearts',
    name: 'Hearts',
    seats: { min: PLAYERS, max: PLAYERS },
    deal,
    actors: s => (s.phase === 'pass' ? [0, 1, 2, 3].filter(i => !s.passed[i]) : s.phase === 'play' ? [s.turn] : []),
    apply: (s, seat, m) => apply(s, seat, m),
    bot,
    pause: s => (s.phase === 'trick' ? TRICK_PAUSE_MS : null),
    resume,
    outcome,
    matchOver,
    key: s => `${s.phase}.${s.trickNo}.${s.trick.length}`,
    hand: (s, seat) => s.hands[seat] ?? [],
    view: (s, seat) => ({
        phase: s.phase, passDir: s.passDir, gave: s.passed.map(Boolean), turn: s.turn, trick: s.trick.map(p => ({ ...p })),
        taker: s.taker, trickNo: s.trickNo, broken: s.broken, taken: [...s.taken],
        legal: legalCards(s, seat), received: s.phase === 'pass' ? [] : [...(s.received[seat] ?? [])],
    }),
    clean(m) {
        if (!m || typeof m !== 'object') return null
        const { kind, card, cards } = m as Record<string, unknown>
        if (kind === 'play') return isCard(card) ? { kind, card } : null
        if (kind === 'give' && Array.isArray(cards) && cards.length === 3 && cards.every(isCard)) return { kind, cards: cards as CardId[] }
        return null
    },
}
