/**
 * 500 Rummy, two to four players, one 52-card pack.
 * - Thirteen cards each for two players, seven for three or four. One card is
 *   turned up to start the discard pile, which stays spread out to be seen.
 * - A turn: draw from the stock, or take a card from anywhere in the discard
 *   pile along with every card above it. The deepest card taken must be melded
 *   or laid off on that same turn, before anything else.
 * - Then meld sets (three or four of a rank) and runs (three or more of a suit
 *   in order, Ace low or high), or lay cards off on anyone's meld. A card
 *   scores for whoever put it down. Then discard one.
 * - The deal ends when someone has no cards left, or when the stock is used up
 *   and the player to move will not or cannot take from the discards.
 * - Cards score their number, J Q K 10, Ace 15 (1 at the bottom of A-2-3).
 *   Each player scores what they put down, minus what is left in their hand.
 *   A match goes to 500.
 */
import { makeDeck, rankOf, shuffle, suitOf, RANKS, type CardId, type Rng } from '../cards/deck'
import type { GameDef, Outcome } from '../cards/game'

export const TARGET = 500
export const SHOW_MS = 4500
/** Daily scores are stored "lower is better" below this, more than any deal can score. */
export const DAILY_MID = 1000
export const handSize = (players: number): number => (players === 2 ? 13 : 7)

/** 1 for an Ace up to 13 for a King. */
const place = (c: CardId): number => RANKS.indexOf(rankOf(c)) + 1
/** What a card is worth in the hand, and in a set. */
export const value = (c: CardId): number => (place(c) === 1 ? 15 : Math.min(10, place(c)))
export const total = (cards: readonly CardId[]): number => cards.reduce((n, c) => n + value(c), 0)

export interface Meld {
    kind: 'set' | 'run'
    /** A run is kept in order, low to high. */
    cards: CardId[]
    /** Which seat put each card down, and what it scored. */
    by: number[]
    pts: number[]
}

export const isSet = (cards: readonly CardId[]): boolean =>
    cards.length >= 3 && cards.length <= 4 && cards.every(c => rankOf(c) === rankOf(cards[0]!))

/** These cards as a run, in order, or null. An Ace goes high if it can. */
export function runOrder(cards: readonly CardId[]): CardId[] | null {
    if (cards.length < 3 || !cards.every(c => suitOf(c) === suitOf(cards[0]!))) return null
    for (const ace of [14, 1]) {
        const at = (c: CardId) => (place(c) === 1 ? ace : place(c))
        const line = [...cards].sort((a, b) => at(a) - at(b))
        if (line.every((c, i) => !i || at(c) === at(line[i - 1]!) + 1)) return line
    }
    return null
}

export const meldKind = (cards: readonly CardId[]): Meld['kind'] | null =>
    new Set(cards).size !== cards.length ? null : isSet(cards) ? 'set' : runOrder(cards) ? 'run' : null

export function fits(m: Pick<Meld, 'kind' | 'cards'>, c: CardId): boolean {
    if (m.cards.includes(c)) return false
    return m.kind === 'set' ? isSet([...m.cards, c]) : runOrder([...m.cards, c]) !== null
}

/** What `c` scores as part of these cards. */
const worth = (kind: Meld['kind'], cards: readonly CardId[], c: CardId): number =>
    kind === 'run' && place(c) === 1 && cards[0] === c ? 1 : value(c)

/** Every meld that can be made from these cards. */
export function meldsIn(cards: readonly CardId[]): CardId[][] {
    const out: CardId[][] = []
    const byRank = new Map<string, CardId[]>()
    for (const c of cards) byRank.set(rankOf(c), [...(byRank.get(rankOf(c)) ?? []), c])
    for (const g of byRank.values()) {
        if (g.length >= 3) out.push(g)
        if (g.length === 4) for (let i = 0; i < 4; i++) out.push(g.filter((_, k) => k !== i))
    }
    for (const suit of new Set(cards.map(suitOf))) {
        const at = new Map<number, CardId>()
        for (const c of cards) if (suitOf(c) === suit) at.set(place(c), c)
        const ace = at.get(1)
        if (ace) at.set(14, ace)
        for (let from = 1; from <= 12; from++) {
            const line: CardId[] = []
            for (let p = from; p <= 14 && at.has(p) && !line.includes(at.get(p)!); p++) {
                line.push(at.get(p)!)
                if (line.length >= 3) out.push([...line])
            }
        }
    }
    return out
}

/** Could `c` go down straight away, holding `hand`? */
export const canUse = (c: CardId, hand: readonly CardId[], melds: readonly Meld[]): boolean =>
    melds.some(m => fits(m, c)) || meldsIn(hand).some(m => m.includes(c))

export interface Ending {
    /** Who went out, or null when the stock ran out. */
    out: number | null
    melded: number[]
    held: number[]
}

export interface Rummy {
    phase: 'draw' | 'play' | 'show' | 'over'
    turn: number
    dealer: number
    hands: CardId[][]
    stock: CardId[]
    /** Oldest first. */
    pile: CardId[]
    melds: Meld[]
    /** The card taken from the pile that still has to go down. */
    must: CardId | null
    turns: number
    steps: number
    /** Who discarded last. */
    by: number
    last: { seat: number; what: RummyMove['kind']; n: number } | null
    end: Ending | null
}

export type RummyMove =
    | { kind: 'draw' }
    | { kind: 'take'; card: CardId }
    | { kind: 'meld'; cards: CardId[] }
    | { kind: 'layoff'; card: CardId; meld: number }
    | { kind: 'discard'; card: CardId }
    | { kind: 'end' }

export function deal(players: number, roundNo: number, rng: Rng): Rummy {
    const stock = shuffle(makeDeck(), rng)
    const hands = Array.from({ length: players }, () => stock.splice(0, handSize(players)))
    const dealer = (roundNo + players - 1) % players
    return {
        phase: 'draw', turn: (dealer + 1) % players, dealer, hands, stock, pile: [stock.pop()!],
        melds: [], must: null, turns: 0, steps: 0, by: dealer, last: null, end: null,
    }
}

const playing = (s: Rummy) => s.phase === 'draw' || s.phase === 'play'

/** The pile cards the player to move may take from. */
export const takeable = (s: Rummy, seat: number): CardId[] =>
    s.pile.filter((c, i) => canUse(c, [...s.hands[seat]!, ...s.pile.slice(i)], s.melds))

export const melded = (s: Rummy, seat: number): number =>
    s.melds.reduce((n, m) => n + m.pts.reduce((a, p, i) => a + (m.by[i] === seat ? p : 0), 0), 0)

function finish(s: Rummy, out: number | null): void {
    s.phase = 'show'
    s.must = null
    s.end = { out, melded: s.hands.map((_, i) => melded(s, i)), held: s.hands.map(total) }
}

export function apply(s: Rummy, seat: number, m: RummyMove): boolean {
    if (!playing(s) || seat !== s.turn) return false
    const hand = s.hands[seat]!
    const drop = (cards: CardId[]) => { s.hands[seat] = s.hands[seat]!.filter(c => !cards.includes(c)) }
    let n = 1
    if (s.phase === 'draw') {
        if (m.kind === 'draw') {
            const card = s.stock.pop()
            if (!card) return false
            hand.push(card)
            s.phase = 'play'
        } else if (m.kind === 'take') {
            const at = s.pile.indexOf(m.card)
            if (at < 0 || !takeable(s, seat).includes(m.card)) return false
            const taken = s.pile.splice(at)
            n = taken.length
            hand.push(...taken)
            s.must = m.card
            s.phase = 'play'
        } else if (m.kind === 'end' && !s.stock.length) finish(s, null)
        else return false
    } else if (m.kind === 'meld') {
        const cards = m.cards
        const kind = meldKind(cards)
        if (!kind || !cards.every(c => hand.includes(c)) || (s.must && !cards.includes(s.must))) return false
        const line = kind === 'run' ? runOrder(cards)! : [...cards]
        s.melds.push({ kind, cards: line, by: line.map(() => seat), pts: line.map(c => worth(kind, line, c)) })
        drop(cards)
        n = cards.length
        s.must = null
    } else if (m.kind === 'layoff') {
        const meld = s.melds[m.meld]
        if (!meld || !hand.includes(m.card) || !fits(meld, m.card) || (s.must && s.must !== m.card)) return false
        const line = meld.kind === 'run' ? runOrder([...meld.cards, m.card])! : [...meld.cards, m.card]
        const was = new Map(meld.cards.map((c, i) => [c, { by: meld.by[i]!, pts: meld.pts[i]! }]))
        was.set(m.card, { by: seat, pts: worth(meld.kind, line, m.card) })
        meld.cards = line
        meld.by = line.map(c => was.get(c)!.by)
        meld.pts = line.map(c => was.get(c)!.pts)
        drop([m.card])
        s.must = null
    } else if (m.kind === 'discard') {
        if (s.must || !hand.includes(m.card)) return false
        drop([m.card])
        s.pile.push(m.card)
        s.by = seat
    } else return false

    s.steps++
    s.last = { seat, what: m.kind, n }
    if (s.phase === 'play') {
        if (!s.hands[seat]!.length) finish(s, seat)
        else if (m.kind === 'discard') {
            s.turns++
            s.turn = (s.turn + 1) % s.hands.length
            s.phase = 'draw'
        }
    }
    return true
}

/** The most valuable single thing to put down, or null. */
function bestDown(hand: CardId[], melds: readonly Meld[], must: CardId | null): RummyMove | null {
    let best: RummyMove | null = null
    let high = 0
    for (const cards of meldsIn(hand)) {
        if (must && !cards.includes(must)) continue
        // Longer first, so a whole run goes down at once.
        const n = total(cards) + cards.length * 20
        if (n > high) { high = n; best = { kind: 'meld', cards } }
    }
    if (best) return best
    for (const c of must ? [must] : hand) {
        const at = melds.findIndex(m => fits(m, c))
        if (at >= 0 && value(c) > high) { high = value(c); best = { kind: 'layoff', card: c, meld: at } }
    }
    return best
}

/** Points that could go down from a hand, minus what would be left in it. */
function outlook(hand: CardId[], melds: readonly Meld[], must: CardId | null): number {
    const rest = new Set(hand)
    const table = melds.map(m => ({ ...m }))
    let down = 0
    let need = must
    for (;;) {
        const m = bestDown([...rest], table, need)
        if (m?.kind === 'meld') {
            const kind = meldKind(m.cards)!
            table.push({ kind, cards: m.cards, by: [], pts: [] })
            for (const c of m.cards) rest.delete(c)
            down += total(m.cards)
        } else if (m?.kind === 'layoff') {
            table[m.meld] = { ...table[m.meld]!, cards: [...table[m.meld]!.cards, m.card] }
            rest.delete(m.card)
            down += value(m.card)
        } else break
        need = null
    }
    return down - total([...rest]) * 0.6
}

/** How close a loose card is to being part of something. */
const hope = (c: CardId, hand: CardId[]): number =>
    hand.filter(o => o !== c && rankOf(o) === rankOf(c)).length * 2
    + hand.filter(o => o !== c && suitOf(o) === suitOf(c) && Math.abs(place(o) - place(c)) <= 2).reduce((n, o) => n + 3 - Math.abs(place(o) - place(c)), 0)

export function bot(s: Rummy, seat: number, skill: number, rng: Rng): RummyMove {
    const hand = s.hands[seat]!
    if (s.phase === 'draw') {
        let take: CardId | null = null
        // With no stock left, any take that does not lose ground beats ending the deal.
        let high = outlook(hand, s.melds, null) + (s.stock.length ? 8 : 0)
        if (rng() < skill || !s.stock.length) {
            for (const c of takeable(s, seat)) {
                const n = outlook([...hand, ...s.pile.slice(s.pile.indexOf(c))], s.melds, c)
                if (n > high) { high = n; take = c }
            }
        }
        if (take) return { kind: 'take', card: take }
        return { kind: s.stock.length ? 'draw' : 'end' }
    }
    const down = bestDown(hand, s.melds, s.must)
    if (down) return down
    const rank = hand.map(c => ({ c, n: value(c) - hope(c, hand) * 4 + rng() * (1 - skill) * 20 })).sort((a, b) => b.n - a.n)
    return { kind: 'discard', card: rank[0]!.c }
}

export function outcome(s: Rummy): Outcome | null {
    if (s.phase !== 'over' || !s.end) return null
    const points = s.end.melded.map((n, i) => n - s.end!.held[i]!)
    const top = Math.max(...points)
    return {
        points,
        winners: points.flatMap((p, i) => (p === top ? [i] : [])),
        daily: points.map(p => DAILY_MID - p),
        note: s.end.out === null ? 'The draw pile ran out.' : 'A player got rid of every card.',
    }
}

export function matchOver(totals: number[]): number[] | null {
    const top = Math.max(...totals)
    const best = totals.flatMap((p, i) => (p === top ? [i] : []))
    return top >= TARGET && best.length === 1 ? best : null
}

export interface RummyView {
    phase: Rummy['phase']
    /** -1 when nobody is to move. */
    turn: number
    dealer: number
    stock: number
    pile: CardId[]
    by: number
    melds: Meld[]
    last: Rummy['last']
    canStock: boolean
    canEnd: boolean
    takeable: CardId[]
    must: CardId | null
    /** Points each seat has on the table. */
    down: number[]
    end: Ending | null
}

const isCard = (c: unknown): c is CardId => typeof c === 'string' && c.length <= 8

export const rummy: GameDef<Rummy, RummyMove, RummyView> = {
    id: 'rummy',
    name: '500 Rummy',
    seats: { min: 2, max: 4, fill: 3 },
    deal: (players, roundNo, rng) => deal(players, roundNo, rng),
    actors: s => (playing(s) ? [s.turn] : []),
    apply: (s, seat, m) => apply(s, seat, m),
    bot,
    pause: s => (s.phase === 'show' ? SHOW_MS : null),
    resume: s => { if (s.phase === 'show') s.phase = 'over' },
    outcome,
    matchOver,
    done: () => false,
    key: s => `${s.turns}.${s.steps}.${s.turn}`,
    hand: (s, seat) => s.hands[seat] ?? [],
    view: (s, seat) => {
        const mine = playing(s) && s.turn === seat
        return {
            phase: s.phase, turn: playing(s) ? s.turn : -1, dealer: s.dealer, stock: s.stock.length,
            pile: [...s.pile], by: s.by, melds: s.melds, last: s.last,
            canStock: mine && s.phase === 'draw' && s.stock.length > 0,
            canEnd: mine && s.phase === 'draw' && !s.stock.length,
            takeable: mine && s.phase === 'draw' ? takeable(s, seat) : [],
            must: mine ? s.must : null,
            down: s.hands.map((_, i) => melded(s, i)),
            end: s.end,
        }
    },
    clean(m) {
        if (!m || typeof m !== 'object') return null
        const { kind, card, cards, meld } = m as Record<string, unknown>
        if (kind === 'draw' || kind === 'end') return { kind }
        if (kind === 'take' || kind === 'discard') return isCard(card) ? { kind, card } : null
        if (kind === 'meld') return Array.isArray(cards) && cards.length <= 13 && cards.every(isCard) ? { kind, cards: [...cards] } : null
        return kind === 'layoff' && isCard(card) && Number.isInteger(meld) ? { kind, card, meld: meld as number } : null
    },
}
