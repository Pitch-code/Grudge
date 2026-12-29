/**
 * What a card game has to tell the shared table. A game only knows seat
 * numbers (0, 1, 2...), so a bot can take over a seat without the rules
 * noticing. The table (table.ts) owns names, clocks, bots and scores.
 */
import type { CardId, Rng } from './deck'

export interface Outcome {
    /** Points each seat gets for this round. */
    points: number[]
    winners: number[]
    /** A short line for the result screen. */
    note?: string
    /** The seat that lost, for games that start the next deal against them. */
    loser?: number
    /** Finishing place per seat, 1 first, for games ranked by who gets out. */
    rank?: number[]
    /** A daily score per seat where lower is better, if points and places are not. */
    daily?: number[]
}

export interface GameDef<S = unknown, M = unknown, V = unknown> {
    id: string
    name: string
    /** A table needs `min`; bots make it up to `fill` (or `min`) unless a host chose otherwise. */
    seats: { min: number; max: number; fill?: number }
    /** `loser` is the seat that lost the last deal, or -1. */
    deal(players: number, roundNo: number, rng: Rng, loser: number): S
    /** Seats that may act now. */
    actors(s: S): number[]
    /** Changes the round and returns true, or leaves it alone and returns false. */
    apply(s: S, seat: number, move: M, rng: Rng): boolean
    bot(s: S, seat: number, skill: number, rng: Rng): M
    /** How long to hold the table so people can see it, before `resume`. */
    pause(s: S): number | null
    resume(s: S, rng: Rng): void
    outcome(s: S): Outcome | null
    /** Seats that won the match, or null while it goes on. */
    matchOver(totals: number[]): number[] | null
    /** Names the decision in front of a seat, so a late or double tap is ignored. */
    key(s: S, seat: number): string
    /** Has this seat finished? Without it, an empty hand means finished. */
    done?(s: S, seat: number): boolean
    hand(s: S, seat: number): CardId[]
    /** What this seat may see. Seat -1 sees only what is public. */
    view(s: S, seat: number): V
    /** Checks a move that came over the network. */
    clean(m: unknown): M | null
}
