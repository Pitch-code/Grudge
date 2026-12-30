/** What each classic card game's page and table need to look and read like. */
import type { Component } from 'vue'
import HeartsRules from './HeartsRules.vue'
import HeartsTable from './HeartsTable.vue'
import DurakRules from './DurakRules.vue'
import DurakTable from './DurakTable.vue'
import ShedRules from './ShedRules.vue'
import ShedTable from './ShedTable.vue'
import GinRules from './GinRules.vue'
import GinTable from './GinTable.vue'
import RummyRules from './RummyRules.vue'
import RummyTable from './RummyTable.vue'
import { DAILY_MID } from '../../../../shared/gin/engine'
import { DAILY_MID as RUMMY_MID } from '../../../../shared/rummy/engine'
import type { Result } from '../../../../shared/cards/table'
import type { DailyScore } from '../../../../shared/cards/daily'

export interface GameMeta {
    name: string
    lead: string
    seatsNote: string
    matchLabel: string
    matchNote: string
    /** The lowest score is the best one. */
    lowWins: boolean
    /** Result screen: column titles, a cell, the line under it and, if the usual "You won" will not do, the headline. */
    gotLabel: string
    totalLabel: string
    footnote: string
    cell: (got: number, rank?: number) => string
    headline?: (r: Result, you: string, nameOf: (id: string) => string) => string
    /** A daily score on the board, and as a sentence. */
    scoreWord: (s: DailyScore) => string
    scoreLine: (s: DailyScore) => string
    /** The felt, its rim light and the page's highlight. */
    theme: { accent: string; felt1: string; felt2: string; felt3: string }
    /** Plays on the premium green table with portraits and grouped hands. */
    lounge?: boolean
    /** Cards shown face up in the public table picture. */
    art: string[]
    table: Component
    rules: Component
}

const points = (n: number) => `${n} ${n === 1 ? 'point' : 'points'}`
const nth = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n < 4 ? n : 0]}`

export const META: Record<string, GameMeta> = {
    hearts: {
        name: 'Hearts',
        lead: 'Dodge the hearts. Give away the queen of spades.',
        seatsNote: 'A private table for four, with a code to share. Bots fill any empty seats.',
        matchLabel: 'Match to 100',
        matchNote: 'Deals go on until someone reaches 100. The lowest score wins.',
        lowWins: true,
        gotLabel: 'This deal',
        totalLabel: 'Total',
        footnote: 'Fewest points wins.',
        cell: got => String(got),
        scoreWord: s => points(s.points),
        scoreLine: s => (s.won ? `You won with ${points(s.points)}.` : `You took ${points(s.points)}.`),
        theme: { accent: '#ff4d7d', felt1: '#7c2142', felt2: '#46102a', felt3: '#21081a' },
        art: ['S-Q-0', 'H-A-0', 'H-K-0', 'C-2-0'],
        table: HeartsTable,
        rules: HeartsRules,
    },
    durak: {
        name: 'Durak',
        lead: 'Attack, defend, and do not be the last one holding cards.',
        seatsNote: 'A private table for two to six, with a code to share. Play alone and three bots join you.',
        matchLabel: '3 strikes',
        matchNote: 'Deals go on until someone has been the durak three times.',
        lowWins: true,
        gotLabel: 'Finish',
        totalLabel: 'Strikes',
        footnote: 'Last one holding cards is the durak.',
        // The durak is always last, so the place says it all.
        cell: (got, rank) => (got ? 'Durak' : `${nth(rank ?? 1)} out`),
        headline: (r, you, nameOf) => {
            const fool = Object.keys(r.points).find(id => r.points[id])
            if (!fool) return 'Nobody is the durak'
            return fool === you ? 'You are the durak' : `${nameOf(fool)} is the durak`
        },
        scoreWord: s => (s.won ? `${nth(s.points)} out` : 'Durak'),
        scoreLine: s => (s.won ? `You got out ${nth(s.points)}.` : 'You were the durak.'),
        theme: { accent: '#5cc8ff', felt1: '#1d4278', felt2: '#10254a', felt3: '#08122a' },
        art: ['H-A-0', 'S-K-0', 'D-Q-0', 'C-6-0'],
        table: DurakTable,
        rules: DurakRules,
    },
    shed: {
        name: 'Shed',
        lead: 'Get rid of everything: your hand, then face up, then blind.',
        seatsNote: 'A private table for two to five, with a code to share. Play alone and three bots join you.',
        matchLabel: '3 strikes',
        matchNote: 'Deals go on until someone has lost three times.',
        lowWins: true,
        gotLabel: 'Finish',
        totalLabel: 'Strikes',
        footnote: 'Last one holding cards loses.',
        cell: (got, rank) => (got ? 'Lost' : `${nth(rank ?? 1)} out`),
        headline: (r, you, nameOf) => {
            const loser = Object.keys(r.points).find(id => r.points[id])!
            return loser === you ? 'You are left holding the cards' : `${nameOf(loser)} lost`
        },
        scoreWord: s => (s.won ? `${nth(s.points)} out` : 'Lost'),
        scoreLine: s => (s.won ? `You got out ${nth(s.points)}.` : 'You were left holding the cards.'),
        theme: { accent: '#ffab4d', felt1: '#6a3614', felt2: '#3d1d0a', felt3: '#1f0e05' },
        art: ['S-10-0', 'H-2-0', 'D-7-0', 'C-A-0'],
        table: ShedTable,
        rules: ShedRules,
    },
    gin: {
        name: 'Gin Rummy',
        lead: 'Build sets and runs, then knock before they do.',
        seatsNote: 'A private table for two, with a code to share. Play alone and a computer player joins you.',
        matchLabel: 'Match to 100',
        matchNote: 'Deals go on until someone reaches 100 points.',
        lowWins: false,
        gotLabel: 'This deal',
        totalLabel: 'Total',
        footnote: 'Most points wins.',
        cell: got => String(got),
        headline: (r, you, nameOf) => {
            if (!r.winners.length) return 'A draw'
            return r.winners.includes(you) ? 'You won the deal' : `${nameOf(r.winners[0]!)} won the deal`
        },
        // A daily score is kept low-is-better around DAILY_MID.
        scoreWord: s => (s.won ? `+${DAILY_MID - s.points}` : s.points === DAILY_MID ? 'Draw' : `-${s.points - DAILY_MID}`),
        scoreLine: s => (s.won ? `You won ${points(DAILY_MID - s.points)}.` : s.points === DAILY_MID ? 'Nobody scored.' : `You gave away ${points(s.points - DAILY_MID)}.`),
        lounge: true,
        theme: { accent: '#f0c254', felt1: '#17824c', felt2: '#0c5a33', felt3: '#05301c' },
        art: ['H-7-0', 'H-8-0', 'H-9-0', 'S-K-0'],
        table: GinTable,
        rules: GinRules,
    },
    rummy: {
        name: '500 Rummy',
        lead: 'Put down sets and runs, raid the discards and race to 500.',
        seatsNote: 'A private table for two to four, with a code to share. Play alone and two computer players join you.',
        matchLabel: 'Match to 500',
        matchNote: 'Deals go on until someone reaches 500 points.',
        lowWins: false,
        gotLabel: 'This deal',
        totalLabel: 'Total',
        footnote: 'Cards put down, minus cards left in hand.',
        cell: got => (got > 0 ? `+${got}` : String(got)),
        // A daily score is kept low-is-better below RUMMY_MID.
        scoreWord: s => points(RUMMY_MID - s.points),
        scoreLine: s => (s.won ? `You won with ${points(RUMMY_MID - s.points)}.` : `You scored ${points(RUMMY_MID - s.points)}.`),
        lounge: true,
        theme: { accent: '#f0c254', felt1: '#17824c', felt2: '#0c5a33', felt3: '#05301c' },
        art: ['S-A-0', 'H-K-0', 'D-Q-0', 'C-J-0'],
        table: RummyTable,
        rules: RummyRules,
    },
}
