/**
 * The Crazy Eights table you are at. Bot games run here in the browser; online
 * tables mirror the game server. Both give the screen the same view and take
 * the same moves, because both run shared/eights.
 *
 * Module scope on purpose: signing a guest in swaps the whole app for the
 * loading screen, and what the player asked for has to survive that.
 */
import { connectSocial, leaveSocial, receiveSocial } from './useTableSocial'
import { computed, ref, shallowRef } from 'vue'
import { useAuthStore } from '../stores/authStore'
import { supabase } from '../lib/supabase'
import { currentRoute, navigate, router } from '../utils/routes'
import type { Mode, Move } from '../../../shared/eights/engine'
import * as T from '../../../shared/eights/table'
import { DAILY_YOU, replayDaily, scoreOf, type DailyBoard, type DailyScore } from '../../../shared/eights/daily'
import { localDateString } from '../utils/seededRng'

const SERVER = (import.meta.env.VITE_GAME_SERVER_URL as string | undefined) ?? ''
const PING_MS = 25_000
const RETRY_MS = [500, 1000, 2000, 4000, 8000]
const SOLO_ID = DAILY_YOU

type Wish = { kind: 'public' } | { kind: 'create'; mode: Mode } | { kind: 'join'; code: string }

const view = shallowRef<T.TableView | null>(null)
const turnEndsAt = ref<number | null>(null)
const nextAt = ref<number | null>(null)
const busy = ref(false)
const reconnecting = ref(false)
const problem = ref('')

const rng = (): number => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32

function show(v: T.TableView): void {
    view.value = v
    const now = Date.now()
    turnEndsAt.value = v.turnMs === null ? null : now + v.turnMs
    nextAt.value = v.nextMs === null ? null : now + v.nextMs
}

// --- Bot games ---

let solo: T.Table | null = null
/** Today's deal brings its own luck; any other game uses the device's. */
let soloRng = rng
let soloTimer: ReturnType<typeof setTimeout> | undefined

function runSolo(): void {
    clearTimeout(soloTimer)
    if (!solo) return
    show(T.viewFor(solo, SOLO_ID, Date.now()))
    if (daily.value === 'scored') finishDaily()
    const due = T.nextDue(solo)
    if (due !== null) soloTimer = setTimeout(() => {
        if (solo) T.tick(solo, Date.now(), soloRng)
        runSolo()
    }, Math.max(0, due - Date.now()))
}

function playSolo(bots: number, mode: Mode, length: T.Length): void {
    leave()
    problem.value = ''
    const t = T.newTable('SOLO', 'private', SOLO_ID, mode, length)
    T.join(t, SOLO_ID, 'You', Date.now(), rng)
    for (let i = 0; i < bots; i++) T.addBot(t, SOLO_ID, rng)
    t.kind = 'solo'
    T.start(t, SOLO_ID, Date.now(), rng)
    solo = t
    soloRng = rng
    runSolo()
}

// --- Today's deal: one scored attempt, kept on this device until it is on the board ---

interface DailySave { day: string; moves: Move[]; score: DailyScore | null; sent: boolean; streak: number }
const SAVE_KEY = 'eightsDaily'

/** 'scored' while today's one attempt is on the table, 'practice' for a replay of it. */
const daily = ref<'scored' | 'practice' | null>(null)
const dailySave = ref<DailySave | null>(readSave())
const dailyBoard = ref<DailyBoard | null>(null)

function readSave(): DailySave | null {
    try {
        const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as DailySave | null
        return s && typeof s.day === 'string' && Array.isArray(s.moves) ? s : null
    } catch { return null }
}
function writeSave(s: DailySave): void {
    dailySave.value = s
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)) } catch { /* Storage blocked: it lasts until the page closes. */ }
}
const dayBefore = (day: string): string => new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
const today = ref(localDateString())
const todaySave = computed(() => (dailySave.value?.day === today.value ? dailySave.value : null))
const dailyStreak = computed(() => {
    const s = dailySave.value
    if (!s) return 0
    if (s.day === today.value || s.day === dayBefore(today.value)) return s.streak
    return 0
})

async function playDaily(practice = false): Promise<void> {
    if (busy.value) return
    leave()
    problem.value = ''
    today.value = localDateString()
    const auth = useAuthStore()
    // The board needs a name. Without a connection the deal still plays, and the score waits.
    if (!practice && !auth.isAuthenticated) {
        busy.value = true
        await auth.signInAnonymously()
        busy.value = false
    }
    const day = today.value
    const old = dailySave.value
    const mine = old?.day === day ? old : null
    if (!practice && mine?.score) return
    let run = replayDaily(day, practice ? [] : mine?.moves ?? [], Date.now())
    if (!practice && (!mine || !run)) {
        // Only a finished deal keeps a streak alive.
        const kept = old?.day === dayBefore(day) ? old.streak : 0
        writeSave({ day, moves: [], score: null, sent: false, streak: kept })
        run = replayDaily(day, [], Date.now())
    }
    if (!run) return
    daily.value = practice ? 'practice' : 'scored'
    solo = run.table
    soloRng = run.rng
    runSolo()
}

function finishDaily(): void {
    const s = dailySave.value
    if (!solo || !s || s.score) return
    const score = scoreOf(solo, s.moves.length)
    if (!score) return
    writeSave({ ...s, score, streak: s.streak + 1 })
    void loadDaily()
}

/** Reads the board, putting a finished score on it first. */
async function loadDaily(): Promise<void> {
    today.value = localDateString()
    const s = todaySave.value
    const t = s?.score && !s.sent ? await token() : ''
    try {
        if (s && t) {
            const res = await fetch(`${SERVER}/eights/daily`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ day: s.day, name: useAuthStore().username, moves: s.moves }),
            })
            if (res.ok) {
                dailyBoard.value = (await res.json()) as DailyBoard
                writeSave({ ...s, sent: true })
                return
            }
        }
        const res = await fetch(`${SERVER}/eights/daily?day=${today.value}`)
        if (res.ok) dailyBoard.value = (await res.json()) as DailyBoard
    } catch { /* Offline: the page works without the board. */ }
}

// --- Online tables ---

let socket: WebSocket | null = null
let code = ''
let isPublic = false
let tries = 0
/** Public tables that turned out to be full or gone, in a row. */
let misses = 0
/** The rules picked before creating a table, sent once it is open. */
let wanted: Mode | null = null
let retryTimer: ReturnType<typeof setTimeout> | undefined
let pingTimer: ReturnType<typeof setInterval> | undefined

function closeSocket(): void {
    clearTimeout(retryTimer)
    clearInterval(pingTimer)
    const ws = socket
    socket = null
    if (ws) { ws.onclose = ws.onmessage = ws.onopen = null; ws.close() }
}

const send = (m: T.EightsClientMsg): void => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m))
}

async function token(): Promise<string> {
    const { data } = await supabase.auth.getSession()
    return data.session?.access_token ?? ''
}

function giveUp(text: string): void {
    leaveSocial()
    closeSocket()
    code = ''
    view.value = null
    busy.value = false
    reconnecting.value = false
    problem.value = text
    if (currentRoute.value.name === 'eights' && currentRoute.value.code) void router.replace('/crazy-eights')
}

function connect(room: string): void {
    closeSocket()
    code = room
    const ws = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/eights/room/${room}/ws`)
    socket = ws
    ws.onopen = async () => {
        const t = await token()
        if (socket === ws) send({ t: 'auth', token: t, name: useAuthStore().username })
        connectSocial(send)
        clearInterval(pingTimer)
        pingTimer = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('{"t":"ping"}') }, PING_MS)
    }
    ws.onmessage = (e) => {
        let m: T.EightsServerMsg | { t: 'pong' }
        try { m = JSON.parse(String(e.data)) } catch { return }
        if (receiveSocial(m)) return
        if (m.t === 'view') {
            tries = 0
            misses = 0
            busy.value = false
            reconnecting.value = false
            isPublic = m.view.kind === 'public'
            show(m.view)
            if (wanted && m.view.host === m.view.you) {
                if (m.view.mode !== wanted) send({ t: 'options', mode: wanted, length: m.view.length })
                wanted = null
            }
            const here = currentRoute.value
            // The address names the table, so a reload or a shared link comes back to it.
            if (here.name === 'eights' && here.code !== m.view.code) {
                void (here.code ? router.replace : router.push)(`/crazy-eights/${m.view.code}`)
            }
        } else if (m.t === 'error') {
            if ((m.code === 'full' || m.code === 'room-not-found') && isPublic && misses < 3) {
                misses++
                void findPublic(room)
            } else if (m.code === 'full') giveUp('That table is full. Start one of your own.')
            else if (m.code === 'room-not-found') giveUp('That table has closed. Start a fresh one.')
            else giveUp('We could not sign you in. Try again.')
        }
    }
    ws.onclose = () => {
        clearInterval(pingTimer)
        if (socket !== ws) return
        socket = null
        if (tries >= RETRY_MS.length) { giveUp('The connection dropped. Check your internet and try again.'); return }
        reconnecting.value = !!view.value
        retryTimer = setTimeout(() => connect(room), RETRY_MS[tries++])
    }
}

async function ask(path: string, body: unknown): Promise<string | null> {
    const res = await fetch(`${SERVER}${path}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    }).catch(() => null)
    if (!res?.ok) {
        giveUp(res?.status === 429 ? 'Too many tries. Wait a minute and try again.' : 'We could not reach the game server. Try again in a moment.')
        return null
    }
    return ((await res.json()) as { code: string }).code
}

async function findPublic(skip = ''): Promise<void> {
    const found = await ask('/eights/public', { skip })
    if (found && busy.value) { isPublic = true; connect(found) }
}

/** Goes to an online table, signing a new visitor in as a guest first. */
async function goOnline(w: Wish): Promise<void> {
    if (busy.value) return
    stopSolo()
    closeSocket()
    view.value = null
    problem.value = ''
    busy.value = true
    wanted = w.kind === 'create' ? w.mode : null
    tries = 0
    misses = 0
    const auth = useAuthStore()
    if (!auth.isAuthenticated) {
        // The page unmounts while this runs and mounts again after it.
        const { success } = await auth.signInAnonymously()
        if (!success) { giveUp('We could not sign you in. Check your internet and try again.'); return }
        if (!busy.value) return
    }
    if (w.kind === 'join') { isPublic = false; connect(w.code) }
    else if (w.kind === 'public') await findPublic()
    else {
        const made = await ask('/eights/rooms', {})
        if (made && busy.value) { isPublic = false; connect(made) }
    }
}

// --- Both ---

function stopSolo(): void {
    clearTimeout(soloTimer)
    solo = null
    daily.value = null
}

function leave(): void {
    leaveSocial()
    stopSolo()
    send({ t: 'leave' })
    closeSocket()
    code = ''
    busy.value = false
    reconnecting.value = false
    view.value = null
    turnEndsAt.value = null
    nextAt.value = null
}

function act(m: Move): void {
    const v = view.value
    if (!v) return
    if (solo) {
        const done = T.move(solo, SOLO_ID, m, v.n, Date.now(), soloRng)
        const s = dailySave.value
        if (done && daily.value === 'scored' && s) writeSave({ ...s, moves: [...s.moves, m] })
        runSolo()
    }
    else send({ t: 'move', n: v.n, move: m })
}

function deal(): void {
    if (daily.value === 'practice') void playDaily(true)
    else if (solo) { T.start(solo, SOLO_ID, Date.now(), rng); runSolo() }
    else send({ t: 'start' })
}

export function useEights() {
    return {
        view, turnEndsAt, nextAt, busy, reconnecting, problem,
        daily, today, todaySave, dailyBoard, dailyStreak, playDaily, loadDaily,
        playSolo, goOnline, leave, act, deal,
        setBot: (add: boolean) => send({ t: 'bot', add }),
        setOptions: (mode: Mode, length: T.Length) => send({ t: 'options', mode, length }),
        /** The table this tab is at or on its way to. */
        atCode: () => code,
        isSolo: computed(() => view.value?.kind === 'solo'),
        goHome: () => navigate({ name: 'eights' }),
    }
}
