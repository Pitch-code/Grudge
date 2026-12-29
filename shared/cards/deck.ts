/** A plain 52-card deck, shared by the classic card games. Ids are `<suit>-<rank>-<deck>`. */
import { RANKS, SUITS, type CardId, type Rng } from '../eights/engine'

export { RANKS, SUITS, rankOf, suitOf, type CardId, type Rank, type Rng, type Suit } from '../eights/engine'

export const makeDeck = (): CardId[] => SUITS.flatMap(s => RANKS.map(r => `${s}-${r}-0`))

export function shuffle<T>(a: T[], rng: Rng): T[] {
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1))
        ;[a[i], a[j]] = [a[j]!, a[i]!]
    }
    return a
}
