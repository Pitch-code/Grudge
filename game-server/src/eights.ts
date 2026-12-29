/// <reference types="@cloudflare/workers-types" />

/**
 * Online Crazy Eights. One EightsRoomDO per table, apart from the Mercy rooms
 * (GameRoomDO), so neither game can disturb the other. The rules and the table
 * live in shared/eights; this file only owns sockets, storage and the clock.
 */
import { verifySupabaseToken, type AuthEnv } from './auth'
import { cleanName } from './validate'
import { TableSocial } from './social'
import type { VoiceEnv } from './voice'
import { MAX_SOCKETS_PER_USER, MAX_UNSIGNED_SOCKETS, frameTooBig, newBucket, overCap, socketVerdict, type Bucket } from './socketLimit'
import { ROOM_CODE_ALPHABET, isRoomCode, normalizeRoomCode } from '../../shared/roomCode'
import * as T from '../../shared/eights/table'
import type { Move, Suit } from '../../shared/eights/engine'
import { MAX_DAILY_MOVES, betterDaily, isDay, verifyDaily, type DailyBoard, type DailyScore } from '../../shared/eights/daily'

export interface EightsEnv extends AuthEnv, VoiceEnv {
    EIGHTS: DurableObjectNamespace
    CREATE_LIMITER?: RateLimit
    JOIN_LIMITER?: RateLimit
    READ_LIMITER?: RateLimit
}

const DIRECTORY = '!directory'
/** An empty public table goes quickly; a private one waits for a shared link. */
const PUBLIC_GC_MS = 5 * 60_000
const PRIVATE_GC_MS = 6 * 60 * 60_000
/** A public table not heard from for this long is not offered. */
const LISTING_MS = 10 * 60_000
/** A seat handed out but not yet taken counts for this long. */
const HOLD_MS = 15_000
/** A day's board is kept this long after its first score. */
const BOARD_MS = 4 * 24 * 60 * 60_000
const BOARD_MAX = 20_000

const rng = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32

function newCode(): string {
    let code = ''
    for (const b of crypto.getRandomValues(new Uint8Array(6))) code += ROOM_CODE_ALPHABET[b % ROOM_CODE_ALPHABET.length]
    return code
}

const roomStub = (env: EightsEnv, code: string, hint?: DurableObjectLocationHint) =>
    env.EIGHTS.get(env.EIGHTS.idFromName(code), hint ? { locationHint: hint } : undefined)
const directory = (env: EightsEnv) => env.EIGHTS.get(env.EIGHTS.idFromName(DIRECTORY))
const board = (env: EightsEnv, day: string) => env.EIGHTS.get(env.EIGHTS.idFromName(`!daily-${day}`))
/** Somewhere on Earth it is this date now. */
const isCurrentDay = (day: string): boolean => Math.abs(Date.parse(`${day}T12:00:00Z`) - Date.now()) < 38 * 60 * 60_000
const post = (stub: DurableObjectStub, path: string, body: unknown) =>
    stub.fetch(`https://do${path}`, { method: 'POST', body: JSON.stringify(body) })

/** Takes a socket just long enough to say why it cannot stay. */
function refuse(code: T.EightsError): Response {
    const pair = new WebSocketPair()
    pair[1].accept()
    pair[1].send(JSON.stringify({ t: 'error', code } satisfies T.EightsServerMsg))
    pair[1].close(1011, code)
    return new Response(null, { status: 101, webSocket: pair[0] })
}

/** Every /eights/ request. The caller adds CORS. */
export async function handleEights(req: Request, env: EightsEnv, url: URL, ip: string, hint?: string): Promise<Response> {
    const where = hint as DurableObjectLocationHint | undefined

    if (req.method === 'POST' && (url.pathname === '/eights/rooms' || url.pathname === '/eights/public')) {
        if (env.CREATE_LIMITER && !(await env.CREATE_LIMITER.limit({ key: `eights:${ip}` })).success) {
            return new Response('too many requests', { status: 429 })
        }
        const user = await verifySupabaseToken((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''), env)
        if (!user) return new Response('unauthorized', { status: 401 })
        const isPublic = url.pathname === '/eights/public'
        if (isPublic) {
            const body = await req.json<{ skip?: unknown }>().catch(() => ({}) as { skip?: unknown })
            const skip = typeof body.skip === 'string' ? normalizeRoomCode(body.skip) : ''
            const found = await (await post(directory(env), '/find', { skip })).json<{ code: string | null }>()
            if (found.code) return Response.json({ code: found.code })
        }
        const code = newCode()
        await post(roomStub(env, code, where), '/open', { code, kind: isPublic ? 'public' : 'private', host: user.userId })
        if (isPublic) await post(directory(env), '/list', { code, people: 0, hold: true })
        return Response.json({ code })
    }

    // Today's deal: the board, and one checked score per player.
    if (url.pathname === '/eights/daily') {
        if (req.method === 'GET') {
            if (env.READ_LIMITER && !(await env.READ_LIMITER.limit({ key: ip })).success) return new Response('too many requests', { status: 429 })
            const day = url.searchParams.get('day')
            if (!isDay(day) || !isCurrentDay(day)) return new Response('bad day', { status: 400 })
            return Response.json(await (await board(env, day).fetch('https://do/board')).json())
        }
        if (req.method !== 'POST') return new Response('not found', { status: 404 })
        if (env.CREATE_LIMITER && !(await env.CREATE_LIMITER.limit({ key: `eights-daily:${ip}` })).success) return new Response('too many requests', { status: 429 })
        const raw = await req.text()
        if (raw.length > 32_768) return new Response('too large', { status: 413 })
        let b: { day?: unknown; name?: unknown; moves?: unknown }
        try { b = JSON.parse(raw) as typeof b } catch { return new Response('bad request', { status: 400 }) }
        if (!b || !isDay(b.day) || !isCurrentDay(b.day) || !Array.isArray(b.moves) || b.moves.length > MAX_DAILY_MOVES) return new Response('bad request', { status: 400 })
        const user = await verifySupabaseToken((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''), env)
        if (!user) return new Response('unauthorized', { status: 401 })
        const moves = b.moves.map(cleanMove)
        const score = moves.every((m): m is Move => !!m) ? verifyDaily(b.day, moves) : null
        if (!score) return new Response('not a finished game', { status: 422 })
        const res = await post(board(env, b.day), '/score', { userId: user.userId, name: cleanName(b.name), ...score })
        return Response.json(await res.json())
    }

    const ws = url.pathname.match(/^\/eights\/room\/([^/]{1,32})\/ws$/)
    if (ws) {
        if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 })
        if (env.JOIN_LIMITER && !(await env.JOIN_LIMITER.limit({ key: ip })).success) {
            return new Response('too many requests', { status: 429 })
        }
        const code = normalizeRoomCode(ws[1]!)
        if (!isRoomCode(code)) return refuse('room-not-found')
        return roomStub(env, code, where).fetch('https://do/ws', req)
    }
    return new Response('not found', { status: 404 })
}

interface Listing { people: number; at: number; holds: number[] }
type Tag = { userId?: string; at: number }

const isSuit = (v: unknown): v is Suit => v === 'S' || v === 'H' || v === 'D' || v === 'C'

/** Client messages are untyped at runtime, whatever TypeScript says. */
function cleanMove(m: unknown): Move | null {
    if (!m || typeof m !== 'object') return null
    const { kind, card, suit } = m as Record<string, unknown>
    if (kind === 'draw' || kind === 'pass') return { kind }
    if (kind !== 'play' || typeof card !== 'string' || card.length > 8) return null
    return isSuit(suit) ? { kind, card, suit } : { kind, card }
}

export class EightsRoomDO {
    private table: T.Table | null = null
    private gcAt = 0
    private listed = ''
    private buckets = new WeakMap<WebSocket, Bucket>()
    private social: TableSocial

    constructor(private ctx: DurableObjectState, private env: EightsEnv) {
        ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'))
        this.social = new TableSocial(ctx.storage, env)
        void ctx.blockConcurrencyWhile(async () => {
            const saved = await ctx.storage.get<{ table: T.Table; gcAt: number }>('room')
            if (!saved) return
            this.table = saved.table
            this.gcAt = saved.gcAt
        })
    }

    // --- Directory of public tables (only the '!directory' instance) ---

    private async find(skip: string): Promise<string | null> {
        const now = Date.now()
        const all = (await this.ctx.storage.get<Record<string, Listing>>('tables')) ?? {}
        delete all[skip]
        for (const [code, l] of Object.entries(all)) {
            l.holds = l.holds.filter(at => now - at < HOLD_MS)
            if (now - l.at > LISTING_MS) delete all[code]
        }
        // The fullest table with a seat, so people meet instead of spreading out.
        const best = Object.entries(all)
            .map(([code, l]) => ({ code, taken: l.people + l.holds.length }))
            .filter(x => x.taken < T.PUBLIC_SEATS && x.taken > 0)
            .sort((a, b) => b.taken - a.taken)[0]
        if (best) all[best.code]!.holds.push(now)
        await this.ctx.storage.put('tables', all)
        return best?.code ?? null
    }

    private async list(code: string, people: number, hold: boolean): Promise<void> {
        const all = (await this.ctx.storage.get<Record<string, Listing>>('tables')) ?? {}
        const now = Date.now()
        const was = all[code]
        if (!people && !hold) delete all[code]
        else {
            const holds = (was?.holds ?? []).filter(at => now - at < HOLD_MS)
            // Someone arriving uses up one held seat.
            if (was && people > was.people) holds.splice(0, people - was.people)
            all[code] = { people, at: now, holds: hold ? [...holds, now] : holds }
        }
        await this.ctx.storage.put('tables', all)
    }

    // --- One day's board (only the '!daily-<day>' instances) ---

    private scores: Map<string, DailyScore & { name: string }> | null = null

    private async loadScores(): Promise<Map<string, DailyScore & { name: string }>> {
        this.scores ??= new Map([...(await this.ctx.storage.list<DailyScore & { name: string }>({ prefix: 's:' }))].map(([k, v]) => [k.slice(2), v]))
        return this.scores
    }

    private async boardFor(userId?: string): Promise<DailyBoard> {
        const rows = [...(await this.loadScores())].sort((a, b) => betterDaily(a[1], b[1]))
        const at = userId ? rows.findIndex(r => r[0] === userId) : -1
        return {
            played: rows.length,
            top: rows.slice(0, 5).map(([, { name, won, moves, left }]) => ({ name, won, moves, left })),
            rank: at < 0 ? null : at + 1,
        }
    }

    private async addScore(b: DailyScore & { userId: string; name: string }): Promise<void> {
        const all = await this.loadScores()
        // The first score stands: one scored attempt a day.
        if (all.has(b.userId) || all.size >= BOARD_MAX) return
        const row = { name: b.name, won: b.won, moves: b.moves, left: b.left }
        all.set(b.userId, row)
        await this.ctx.storage.put(`s:${b.userId}`, row)
        if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now() + BOARD_MS)
    }

    // --- The room ---

    async fetch(req: Request): Promise<Response> {
        const path = new URL(req.url).pathname
        if (path === '/find') return Response.json({ code: await this.find((await req.json<{ skip: string }>()).skip) })
        if (path === '/list') {
            const b = await req.json<{ code: string; people: number; hold?: boolean }>()
            await this.list(b.code, b.people, !!b.hold)
            return new Response(null, { status: 204 })
        }
        if (path === '/board') return Response.json(await this.boardFor())
        if (path === '/score') {
            const b = await req.json<DailyScore & { userId: string; name: string }>()
            await this.addScore(b)
            return Response.json(await this.boardFor(b.userId))
        }
        if (path === '/open') {
            const b = await req.json<{ code: string; kind: T.Kind; host: string }>()
            if (!this.table) {
                this.table = T.newTable(b.code, b.kind, b.host)
                await this.save()
            }
            return new Response(null, { status: 204 })
        }
        if (path === '/ws') {
            if (!this.table) return refuse('room-not-found')
            const waiting = this.ctx.getWebSockets().filter(ws => !this.tag(ws).userId)
                .sort((a, b) => this.tag(a).at - this.tag(b).at)
            for (const old of overCap(waiting, MAX_UNSIGNED_SOCKETS - 1)) old.close(1008, 'too many')
            const pair = new WebSocketPair()
            this.ctx.acceptWebSocket(pair[1])
            pair[1].serializeAttachment({ at: Date.now() } satisfies Tag)
            return new Response(null, { status: 101, webSocket: pair[0] })
        }
        return new Response('not found', { status: 404 })
    }

    private tag(ws: WebSocket): Tag {
        return (ws.deserializeAttachment() as Tag | null) ?? { at: 0 }
    }

    private socketsOf(userId: string, except?: WebSocket): WebSocket[] {
        return this.ctx.getWebSockets().filter(ws => ws !== except && ws.readyState === WebSocket.OPEN && this.tag(ws).userId === userId)
    }

    private send(ws: WebSocket, msg: T.EightsServerMsg): void {
        try { ws.send(JSON.stringify(msg)) } catch { /* It is closing. */ }
    }

    private async save(): Promise<void> {
        const t = this.table!
        if (T.humansHere(t).length) this.gcAt = 0
        else if (!this.gcAt) this.gcAt = Date.now() + (t.kind === 'public' ? PUBLIC_GC_MS : PRIVATE_GC_MS)
        const due = T.nextDue(t) ?? (this.gcAt || null)
        await this.ctx.storage.put('room', { table: t, gcAt: this.gcAt })
        if (due) await this.ctx.storage.setAlarm(Math.max(due, Date.now() + 1))
        else await this.ctx.storage.deleteAlarm()
    }

    /** Shows everyone the table, stores it and sets the next clock. */
    private async publish(): Promise<void> {
        const t = this.table!
        const now = Date.now()
        for (const ws of this.ctx.getWebSockets()) {
            const id = this.tag(ws).userId
            if (id) this.send(ws, { t: 'view', view: T.viewFor(t, id, now) })
        }
        await this.save()
        await this.report()
    }

    private async report(): Promise<void> {
        const t = this.table!
        if (t.kind !== 'public') return
        const people = T.humansHere(t).length
        const body = `${people}:${Math.floor(Date.now() / (LISTING_MS / 3))}`
        if (body === this.listed) return
        this.listed = body
        await post(directory(this.env), '/list', { code: t.code, people }).catch(() => { this.listed = '' })
    }

    async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
        if (frameTooBig(raw) || typeof raw !== 'string') { ws.close(1009, 'too big'); return }
        const now = Date.now()
        const bucket = this.buckets.get(ws) ?? newBucket(now)
        this.buckets.set(ws, bucket)
        const verdict = socketVerdict(bucket, now)
        if (verdict === 'close') ws.close(1008, 'too fast')
        if (verdict !== 'ok') return

        let msg: T.EightsClientMsg
        try { msg = JSON.parse(raw) } catch { return }
        if (!msg || typeof msg !== 'object') return

        if (msg.t === 'auth') { await this.signIn(ws, msg); return }
        const id = this.tag(ws).userId
        const t = this.table
        if (!id || !t) return

        if (msg.t === 'chat' || msg.t === 'voice-join') {
            const seat = t.seats.find(s => s.id === id && !s.bot)
            if (!seat) return
            const from = { userId: id, name: seat.name, isHost: t.kind === 'private' && t.host === id }
            if (msg.t === 'chat') {
                const line = this.social.chat(from, msg.text, now)
                if (line) for (const s of this.ctx.getWebSockets()) if (this.tag(s).userId) this.send(s, line)
            } else {
                const answer = await this.social.voice(from, `${t.code}`, now)
                if (answer) this.send(ws, answer)
            }
            return
        }

        let changed = false
        if (msg.t === 'move') {
            const m = cleanMove(msg.move)
            changed = !!m && T.move(t, id, m, msg.n, now, rng)
            // Refused, for example because the clock ran out first: show the real table again.
            if (!changed) this.send(ws, { t: 'view', view: T.viewFor(t, id, now) })
        } else if (msg.t === 'start') changed = T.start(t, id, now, rng)
        else if (msg.t === 'bot') changed = msg.add ? T.addBot(t, id, rng) : T.removeBot(t, id)
        else if (msg.t === 'options') {
            const mode = msg.mode === 'action' ? 'action' : 'classic'
            changed = T.setOptions(t, id, mode, msg.length === 'match' ? 'match' : 'round')
        } else if (msg.t === 'leave') {
            for (const s of this.socketsOf(id)) { s.serializeAttachment({ at: now } satisfies Tag); s.close(1000, 'left') }
            T.leave(t, id, now, rng)
            changed = true
        }
        if (changed) await this.publish()
    }

    private async signIn(ws: WebSocket, msg: { token: string; name: string }): Promise<void> {
        if (this.tag(ws).userId) return
        const user = await verifySupabaseToken(typeof msg.token === 'string' ? msg.token : '', this.env).catch(() => null)
        if (ws.readyState !== WebSocket.OPEN) return
        const t = this.table
        if (!user || !t) {
            this.send(ws, { t: 'error', code: user ? 'room-not-found' : 'unauthorized' })
            ws.close(1008, 'refused')
            return
        }
        const now = Date.now()
        const empty = !T.humansHere(t).length
        if (T.join(t, user.userId, cleanName(msg.name), now, rng) === 'full') {
            this.send(ws, { t: 'error', code: 'full' })
            ws.close(1008, 'full')
            return
        }
        // Clocks that ran out while the table was empty start afresh.
        if (empty) T.wake(t, now, rng)
        ws.serializeAttachment({ userId: user.userId, at: now } satisfies Tag)
        const mine = this.socketsOf(user.userId).sort((a, b) => this.tag(a).at - this.tag(b).at)
        for (const old of overCap(mine, MAX_SOCKETS_PER_USER)) old.close(1008, 'too many tabs')
        await this.publish()
    }

    async webSocketClose(ws: WebSocket): Promise<void> {
        const id = this.tag(ws).userId
        try { ws.close() } catch { /* Already closed. */ }
        if (!id || !this.table || this.socketsOf(id, ws).length) return
        T.drop(this.table, id, Date.now(), rng)
        await this.publish()
    }

    async webSocketError(ws: WebSocket): Promise<void> {
        await this.webSocketClose(ws)
    }

    async alarm(): Promise<void> {
        const t = this.table
        if (!t) {
            // Only a day's board sets an alarm without a table: its time is up.
            this.scores = null
            await this.ctx.storage.deleteAll()
            return
        }
        const now = Date.now()
        if (T.tick(t, now, rng)) { await this.publish(); return }
        if (!T.humansHere(t).length && this.gcAt && now >= this.gcAt) {
            this.table = null
            this.gcAt = 0
            if (t.kind === 'public') await post(directory(this.env), '/list', { code: t.code, people: 0 }).catch(() => undefined)
            await this.social.close()
            await this.ctx.storage.deleteAll()
            return
        }
        await this.save()
    }
}
