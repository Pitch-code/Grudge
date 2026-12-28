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
