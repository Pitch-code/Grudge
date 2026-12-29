/**
 * The Crazy Eights table you are at. Bot games run here in the browser; online
 * tables mirror the game server. Both give the screen the same view and take
 * the same moves, because both run shared/eights.
 *
 * Module scope on purpose: signing a guest in swaps the whole app for the
 * loading screen, and what the player asked for has to survive that.
 */
import { computed, ref, shallowRef } from 'vue'
import { useAuthStore } from '../stores/authStore'
import { supabase } from '../lib/supabase'
import { currentRoute, navigate, router } from '../utils/routes'
import type { Mode, Move } from '../../../shared/eights/engine'
import * as T from '../../../shared/eights/table'

const SERVER = (import.meta.env.VITE_GAME_SERVER_URL as string | undefined) ?? ''
const PING_MS = 25_000
const RETRY_MS = [500, 1000, 2000, 4000, 8000]
const SOLO_ID = 'you'

type Wish = { kind: 'public' } | { kind: 'create' } | { kind: 'join'; code: string }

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
let soloTimer: ReturnType<typeof setTimeout> | undefined

function runSolo(): void {
    clearTimeout(soloTimer)
    if (!solo) return
    show(T.viewFor(solo, SOLO_ID, Date.now()))
    const due = T.nextDue(solo)
    if (due !== null) soloTimer = setTimeout(() => {
        if (solo) T.tick(solo, Date.now(), rng)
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
    runSolo()
}

// --- Online tables ---

let socket: WebSocket | null = null
let code = ''
let isPublic = false
let tries = 0
/** Public tables that turned out to be full or gone, in a row. */
let misses = 0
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
        clearInterval(pingTimer)
        pingTimer = setInterval(() => { if (ws.readyState === WebSocket.OPEN) ws.send('{"t":"ping"}') }, PING_MS)
    }
    ws.onmessage = (e) => {
        let m: T.EightsServerMsg | { t: 'pong' }
        try { m = JSON.parse(String(e.data)) } catch { return }
        if (m.t === 'view') {
            tries = 0
            misses = 0
            busy.value = false
            reconnecting.value = false
            isPublic = m.view.kind === 'public'
            show(m.view)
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
}

function leave(): void {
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
    if (solo) { T.move(solo, SOLO_ID, m, v.n, Date.now(), rng); runSolo() }
    else send({ t: 'move', n: v.n, move: m })
}

function deal(): void {
    if (solo) { T.start(solo, SOLO_ID, Date.now(), rng); runSolo() }
    else send({ t: 'start' })
}

export function useEights() {
    return {
        view, turnEndsAt, nextAt, busy, reconnecting, problem,
        playSolo, goOnline, leave, act, deal,
        setBot: (add: boolean) => send({ t: 'bot', add }),
        setOptions: (mode: Mode, length: T.Length) => send({ t: 'options', mode, length }),
        /** The table this tab is at or on its way to. */
        atCode: () => code,
        isSolo: computed(() => view.value?.kind === 'solo'),
        goHome: () => navigate({ name: 'eights' }),
    }
}
