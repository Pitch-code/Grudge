/**
 * A guided tutorial, as data. Cards are short strings: 'QH' is the Queen of
 * hearts, 'back' is a face-down card, and Mercy cards are 'red 5' or
 * 'wild draw6'. 'KC@Left' puts a name under a card on the table.
 */
export interface Group { cards: string[]; kind: 'set' | 'run' | 'dead' | 'plain'; label?: string }
export interface Page { title: string; say: string; groups?: Group[]; foot?: string }

export interface Spot { label: string; cards: string[] }

export interface Step {
    title: string
    say: string
    /** Cards to tap in the hand: all of them, in any order. */
    pick?: string[]
    /** A button to press, after any picks. */
    button?: string
    /** The table pile to tap, by its label, and the card in it that glows. */
    spot?: string
    spotCard?: string
    /** How things look once the step is done; anything left out stays. */
    hand?: string[]
    table?: Spot[]
}

export interface Tutorial {
    game: string
    name: string
    ask: string
    pages: Page[]
    hand: string[]
    table: Spot[]
    steps: Step[]
    /** The number shown between the table and the hand, after `done` steps. */
    meter: (hand: string[], done: number) => { label: string; value: number }
    /** Colours a finished group or a loose card. */
    kind?: (card: string, hand: string[], done: number) => '' | 'set' | 'run' | 'dead'
    end: { burst: string; title: string; say: string; score?: string; rows?: { who: string; groups: Group[] }[] }
}
