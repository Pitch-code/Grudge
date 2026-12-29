/**
 * Today's deal: the same cards, bots and luck for everyone on a date. The
 * whole game follows from the date and the player's moves, so the server can
 * replay a finished game and trust the score instead of taking someone's word.
 */
import { handPoints, type Move, type Rng } from './engine'
import * as T from './table'

export const DAILY_YOU = 'you'
const DAILY_BOTS = 3
export const MAX_DAILY_MOVES = 400

function seeded(seed: string): Rng {
    let h = 1779033703 ^ seed.length
    for (let i = 0; i < seed.length; i++) {
        h = Math.imul(h ^ seed.charCodeAt(i), 3432918353)
        h = (h << 13) | (h >>> 19)
    }
    let a = (h ^ (h >>> 16)) >>> 0
    return () => {
        a = (a + 0x6d2b79f5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

export const isDay = (v: unknown): v is string =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))

export function dailyTable(day: string, now: number): { table: T.Table; rng: Rng } {
    const rng = seeded(`crazy-eights:${day}`)
    const table = T.newTable('DAILY', 'private', DAILY_YOU)
    T.join(table, DAILY_YOU, 'You', now, rng)
    for (let i = 0; i < DAILY_BOTS; i++) T.addBot(table, DAILY_YOU, rng)
    table.kind = 'solo'
    T.start(table, DAILY_YOU, now, rng)
    return { table, rng }
}

/** Plays the bots up to your turn, or to the end. Their luck does not depend on the clock. */
function toYourTurn(t: T.Table, now: number, rng: Rng): void {
    while (t.status === 'playing' && t.round!.players[t.round!.turn]!.id !== DAILY_YOU) {
        if (!T.tick(t, T.nextDue(t) ?? now, rng)) return
    }
}

/** The table after these moves, or null when one of them was not legal. */
export function replayDaily(day: string, moves: readonly Move[], now = 0): { table: T.Table; rng: Rng } | null {
    const run = dailyTable(day, now)
    for (const m of moves) {
        toYourTurn(run.table, now, run.rng)
        if (!T.move(run.table, DAILY_YOU, m, run.table.n, now, run.rng)) return null
    }
    return run
}

export interface DailyScore { won: boolean; moves: number; left: number }

export function scoreOf(t: T.Table, moves: number): DailyScore | null {
    if (t.status !== 'result' || !t.result) return null
    return { won: t.result.winners.includes(DAILY_YOU), moves, left: handPoints(t.result.hands[DAILY_YOU] ?? []) }
}

/** The server's check: the score of a finished game, or null. */
export function verifyDaily(day: string, moves: readonly Move[]): DailyScore | null {
    if (moves.length > MAX_DAILY_MOVES) return null
    const run = replayDaily(day, moves)
    if (!run) return null
    toYourTurn(run.table, 0, run.rng)
    return scoreOf(run.table, moves.length)
}

/** Wins first, in the fewest moves; then the lightest hand left over. */
export const betterDaily = (a: DailyScore, b: DailyScore): number =>
    Number(b.won) - Number(a.won) || (a.won ? a.moves - b.moves : a.left - b.left || a.moves - b.moves)

export interface DailyBoard { played: number; top: (DailyScore & { name: string })[]; rank: number | null }
