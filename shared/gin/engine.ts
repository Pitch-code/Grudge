/**
 * Gin Rummy, two players, one 52-card pack.
 * - Ten cards each, one face up to start the discard pile. The player who did
 *   not deal may take it; if they pass, the dealer may; if both pass, the
 *   other player draws from the stock.
 * - A turn: draw one card (stock or top discard), then discard one. The card
 *   just taken from the discard pile may not go straight back.
 * - Melds are sets (three or four of a rank) and runs (three or more of a suit
 *   in order, Ace low). Cards outside melds are deadwood: Ace 1, faces 10.
 * - With 10 or less deadwood you may knock as you discard. No deadwood is gin.
 * - After a knock the other player may lay cards off on the knocker's melds,
 *   but not after gin. Gin scores their deadwood plus 25. A knock scores the
 *   difference; if theirs is not higher, they score the difference plus 25.
 * - If only two cards are left in the stock and nobody has knocked, the deal
 *   is void. A match goes to 100.
 */
import { makeDeck, rankOf, shuffle, suitOf, RANKS, type CardId, type Rng } from '../cards/deck'
import type { GameDef, Outcome } from '../cards/game'

export const HAND = 10
export const KNOCK_AT = 10
export const BONUS = 25
export const TARGET = 100
export const SHOW_MS = 6500
/** Two players can pass the discard back and forth for ever; this ends it. */
export const MAX_TURNS = 200
/** Daily scores are stored "lower is better" around this middle, more than any deal can score. */
export const DAILY_MID = 200

/** Ace low: 0 for an Ace up to 12 for a King. */
export const order = (c: CardId): number => RANKS.indexOf(rankOf(c))
export const value = (c: CardId): number => Math.min(10, order(c) + 1)
export const total = (cards: CardId[]): number => cards.reduce((n, c) => n + value(c), 0)

export function isSet(cards: CardId[]): boolean {
    return cards.length >= 3 && cards.length <= 4 && cards.every(c => rankOf(c) === rankOf(cards[0]!))
}
export function isRun(cards: CardId[]): boolean {
    if (cards.length < 3 || !cards.every(c => suitOf(c) === suitOf(cards[0]!))) return false
    const at = cards.map(order).sort((a, b) => a - b)
    return at.every((v, i) => !i || v === at[i - 1]! + 1)
}

/** Every meld that can be made from these cards. */
function allMelds(cards: CardId[]): CardId[][] {
    const out: CardId[][] = []
    const byRank = new Map<string, CardId[]>()
    for (const c of cards) byRank.set(rankOf(c), [...(byRank.get(rankOf(c)) ?? []), c])
    for (const g of byRank.values()) {
        if (g.length >= 3) out.push(g)
        if (g.length === 4) for (let i = 0; i < 4; i++) out.push(g.filter((_, k) => k !== i))
    }
    for (const suit of new Set(cards.map(suitOf))) {
        const line = cards.filter(c => suitOf(c) === suit).sort((a, b) => order(a) - order(b))
        for (let i = 0; i < line.length; i++) {
            for (let j = i + 1; j < line.length && order(line[j]!) === order(line[j - 1]!) + 1; j++) {
                if (j - i >= 2) out.push(line.slice(i, j + 1))
            }
        }
    }
    return out
}

export interface Arrangement { melds: CardId[][]; dead: CardId[] }

/** Every way of setting these cards out in melds. */
function arrangements(cards: CardId[]): Arrangement[] {
    const melds = allMelds(cards)
    const out: Arrangement[] = []
    const walk = (at: number, used: Set<CardId>, taken: CardId[][]) => {
        out.push({ melds: taken, dead: cards.filter(c => !used.has(c)) })
        for (let i = at; i < melds.length; i++) {
            const m = melds[i]!
            if (m.some(c => used.has(c))) continue
            walk(i + 1, new Set([...used, ...m]), [...taken, m])
        }
    }
    walk(0, new Set(), [])
    return out
}

/** The arrangement with the least deadwood. */
export function arrange(cards: CardId[]): Arrangement {
    let best: Arrangement | null = null
    let low = Infinity
    for (const a of arrangements(cards)) {
        const n = total(a.dead)
        if (n < low) { low = n; best = a }
    }
    return best!
}
export const deadwood = (cards: CardId[]): number => total(arrange(cards).dead)

/** The most that can be laid off on `melds`; returns what is left and what went where. */
function layOff(dead: CardId[], melds: CardId[][]): { dead: CardId[]; melds: CardId[][]; laid: CardId[] } {
    let best = { dead, melds, laid: [] as CardId[] }
    for (let i = 0; i < dead.length; i++) {
        for (let k = 0; k < melds.length; k++) {
            const m = melds[k]!
            const grown = [...m, dead[i]!]
            if (!(isSet(m) ? isSet(grown) : isRun(grown))) continue
            const next = layOff(dead.filter((_, x) => x !== i), melds.map((x, j) => (j === k ? grown : x)))
            const laid = [dead[i]!, ...next.laid]
            if (total(next.dead) < total(best.dead)) best = { dead: next.dead, melds: next.melds, laid }
        }
    }
    return best
}

export interface Showdown {
    knocker: number
    gin: boolean
    /** Melds as they ended up, per seat; the knocker's include cards laid off on them. */
    melds: CardId[][][]
    dead: CardId[][]
    laid: CardId[]
    winner: number
    points: number
    undercut: boolean
}

/** Sets both hands out and scores a knock by `knocker`, holding ten cards. */
export function showdown(hands: CardId[][], knocker: number): Showdown {
    const other = 1 - knocker
    const low = deadwood(hands[knocker]!)
    const gin = low === 0
    let pick: { mine: Arrangement; theirs: Arrangement; after: ReturnType<typeof layOff> } | null = null
    // Among the knocker's equally good arrangements, the one that helps the other player least.
    for (const mine of arrangements(hands[knocker]!).filter(a => total(a.dead) === low)) {
        let best: { theirs: Arrangement; after: ReturnType<typeof layOff> } | null = null
        for (const theirs of arrangements(hands[other]!)) {
            const after = gin ? { dead: theirs.dead, melds: mine.melds, laid: [] as CardId[] } : layOff(theirs.dead, mine.melds)
            if (!best || total(after.dead) < total(best.after.dead)) best = { theirs, after }
        }
        if (!pick || total(best!.after.dead) > total(pick.after.dead)) pick = { mine, ...best! }
    }
    const { mine, theirs, after } = pick!
    const theirDead = total(after.dead)
    const undercut = !gin && theirDead <= low
    const winner = undercut ? other : knocker
    const points = gin ? theirDead + BONUS : undercut ? low - theirDead + BONUS : theirDead - low
    const melds: CardId[][][] = [[], []]
    const dead: CardId[][] = [[], []]
    melds[knocker] = after.melds
    melds[other] = theirs.melds
    dead[knocker] = mine.dead
    dead[other] = after.dead
    return { knocker, gin, melds, dead, laid: after.laid, winner, points, undercut }
}

export interface Gin {
    /** first: the opening card is on offer. show: hands are on view. */
    phase: 'first' | 'draw' | 'discard' | 'show' | 'over'
    hands: CardId[][]
    stock: CardId[]
    pile: CardId[]
    turn: number
    dealer: number
    passes: number
    /** Taken from the discard pile this turn. */
    taken: CardId | null
    /** Who put the top discard there. */
    by: number
    last: { seat: number; what: 'stock' | 'discard' | 'pass' } | null
    end: Showdown | null
    turns: number
}
export type GinMove =
    | { kind: 'pass' }
    | { kind: 'draw'; from: 'stock' | 'discard' }
    | { kind: 'discard'; card: CardId; knock?: boolean }

export interface GinView {
    phase: Gin['phase']
    turn: number
    dealer: number
    stock: number
    /** The top two of the discard pile. */
    top: CardId[]
    pile: number
    by: number
    last: Gin['last']
    canPass: boolean
    canStock: boolean
    canPile: boolean
    /** Your melds and deadwood total. */
    melds: CardId[][]
    deadwood: number
    /** Cards you may throw, and those you may throw and knock. */
    discardable: CardId[]
    knockable: CardId[]
    /** Cards whose throw leaves gin. */
    ginOn: CardId[]
    /** Public once someone has knocked. */
    end: Showdown | null
}

function deal(roundNo: number, rng: Rng): Gin {
    const cards = shuffle(makeDeck(), rng)
    const hands = [cards.splice(0, HAND), cards.splice(0, HAND)]
    const dealer = (roundNo + 1) % 2
    return {
        phase: 'first', hands, pile: cards.splice(0, 1), stock: cards, turn: 1 - dealer, dealer,
        passes: 0, taken: null, by: dealer, last: null, end: null, turns: 0,
    }
}

const playing = (s: Gin) => s.phase === 'first' || s.phase === 'draw' || s.phase === 'discard'
/** After two passes the first draw has to come from the stock. */
const pileOpen = (s: Gin) => s.pile.length > 0 && !(s.phase === 'draw' && s.passes === 2 && s.turns === 2)

const discardable = (s: Gin, seat: number): CardId[] => s.hands[seat]!.filter(c => c !== s.taken)
const without = (hand: CardId[], c: CardId) => hand.filter(x => x !== c)

function apply(s: Gin, seat: number, m: GinMove): boolean {
    if (!playing(s) || s.turn !== seat) return false
    if (m.kind === 'pass') {
        if (s.phase !== 'first') return false
        s.passes++
        s.last = { seat, what: 'pass' }
        s.turn = 1 - seat
        if (s.passes === 2) s.phase = 'draw'
    } else if (m.kind === 'draw') {
        if (s.phase === 'discard') return false
        if (m.from === 'discard') {
            if (!pileOpen(s)) return false
            s.taken = s.pile.pop()!
            s.hands[seat]!.push(s.taken)
        } else {
            if (s.phase === 'first' || !s.stock.length) return false
            s.hands[seat]!.push(s.stock.shift()!)
            s.taken = null
        }
        s.last = { seat, what: m.from }
        s.phase = 'discard'
    } else {
        if (s.phase !== 'discard' || !discardable(s, seat).includes(m.card)) return false
        const left = without(s.hands[seat]!, m.card)
        if (m.knock && deadwood(left) > KNOCK_AT) return false
        s.hands[seat] = left
        s.pile.push(m.card)
        s.by = seat
        s.taken = null
        if (m.knock) {
            s.end = showdown(s.hands, seat)
            s.phase = 'show'
        } else if (s.stock.length <= 2 || s.turns >= MAX_TURNS) {
            s.phase = 'show'
        } else {
            s.turn = 1 - seat
            s.phase = 'draw'
        }
    }
    s.turns++
    return true
}

function outcome(s: Gin): Outcome | null {
    if (s.phase !== 'over') return null
    const e = s.end
    if (!e) return { points: [0, 0], winners: [], daily: [DAILY_MID, DAILY_MID], note: 'No one knocked before the stock ran low. Nobody scores.' }
    const points = [0, 1].map(i => (i === e.winner ? e.points : 0))
    const mine = total(e.dead[e.knocker]!)
    const theirs = total(e.dead[1 - e.knocker]!)
    return {
        points, winners: [e.winner],
        daily: [0, 1].map(i => (i === e.winner ? DAILY_MID - e.points : DAILY_MID + e.points)),
        note: e.gin ? `Gin! ${theirs} deadwood plus ${BONUS}.`
            : e.undercut ? `Undercut! ${theirs} against ${mine}, plus ${BONUS}.`
                : `Knock: ${mine} deadwood against ${theirs}.`,
    }
}

function matchOver(totals: number[]): number[] | null {
    const high = Math.max(...totals)
    return high < TARGET ? null : totals.flatMap((p, i) => (p === high ? [i] : []))
}

// --- The computer player. It reads only its own hand and the discard pile. ---

/** Cards that could still grow into a meld are worth holding. */
function promise(c: CardId, hand: CardId[]): number {
    let n = 0
    for (const x of hand) {
        if (x === c) continue
        if (rankOf(x) === rankOf(c)) n += 3
        else if (suitOf(x) === suitOf(c)) n += Math.max(0, 3 - Math.abs(order(x) - order(c)))
    }
    return n
}

/** The throw that leaves the best hand. */
function bestThrow(hand: CardId[], banned: CardId | null): { card: CardId; left: number } {
    let best = { card: hand[0]!, left: Infinity, score: Infinity }
    for (const card of hand) {
        if (card === banned) continue
        const rest = without(hand, card)
        const left = deadwood(rest)
        const score = left * 4 - value(card) + promise(card, hand)
        if (score < best.score) best = { card, left, score }
    }
    return best
}

function bot(s: Gin, seat: number, skill: number, rng: Rng): GinMove {
    const hand = s.hands[seat]!
    const smart = rng() < skill
    if (s.phase === 'discard') {
        if (!smart) {
            const open = discardable(s, seat)
            const card = open[Math.floor(rng() * open.length)]!
            const left = deadwood(without(hand, card))
            return { kind: 'discard', card, knock: left === 0 }
        }
        const t = bestThrow(hand, s.taken)
        return { kind: 'discard', card: t.card, knock: t.left <= KNOCK_AT }
    }
    const top = s.pile[s.pile.length - 1]
    let wantsTop = false
    if (top && pileOpen(s)) {
        const bigger = [...hand, top]
        const t = bestThrow(bigger, top)
        // Worth showing your hand's direction only for a real gain: a meld, or a knock.
        wantsTop = arrange(without(bigger, t.card)).melds.some(m => m.includes(top)) && t.left < deadwood(hand)
    }
    if (wantsTop) return { kind: 'draw', from: 'discard' }
    return s.phase === 'first' ? { kind: 'pass' } : { kind: 'draw', from: 'stock' }
}

export const gin: GameDef<Gin, GinMove, GinView> = {
    id: 'gin',
    name: 'Gin Rummy',
    seats: { min: 2, max: 2 },
    deal: (_players, roundNo, rng) => deal(roundNo, rng),
    actors: s => (playing(s) ? [s.turn] : []),
    apply: (s, seat, m) => apply(s, seat, m),
    bot,
    pause: s => (s.phase === 'show' ? SHOW_MS : null),
    resume: s => { if (s.phase === 'show') s.phase = 'over' },
    outcome,
    matchOver,
    done: () => false,
    key: s => `${s.phase}.${s.turns}.${s.turn}`,
    hand: (s, seat) => s.hands[seat] ?? [],
    view: (s, seat) => {
        const hand = s.hands[seat] ?? []
        const mine = playing(s) && s.turn === seat
        const out = mine && s.phase === 'discard' ? discardable(s, seat) : []
        const left = out.map(c => deadwood(without(hand, c)))
        const a = hand.length ? arrange(hand) : { melds: [], dead: [] }
        return {
            phase: s.phase, turn: playing(s) ? s.turn : -1, dealer: s.dealer, stock: s.stock.length,
            top: s.pile.slice(-2), pile: s.pile.length, by: s.by, last: s.last,
            canPass: mine && s.phase === 'first',
            canStock: mine && s.phase === 'draw' && s.stock.length > 0,
            canPile: mine && s.phase !== 'discard' && pileOpen(s),
            melds: a.melds, deadwood: total(a.dead),
            discardable: out,
            knockable: out.filter((_, i) => left[i]! <= KNOCK_AT),
            ginOn: out.filter((_, i) => left[i] === 0),
            end: playing(s) ? null : s.end,
        }
    },
    clean(m) {
        if (!m || typeof m !== 'object') return null
        const { kind, from, card, knock } = m as Record<string, unknown>
        if (kind === 'pass') return { kind }
        if (kind === 'draw') return from === 'stock' || from === 'discard' ? { kind, from } : null
        return kind === 'discard' && typeof card === 'string' && card.length <= 8 ? { kind, card, knock: knock === true } : null
    },
}
