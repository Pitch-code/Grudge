/**
 * Today's deal for any card game: the same cards, bots and luck for everyone on
 * a date. A finished game follows from the date and the player's moves, so the
 * server can replay it instead of taking someone's word for the score.
 */
import type { Rng } from './deck'
import type { GameDef } from './game'
import * as T from './table'

export const DAILY_YOU = 'you'
export const MAX_DAILY_MOVES = 400

export function seeded(seed: string): Rng {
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

/** A bot's luck depends on the date and its decision, never on timing or who moved first. */
export const dailyBotRng = (day: string): T.BotRng => (t, seat, def) =>
    seeded(`${def.id}:${day}:${seat}:${def.key(t.round, seat)}`)

export function dailyTable(def: GameDef<any, any, any>, day: string, now: number): { table: T.Table; rng: Rng; botRng: T.BotRng } {
    const rng = seeded(`${def.id}:${day}`)
    const table = T.newTable('DAILY', 'private', DAILY_YOU)
    T.join(def, table, DAILY_YOU, 'You', now, rng)
    table.kind = 'solo'
    T.start(def, table, DAILY_YOU, now, rng)
    return { table, rng, botRng: dailyBotRng(day) }
}

/** Plays the bots until it is your decision, or the end. */
function toYourTurn(def: GameDef<any, any, any>, t: T.Table, now: number, rng: Rng, botRng: T.BotRng): void {
    const you = () => def.actors(t.round).includes(t.order.indexOf(DAILY_YOU))
    for (let guard = 0; guard < 2000 && t.status === 'playing'; guard++) {
        if (t.resumeAt === null && you()) return
        if (!T.tick(def, t, T.nextDue(t) ?? now, rng, botRng)) return
    }
}

export function replayDaily(def: GameDef<any, any, any>, day: string, moves: readonly unknown[], now = 0): ReturnType<typeof dailyTable> | null {
    const run = dailyTable(def, day, now)
    const { table, rng, botRng } = run
    for (const m of moves) {
        toYourTurn(def, table, now, rng, botRng)
        const seat = table.order.indexOf(DAILY_YOU)
        if (!T.move(def, table, DAILY_YOU, m, def.key(table.round, seat), now, rng)) return null
    }
    return run
}

export interface DailyScore { won: boolean; points: number }

export function scoreOf(t: T.Table): DailyScore | null {
    if (t.status !== 'result' || !t.result) return null
    return { won: t.result.winners.includes(DAILY_YOU), points: t.result.daily?.[DAILY_YOU] ?? t.result.rank?.[DAILY_YOU] ?? t.result.points[DAILY_YOU] ?? 0 }
}

/** The server's check: the score of a finished game, or null. */
export function verifyDaily(def: GameDef<any, any, any>, day: string, moves: readonly unknown[]): DailyScore | null {
    if (moves.length > MAX_DAILY_MOVES) return null
    const run = replayDaily(def, day, moves)
    if (!run) return null
    toYourTurn(def, run.table, 0, run.rng, run.botRng)
    return scoreOf(run.table)
}

/** Wins first, then the fewest points. */
export const betterDaily = (a: DailyScore, b: DailyScore): number => Number(b.won) - Number(a.won) || a.points - b.points

export interface DailyBoard { played: number; top: (DailyScore & { name: string })[]; rank: number | null }
