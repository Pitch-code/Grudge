/** The computer player. It sees only its own hand and what everyone can see. */
import { SUITS, drawable, playable, points, rankOf, suitOf, type CardId, type Move, type Rng, type Round, type Suit } from './engine'

export function bestSuit(hand: readonly CardId[], fallback: Suit): Suit {
    let best = fallback
    let most = 0
    for (const s of SUITS) {
        const n = hand.filter(c => suitOf(c) === s && rankOf(c) !== '8').length
        if (n > most) { most = n; best = s }
    }
    return best
}

/** `skill` 0 to 1: how often it picks its best card rather than any legal one. */
export function chooseMove(r: Round, skill: number, rng: Rng): Move {
    const me = r.players[r.turn]!
    const legal = playable(r, me.hand)
    if (!legal.length) return drawable(r) > 0 ? { kind: 'draw' } : { kind: 'pass' }

    const n = r.players.length
    const next = r.players[(((r.turn + r.dir) % n) + n) % n]!
    const plain = legal.filter(c => rankOf(c) !== '8')
    // An eight is worth keeping, until someone is nearly out and it costs 50.
    const danger = r.players.some(p => p.id !== me.id && p.hand.length <= 2)
    const pool = plain.length ? plain : legal

    let card = pool[Math.floor(rng() * pool.length)]!
    if (rng() < skill) {
        const score = (c: CardId): number => {
            const rest = me.hand.filter(x => x !== c)
            const follow = rest.filter(x => suitOf(x) === suitOf(c)).length
            let s = follow * 3 + points(c) * (danger ? 0.8 : 0.25)
            if (r.mode === 'action' && next.hand.length <= 3 && ['2', 'Q', 'A'].includes(rankOf(c))) s += 12
            return s
        }
        card = [...pool].sort((a, b) => score(b) - score(a))[0]!
    }
    if (rankOf(card) !== '8') return { kind: 'play', card }
    return { kind: 'play', card, suit: bestSuit(me.hand.filter(c => c !== card), suitOf(card)) }
}
