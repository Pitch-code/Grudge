/** Every classic card game the server can host. A new game is one more line. */
import type { GameDef } from './game'
import { hearts } from '../hearts/engine'
import { durak } from '../durak/engine'
import { shed } from '../shed/engine'
import { gin } from '../gin/engine'
import { rummy } from '../rummy/engine'

export const GAMES: Record<string, GameDef<any, any, any>> = { hearts, durak, shed, gin, rummy }
export const gameOf = (id: string): GameDef<any, any, any> | undefined => (Object.prototype.hasOwnProperty.call(GAMES, id) ? GAMES[id] : undefined)
