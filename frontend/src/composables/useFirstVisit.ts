/** What a new player has already been asked or shown on this device. */
import { ref } from 'vue'

const seen = (key: string) => { try { return localStorage.getItem(key) === '1' } catch { return true } }
const remember = (key: string) => { try { localStorage.setItem(key, '1') } catch { /* Shown again next visit. */ } }

export const nameAsked = ref(seen('nameAsked'))
export const tourSeen = ref(seen('tourSeen'))
export function markNameAsked() { nameAsked.value = true; remember('nameAsked') }
export function markTourSeen() { tourSeen.value = true; remember('tourSeen') }
export const ginTaught = ref(seen('ginTaught'))
export function markGinTaught() { ginTaught.value = true; remember('ginTaught') }
