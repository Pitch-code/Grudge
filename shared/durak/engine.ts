/**
 * Durak ("fool"), the throw-in game (podkidnoy), 2 to 6 players, 36 cards (6 to Ace).
 * - Six cards each. The bottom card of the stock shows the trump suit.
 * - The attacker leads a card. The defender beats it with a higher card of the
 *   same suit or any trump (a trump only by a higher trump), or takes it.
 * - Once the defender has answered, everyone else may add cards of a rank that
 *   is already on the table, attacker first then clockwise. A bout has at most
 *   six attack cards, and never more than the defender held when it began.
 * - A defender who beats everything attacks next. A defender who takes picks up
 *   the whole table and misses the turn; others may still add cards first.
 * - After each bout hands are filled to six: attacker first, defender last.
 * - With the stock gone, players who empty their hands are out. The last one
 *   holding cards is the durak. If the last cards go together, nobody is.
 * - The lowest trump starts the first deal; after that the durak is attacked.
 */
import { rankOf, shuffle, suitOf, type CardId, type Rng, type Suit } from '../cards/deck'
import type { GameDef, Outcome } from '../cards/game'

export const HAND = 6
export const MAX_ATTACK = 6
export const MAX_PLAYERS = 6
export const SHOW_MS = 1100
/** A match ends when someone has been the durak this often. */
export const STRIKES = 3

const RANKS36 = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']
const SUITS4: Suit[] = ['S', 'H', 'C', 'D']
export const deck36 = (): CardId[] => SUITS4.flatMap(s => RANKS36.map(r => `${s}-${r}-0`))
export const power = (c: CardId): number => RANKS36.indexOf(rankOf(c))

/** `on` beaten by `card`? */
export const beats = (card: CardId, on: CardId, trump: Suit): boolean =>
    suitOf(card) === suitOf(on) ? power(card) > power(on) : suitOf(card) === trump

export interface Pair { a: CardId; by: number; d: CardId | null }
export interface Durak {
    /** attack: lead a card. defend: answer it. more: others may add. show: the bout is settled. */
    phase: 'attack' | 'defend' | 'more' | 'show' | 'over'
    players: number
    hands: CardId[][]
    /** Drawn from the front; the last card is the face-up trump. */
    stock: CardId[]
    trump: Suit
    table: Pair[]
    attacker: number
    defender: number
    /** The seat that may add, while phase is 'more'. */
    adder: number
    taking: boolean
    /** Who has said they have nothing more, since the last card was added. */
    done: boolean[]
    /** Attack cards allowed this bout. */
    limit: number
    bout: number
    discarded: number
    /** Seats that have got rid of every card, in order. */
    out: number[]
}
export type DurakMove = { kind: 'play'; card: CardId } | { kind: 'take' } | { kind: 'done' }

export interface DurakView {
    phase: Durak['phase']
    trump: Suit
    /** The face-up card at the bottom of the stock, while it is there. */
    trumpCard: CardId | null
    stock: number
    table: Pair[]
    attacker: number
    defender: number
    turn: number
    taking: boolean
    discarded: number
    out: number[]
    legal: CardId[]
    canTake: boolean
    canDone: boolean
}

const inPlay = (s: Durak, seat: number): boolean => !!s.hands[seat]!.length || !!s.stock.length
/** The next seat clockwise, from `seat` itself or after it, that is still in. */
function nextIn(s: Durak, seat: number): number {
    for (let k = 0; k < s.players; k++) {
        const i = (seat + k) % s.players
        if (inPlay(s, i)) return i
    }
    return seat % s.players
}

function turnOf(s: Durak): number {
    if (s.phase === 'attack') return s.attacker
    if (s.phase === 'defend') return s.defender
    if (s.phase === 'more') return s.adder
    return -1
}

const unbeaten = (s: Durak): Pair | undefined => s.table.find(p => !p.d)
const ranksDown = (s: Durak): Set<string> => new Set(s.table.flatMap(p => (p.d ? [rankOf(p.a), rankOf(p.d)] : [rankOf(p.a)])))

export function legalCards(s: Durak, seat: number): CardId[] {
    const hand = s.hands[seat] ?? []
    if (turnOf(s) !== seat) return []
    if (s.phase === 'attack') return [...hand]
    if (s.phase === 'defend') {
        const on = unbeaten(s)!.a
        return hand.filter(c => beats(c, on, s.trump))
    }
    const down = ranksDown(s)
    return hand.filter(c => down.has(rankOf(c)))
}

function deal(players: number, _roundNo: number, rng: Rng, loser: number): Durak {
    const cards = shuffle(deck36(), rng)
    const hands = Array.from({ length: players }, (_, i) => cards.slice(i * HAND, (i + 1) * HAND))
    const stock = cards.slice(players * HAND)
    // With six players the whole pack is dealt, and the last card dealt names the trump.
    const trump = suitOf(cards[cards.length - 1]!)
    let attacker = 0
    if (loser >= 0 && loser < players) attacker = (loser - 1 + players) % players
    else {
        let best = 99
        hands.forEach((h, i) => h.forEach(c => { if (suitOf(c) === trump && power(c) < best) { best = power(c); attacker = i } }))
    }
    const defender = (attacker + 1) % players
    return {
        phase: 'attack', players, hands, stock, trump, table: [], attacker, defender, adder: attacker, taking: false,
        done: Array(players).fill(false), limit: MAX_ATTACK, bout: 0, discarded: 0, out: [],
    }
}

/** After a card or a pass: who speaks next, or is the bout settled? */
function ask(s: Durak): void {
    const full = s.table.length >= s.limit
    if (!full) {
        for (let k = 0; k < s.players; k++) {
            const i = (s.attacker + k) % s.players
            if (i === s.defender || s.done[i]) continue
            const down = ranksDown(s)
            if (s.hands[i]!.some(c => down.has(rankOf(c)))) { s.phase = 'more'; s.adder = i; return }
        }
    }
    s.phase = 'show'
}

function play(s: Durak, seat: number, card: CardId): void {
    const hand = s.hands[seat]!
    hand.splice(hand.indexOf(card), 1)
    if (!hand.length && !s.stock.length) s.out.push(seat)
}

function apply(s: Durak, seat: number, m: DurakMove): boolean {
    if (turnOf(s) !== seat) return false
    if (m.kind === 'take') {
        if (s.phase !== 'defend') return false
        s.taking = true
        s.done.fill(false)
        ask(s)
        return true
    }
    if (m.kind === 'done') {
        if (s.phase !== 'more') return false
        s.done[seat] = true
        ask(s)
        return true
    }
    if (!legalCards(s, seat).includes(m.card)) return false
    if (s.phase === 'attack') {
        s.limit = Math.min(MAX_ATTACK, s.hands[s.defender]!.length)
        play(s, seat, m.card)
        s.table.push({ a: m.card, by: seat, d: null })
        s.phase = 'defend'
    } else if (s.phase === 'defend') {
        unbeaten(s)!.d = m.card
        play(s, seat, m.card)
        s.done.fill(false)
        if (!s.hands[seat]!.length) s.phase = 'show'
        else ask(s)
    } else {
        play(s, seat, m.card)
        s.table.push({ a: m.card, by: seat, d: null })
        s.done.fill(false)
        if (s.taking) ask(s)
        else s.phase = 'defend'
    }
    return true
}

/** Clears the table, fills the hands and passes the attack on. */
function resume(s: Durak): void {
    if (s.phase !== 'show') return
    const cards = s.table.flatMap(p => (p.d ? [p.a, p.d] : [p.a]))
    if (s.taking) s.hands[s.defender]!.push(...cards)
    else s.discarded += cards.length

    // Attacker first, then the others clockwise, the defender last.
    const order = Array.from({ length: s.players }, (_, k) => (s.attacker + k) % s.players).filter(i => i !== s.defender)
    order.push(s.defender)
    for (const i of order) while (s.hands[i]!.length < HAND && s.stock.length) s.hands[i]!.push(s.stock.shift()!)
    for (const i of order) if (!s.hands[i]!.length && !s.stock.length && !s.out.includes(i)) s.out.push(i)

    const took = s.taking
    s.table = []
    s.taking = false
    s.done.fill(false)
    s.bout++
    if (s.hands.filter((_, i) => inPlay(s, i)).length <= 1) { s.phase = 'over'; return }
    s.attacker = nextIn(s, took ? s.defender + 1 : s.defender)
    s.defender = nextIn(s, s.attacker + 1)
    s.adder = s.attacker
    s.limit = MAX_ATTACK
    s.phase = 'attack'
}

function outcome(s: Durak): Outcome | null {
    if (s.phase !== 'over') return null
    const durak = s.hands.findIndex(h => h.length)
    const seats = Array.from({ length: s.players }, (_, i) => i)
    const rank = seats.map(i => (i === durak ? s.players : s.out.indexOf(i) + 1))
    if (durak < 0) return { points: seats.map(() => 0), winners: seats, rank, note: 'The last cards went together. Nobody is the durak.' }
    return { points: seats.map(i => (i === durak ? 1 : 0)), winners: seats.filter(i => i !== durak), loser: durak, rank }
}

function matchOver(totals: number[]): number[] | null {
    if (Math.max(...totals) < STRIKES) return null
    const low = Math.min(...totals)
    return totals.flatMap((p, i) => (p === low ? [i] : []))
}

// --- The computer player. It reads its own hand, the table and the size of the stock. ---

/** How much it wants to keep a card. */
const worth = (s: Durak, c: CardId): number => power(c) + (suitOf(c) === s.trump ? 10 : 0)
const cheapest = (s: Durak, cards: CardId[]): CardId => cards.reduce((a, b) => (worth(s, b) < worth(s, a) ? b : a))

function choose(s: Durak, seat: number): DurakMove {
    const legal = legalCards(s, seat)
    const hand = s.hands[seat]!
    if (s.phase === 'attack') {
        // Among equal cards, lead a rank it holds twice, so there is something to add.
        const held = (c: CardId) => hand.filter(x => rankOf(x) === rankOf(c)).length
        return { kind: 'play', card: [...legal].sort((a, b) => worth(s, a) - held(a) * 0.5 - (worth(s, b) - held(b) * 0.5))[0]! }
    }
    if (s.phase === 'defend') {
        if (!legal.length) return { kind: 'take' }
        const card = cheapest(s, legal)
        // Early on a high trump is worth more than the few cards it would save.
        const dear = suitOf(card) === s.trump && power(card) >= 5 && suitOf(unbeaten(s)!.a) !== s.trump
        if (dear && s.stock.length > 8 && s.table.length <= 2) return { kind: 'take' }
        return { kind: 'play', card }
    }
    if (!legal.length) return { kind: 'done' }
    const card = cheapest(s, legal)
    const limit = s.stock.length ? (s.taking ? 9 : 7) : 99
    return worth(s, card) < limit ? { kind: 'play', card } : { kind: 'done' }
}

function bot(s: Durak, seat: number, skill: number, rng: Rng): DurakMove {
    if (rng() < skill) return choose(s, seat)
    const legal = legalCards(s, seat)
    const moves: DurakMove[] = legal.map(card => ({ kind: 'play', card }))
    if (s.phase === 'defend') moves.push({ kind: 'take' })
    if (s.phase === 'more') moves.push({ kind: 'done' })
    return moves[Math.floor(rng() * moves.length)]!
}

export const durak: GameDef<Durak, DurakMove, DurakView> = {
    id: 'durak',
    name: 'Durak',
    seats: { min: 2, max: MAX_PLAYERS, fill: 4 },
    deal,
    actors: s => (turnOf(s) < 0 ? [] : [turnOf(s)]),
    apply: (s, seat, m) => apply(s, seat, m),
    bot,
    pause: s => (s.phase === 'show' ? SHOW_MS : null),
    resume,
    outcome,
    matchOver,
    key: s => `${s.bout}.${s.phase}.${turnOf(s)}.${s.table.length}.${s.table.filter(p => p.d).length}.${s.done.filter(Boolean).length}`,
    hand: (s, seat) => s.hands[seat] ?? [],
    view: (s, seat) => ({
        phase: s.phase, trump: s.trump, trumpCard: s.stock[s.stock.length - 1] ?? null, stock: s.stock.length,
        table: s.table.map(p => ({ ...p })), attacker: s.attacker, defender: s.defender, turn: turnOf(s), taking: s.taking,
        discarded: s.discarded, out: [...s.out], legal: legalCards(s, seat),
        canTake: s.phase === 'defend' && s.defender === seat, canDone: s.phase === 'more' && s.adder === seat,
    }),
    clean(m) {
        if (!m || typeof m !== 'object') return null
        const { kind, card } = m as Record<string, unknown>
        if (kind === 'take' || kind === 'done') return { kind }
        return kind === 'play' && typeof card === 'string' && card.length <= 8 ? { kind, card } : null
    },
}
