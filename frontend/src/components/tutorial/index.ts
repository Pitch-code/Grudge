import { durak } from './scripts/durak'
import { eights } from './scripts/eights'
import { gin } from './scripts/gin'
import { hearts } from './scripts/hearts'
import { mercy } from './scripts/mercy'
import { rummy } from './scripts/rummy'
import { shed } from './scripts/shed'
import type { Tutorial } from './types'

export const TUTORIALS: Record<string, Tutorial> = { mercy, eights, hearts, durak, shed, gin, rummy }
