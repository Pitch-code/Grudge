/** What each classic card game's page and table need to look and read like. */
import type { Component } from 'vue'
import HeartsRules from './HeartsRules.vue'
import HeartsTable from './HeartsTable.vue'

export interface GameMeta {
    name: string
    lead: string
    seatsNote: string
    matchLabel: string
    matchNote: string
    /** The lowest score is the best one. */
    lowWins: boolean
    /** The felt, its rim light and the page's highlight. */
    theme: { accent: string; felt1: string; felt2: string; felt3: string }
    /** Cards shown face up in the public table picture. */
    art: string[]
    table: Component
    rules: Component
}

export const META: Record<string, GameMeta> = {
    hearts: {
        name: 'Hearts',
        lead: 'Dodge the hearts. Give away the queen of spades.',
        seatsNote: 'A private table for four, with a code to share. Bots fill any empty seats.',
        matchLabel: 'Match to 100',
        matchNote: 'Deals go on until someone reaches 100. The lowest score wins.',
        lowWins: true,
        theme: { accent: '#ff4d7d', felt1: '#7c2142', felt2: '#46102a', felt3: '#21081a' },
        art: ['S-Q-0', 'H-A-0', 'H-K-0', 'C-2-0'],
        table: HeartsTable,
        rules: HeartsRules,
    },
}
