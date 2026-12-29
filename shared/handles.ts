/**
 * A distinct, on-theme handle so blank-nickname guests don't all read as
 * "Player". Shared with the game server, whose house players take their names
 * from the same words so they read like any other guest at the table.
 */
const ADJECTIVES = ['Mango', 'Pixel', 'Comet', 'Turbo', 'Cosmic', 'Neon', 'Chilli', 'Thunder', 'Lucky', 'Jelly', 'Rocket', 'Shadow']
const NOUNS = ['Ninja', 'Wizard', 'Panda', 'Captain', 'Yeti', 'Pirate', 'Samurai', 'Otter', 'Tiger', 'Goblin', 'Pilot', 'Koala']

export function randomHandle(rng: () => number = Math.random): string {
    const a = ADJECTIVES[Math.floor(rng() * ADJECTIVES.length)]
    const n = NOUNS[Math.floor(rng() * NOUNS.length)]
    return `${a}_${n}${Math.floor(rng() * 90 + 10)}`
}

/**
 * Nicknames for computer players. They show no tag at the table, so the owner
 * tells them apart by the name: each one is also a river.
 */
export const COMPUTER_NAMES = [
    'Jordan', 'Shannon', 'Clyde', 'Hudson', 'Murray', 'Trent', 'Tamar', 'Severn', 'Loire', 'Nile',
    'Kaveri', 'Narmada', 'Tapti', 'Teesta', 'Yamuna', 'Mahi', 'Bhima', 'Sutlej', 'Ravi', 'Penna',
]

/**
 * A name nobody at the table has. It draws from `rng` exactly as `randomHandle`
 * does, so a seeded deal comes out the same as before.
 */
export function computerName(rng: () => number, taken: string[]): string {
    const handle = randomHandle(rng)
    let at = 0
    for (let i = 0; i < handle.length; i++) at = (at * 31 + handle.charCodeAt(i)) >>> 0
    for (let k = 0; k < COMPUTER_NAMES.length; k++) {
        const name = COMPUTER_NAMES[(at + k) % COMPUTER_NAMES.length]!
        if (!taken.includes(name)) return name
    }
    return handle.split('_')[0]!
}
