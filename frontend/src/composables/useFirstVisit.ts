/** What a new player has already been asked or shown on this device. */
import { ref } from 'vue'

const seen = (key: string) => { try { return localStorage.getItem(key) === '1' } catch { return true } }
const remember = (key: string) => { try { localStorage.setItem(key, '1') } catch { /* Shown again next visit. */ } }

export const nameAsked = ref(seen('nameAsked'))
export const tourSeen = ref(seen('tourSeen'))
export function markNameAsked() { nameAsked.value = true; remember('nameAsked') }
export function markTourSeen() { tourSeen.value = true; remember('tourSeen') }
/** Games whose tutorial has been offered. */
const taught = ref(new Set(['eights', 'hearts', 'durak', 'shed', 'gin', 'rummy'].filter(g => seen(`${g}Taught`))))
export const isTaught = (game: string) => taught.value.has(game)
export function markTaught(game: string) { taught.value = new Set([...taught.value, game]); remember(`${game}Taught`) }
