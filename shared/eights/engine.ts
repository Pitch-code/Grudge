/**
 * Crazy Eights: the rules of one round. Pure and synchronous, shared by the
 * website (bot games) and the game server (online tables), so both follow
 * exactly the same rules.
 *
 * Classic: match the top card's suit or rank. An eight goes on anything and
 * names the next suit. No playable card means drawing until there is one. When
 * the draw pile runs out the played cards, except the top one, are shuffled
 * into a new pile, up to three times a round; with nothing left to draw the
 * player passes. The limit matters: with most of the deck in people's hands,
 * the same few cards could otherwise go round for ever.
 *
 * Action adds the common house rules: a queen skips the next player, an ace
 * reverses direction, and a two makes the next player draw two unless they
 * answer with another two.
 */

export type Suit = 'S' | 'H' | 'D' | 'C'
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K'
/** `<suit>-<rank>-<deck>`, unique even when two decks are in play. */
export type CardId = string
export type Mode = 'classic' | 'action'
export type Rng = () => number

export const SUITS: readonly Suit[] = ['S', 'H', 'C', 'D']
export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const MAX_RESHUFFLES = 3

export const suitOf = (c: CardId): Suit => c.split('-')[0] as Suit
export const rankOf = (c: CardId): Rank => c.split('-')[1] as Rank

export function points(c: CardId): number {
    const r = rankOf(c)
    if (r === '8') return 50
    if (r === 'A') return 1
    if (r === '10' || r === 'J' || r === 'Q' || r === 'K') return 10
    return Number(r)
}
export const handPoints = (h: readonly CardId[]): number => h.reduce((n, c) => n + points(c), 0)

export interface Player { id: string; hand: CardId[] }

export type Move =
    | { kind: 'play'; card: CardId; suit?: Suit }
    | { kind: 'draw' }
    | { kind: 'pass' }

/** What just happened, for the screen to show. */
export interface Happened {
    by: string
    kind: 'play' | 'draw' | 'pass' | 'penalty'
    card?: CardId
    /** The suit an eight named. */
    suit?: Suit
    /** Cards drawn. */
    count?: number
    effect?: 'skip' | 'reverse' | 'draw2'
    /** Who a queen skipped. */
    target?: string
    reshuffled?: boolean
}

export interface Round {
    mode: Mode
    players: Player[]
    turn: number
    dir: 1 | -1
    stock: CardId[]
    /** The last card is the one on show. */
    discard: CardId[]
    /** The suit to follow: the top card's own, or the one an eight named. */
    suit: Suit
    /** Cards the player on turn owes to the twos (action rules). */
    pending: number
    /** Cards drawn so far this turn. */
    drawn: number
    /** Passes in a row. Everyone passing blocks the round. */
    passes: number
    /** Times the played cards have been shuffled back in. */
    reshuffles: number
    over: boolean
    winners: string[]
    blocked: boolean
    last: Happened | null
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
    const a = [...items]
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        const t = a[i]!
        a[i] = a[j]!
        a[j] = t
    }
    return a
}

export function newDeck(decks = 1): CardId[] {
    const out: CardId[] = []
    for (let d = 0; d < decks; d++) for (const s of SUITS) for (const r of RANKS) out.push(`${s}-${r}-${d}`)
    return out
}

/** Seven cards each for two players, five for more. A second deck joins at six players. */
export function deal(ids: readonly string[], mode: Mode, first: number, rng: Rng): Round {
    if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS) throw new Error('bad player count')
    const stock = shuffle(newDeck(ids.length > 5 ? 2 : 1), rng)
    const each = ids.length === 2 ? 7 : 5
    const players = ids.map(id => ({ id, hand: stock.splice(0, each) }))
    // An eight cannot open the round: it goes back into the middle of the pile.
    let start = stock.pop()!
    while (rankOf(start) === '8') {
        stock.splice(Math.floor(stock.length / 2), 0, start)
        start = stock.pop()!
    }
    return {
        mode, players, turn: ((first % ids.length) + ids.length) % ids.length, dir: 1,
        stock, discard: [start], suit: suitOf(start),
        pending: 0, drawn: 0, passes: 0, reshuffles: 0, over: false, winners: [], blocked: false, last: null,
    }
}

export const topOf = (r: Pick<Round, 'discard'>): CardId => r.discard[r.discard.length - 1]!

/** May this card go on that one? The screen asks the same question. */
export function fits(card: CardId, top: CardId, suit: Suit, pending: number): boolean {
    if (pending > 0) return rankOf(card) === '2'
    return rankOf(card) === '8' || suitOf(card) === suit || rankOf(card) === rankOf(top)
}
export const playable = (r: Round, hand: readonly CardId[]): CardId[] =>
    hand.filter(c => fits(c, topOf(r), r.suit, r.pending))

/** Cards that can still be drawn, counting the played ones that would be reshuffled. */
export const drawable = (r: Round): number => 
    r.stock.length + (r.reshuffles < MAX_RESHUFFLES ? r.discard.length - 1 : 0)

/**
 * You may draw once even while holding a playable card, for example to keep an
 * eight back. After that a playable card must be played.
 */
export const mayDraw = (r: Round, hand: readonly CardId[]): boolean =>
    drawable(r) > 0 && (r.pending > 0 || r.drawn === 0 || !playable(r, hand).length)
export const mayPass = (r: Round, hand: readonly CardId[]): boolean =>
    drawable(r) === 0 && !playable(r, hand).length

const seatAt = (r: Round, from: number, steps: number): number => {
    const n = r.players.length
    return (((from + steps * r.dir) % n) + n) % n
}

function take(r: Round, n: number, rng: Rng): { cards: CardId[]; reshuffled: boolean } {
    const cards: CardId[] = []
    let reshuffled = false
    while (cards.length < n) {
        if (!r.stock.length) {
            if (r.discard.length < 2 || r.reshuffles >= MAX_RESHUFFLES) break
            r.reshuffles++
            r.stock = shuffle(r.discard.slice(0, -1), rng)
            r.discard = [topOf(r)]
            reshuffled = true
        }
        cards.push(r.stock.pop()!)
    }
    return { cards, reshuffled }
}

function advance(r: Round, steps = 1): void {
    r.turn = seatAt(r, r.turn, steps)
    r.drawn = 0
}

/** Plays a move for the player on turn. Returns false, changing nothing, when it is not legal. */
export function applyMove(r: Round, playerId: string, m: Move, rng: Rng): boolean {
    const me = r.players[r.turn]!
    if (r.over || me.id !== playerId) return false

    if (m.kind === 'play') {
        const at = me.hand.indexOf(m.card)
        if (at < 0 || !fits(m.card, topOf(r), r.suit, r.pending)) return false
        const rank = rankOf(m.card)
        const goesOut = me.hand.length === 1
        if (rank === '8' && !goesOut && !SUITS.includes(m.suit as Suit)) return false
        me.hand.splice(at, 1)
        r.discard.push(m.card)
        r.suit = rank === '8' && m.suit && SUITS.includes(m.suit) ? m.suit : suitOf(m.card)
        r.passes = 0
        r.last = { by: me.id, kind: 'play', card: m.card }
        if (rank === '8') r.last.suit = r.suit
        if (goesOut) {
            r.over = true
            r.winners = [me.id]
            r.pending = 0
            return true
        }
        let steps = 1
        if (r.mode === 'action') {
            if (rank === '2') {
                r.pending += 2
                r.last.effect = 'draw2'
            } else if (rank === 'A') {
                r.dir = r.dir === 1 ? -1 : 1
                r.last.effect = 'reverse'
                // With two players a reverse gives you another turn.
                if (r.players.length === 2) steps = 2
            } else if (rank === 'Q') {
                r.last.effect = 'skip'
                r.last.target = r.players[seatAt(r, r.turn, 1)]!.id
                steps = 2
            }
        }
        advance(r, steps)
        return true
    }

    if (m.kind === 'draw') {
        if (!mayDraw(r, me.hand)) return false
        const owed = r.pending
        const { cards, reshuffled } = take(r, owed || 1, rng)
        me.hand.push(...cards)
        r.passes = 0
        r.last = { by: me.id, kind: owed ? 'penalty' : 'draw', count: cards.length, reshuffled }
        if (owed) {
            r.pending = 0
            advance(r)
        } else {
            r.drawn += 1
            // The very last card did not help: the turn is over.
            if (mayPass(r, me.hand)) advance(r)
        }
        return true
    }

    if (!mayPass(r, me.hand)) return false
    r.passes += 1
    r.pending = 0
    r.last = { by: me.id, kind: 'pass' }
    if (r.passes >= r.players.length) {
        r.over = true
        r.blocked = true
        const low = Math.min(...r.players.map(p => handPoints(p.hand)))
        r.winners = r.players.filter(p => handPoints(p.hand) === low).map(p => p.id)
    } else advance(r)
    return true
}

/** Points each winner takes: everyone else's cards, or the difference when the round is blocked. */
export function roundPoints(r: Round): number {
    if (!r.over || !r.winners.length) return 0
    const low = r.blocked ? Math.min(...r.players.map(p => handPoints(p.hand))) : 0
    const total = r.players
        .filter(p => !r.winners.includes(p.id))
        .reduce((n, p) => n + handPoints(p.hand) - low, 0)
    return Math.floor(total / r.winners.length)
}
