/** Replays each guided hand through the real rules, so no step teaches a move the game refuses. */
import { describe, expect, it } from 'vitest'
import { playCard } from '../../../../../shared/engine/engine'
import type { Card, EngineState } from '../../../../../shared/engine/types'
import { applyMove, type Round } from '../../../../../shared/eights/engine'
import { hearts, type Hearts } from '../../../../../shared/hearts/engine'
import { durak, type Durak } from '../../../../../shared/durak/engine'
import { shed, type Shed } from '../../../../../shared/shed/engine'
import { apply as rummyApply, total, type Rummy } from '../../../../../shared/rummy/engine'
import { card } from '../ginScript'
import { TUTORIALS } from '../index'
import type { Step, Tutorial } from '../types'

const rng = () => 0.5
const ids = (s: string[]) => s.map(card)
const sorted = (s: string[]) => [...s].sort()
const bare = (c: string) => c.split('@')[0]!
/** The hand the tutorial shows after step `i`. */
const shown = (t: Tutorial, i: number) => { for (; i >= 0; i--) if (t.steps[i]!.hand) return t.steps[i]!.hand!; return t.hand }
/** Walks the steps, checking the shown hand against the engine's after each. */
function walk(t: Tutorial, hand: () => string[], act: (s: Step, i: number) => void) {
    t.steps.forEach((s, i) => {
        act(s, i)
        expect(sorted(hand()), `${t.game}: ${s.title}`).toEqual(sorted(shown(t, i).map(c => (c.includes(' ') ? c : card(c)))))
    })
}

describe('tutorial data', () => {
    it('has one for every game, each step pointing at something real', () => {
        expect(Object.keys(TUTORIALS).sort()).toEqual(['durak', 'eights', 'gin', 'hearts', 'mercy', 'rummy', 'shed'])
        for (const t of Object.values(TUTORIALS)) {
            let table = t.table
            t.steps.forEach((s, i) => {
                for (const c of s.pick ?? []) expect(shown(t, i - 1), `${t.game}: ${s.title}`).toContain(c)
                if (s.spot) expect(table.map(x => x.label)).toContain(s.spot)
                if (s.spotCard) expect(table.find(x => x.label === s.spot)!.cards.map(bare)).toContain(s.spotCard)
                table = s.table ?? table
            })
        }
    })

    it('Crazy Eights is legal all the way', () => {
        const t = TUTORIALS.eights!
        const theirs = ['KD', '5S', 'JC', '9H', '3D', '2S']
        const r: Round = { mode: 'classic', players: [{ id: 'me', hand: ids(t.hand) }, { id: 'you', hand: ids(theirs) }], turn: 0, dir: 1, stock: ids(['3H']), discard: ids(['5H']), suit: 'H', pending: 0, drawn: 0, passes: 0, reshuffles: 0, over: false, winners: [], blocked: false, last: null }
        const they = ['KD', '5S', 'JC', '9H', '3D']
        walk(t, () => r.players[0]!.hand, s => {
            if (s.title === 'Their turn') expect(applyMove(r, 'you', { kind: 'play', card: card(they.shift()!) }, rng)).toBe(true)
            else if (s.spot) expect(applyMove(r, 'me', { kind: 'draw' }, rng)).toBe(true)
            else expect(applyMove(r, 'me', { kind: 'play', card: card(s.pick![0]!), suit: s.button ? 'C' : undefined }, rng)).toBe(true)
        })
        expect(r.winners).toEqual(['me'])
    })

    it('Hearts is legal and costs no points', () => {
        const t = TUTORIALS.hearts!
        const theirs = [['6C', 'QC', 'AC', '8C', '5H'], ['KC', 'JC', '7C', 'JD', '9H'], ['10C', '4C', '3C', '3H', '10H']]
        const passed = [['QS', 'AH', 'KS'], ['6D', '6S', '7S'], ['5C', '8D', '2H']]
        const h: Hearts = { phase: 'pass', hands: [ids(t.hand), ids([...theirs[0]!, '2D', '3D', '5D']), ids([...theirs[1]!, ...passed[1]!]), ids([...theirs[2]!, ...passed[2]!])], passDir: 0, passed: [null, null, null, null], received: [[], [], [], []], turn: 0, trick: [], taker: null, trickNo: 0, broken: false, taken: [0, 0, 0, 0] }
        const play = (seat: number, c: string) => expect(hearts.apply(h, seat, { kind: 'play', card: card(c) }, rng), `seat ${seat} ${c}`).toBe(true)
        const done = () => hearts.resume!(h, rng)
        walk(t, () => h.hands[0]!, s => {
            if (s.button) {
                expect(hearts.apply(h, 0, { kind: 'give', cards: ids(s.pick!) }, rng)).toBe(true)
                for (const [seat, give] of [[1, ['2D', '3D', '5D']], [2, passed[1]!], [3, passed[2]!]] as const) expect(hearts.apply(h, seat, { kind: 'give', cards: ids([...give]) }, rng)).toBe(true)
            } else if (s.title === 'Lead the 2 of clubs') play(0, '2C')
            else if (s.title === 'They follow') { play(1, '6C'); play(2, 'KC'); play(3, '10C'); done() }
            else if (s.title === 'Follow with the 9') { play(2, 'JC'); play(3, '4C'); play(0, '9C') }
            else if (s.title === 'Left takes it') { play(1, 'QC'); done() }
            else if (s.title === 'Follow with the 5') { play(1, 'AC'); play(2, '7C'); play(3, '3C'); play(0, '5C'); done() }
            else if (s.title === 'Clubs again') { play(1, '8C'); play(2, 'JD'); play(3, '3H') }
            else if (s.title === 'Throw the 7 of hearts') { play(0, '7H'); done() }
            else if (s.title === 'A heart is led') { play(1, '5H'); play(2, '9H'); play(3, '10H') }
            else { play(0, '2H'); done() }
        })
        expect(h.taken[0]).toBe(0)
    })

    it('Durak is legal all the way', () => {
        const t = TUTORIALS.durak!
        const d: Durak = { phase: 'attack', players: 2, hands: [ids(t.hand), ids(['10S', 'KD', '8D', 'JC', 'JS', '9D'])], stock: ids(['AS', '8H', 'AC', 'AD', '9H']), trump: 'H', table: [], attacker: 0, defender: 1, adder: 0, taking: false, done: [false, false], limit: 6, bout: 0, discarded: 0, out: [] }
        const play = (seat: number, c: string) => expect(durak.apply(d, seat, { kind: 'play', card: card(c) }, rng), `seat ${seat} ${c}`).toBe(true)
        const theirs: Record<string, string> = { 'They defend': '10S', 'They beat that too': 'KD', 'They add a Jack': 'JC', 'One more Jack': 'JS' }
        walk(t, () => d.hands[0]!, s => {
            if (s.pick) play(0, s.pick[0]!)
            else if (s.title === 'Draw back to six') { durak.resume!(d, rng); play(1, '8D') }
            else play(1, theirs[s.title]!)
        })
        expect(d.phase).toBe('show')
        expect(d.taking).toBe(false)
    })

    it('Shed is legal all the way', () => {
        const t = TUTORIALS.shed!
        const g: Shed = { phase: 'swap', players: 2, hands: [ids(t.hand), ids(['5C', '6H', 'KD'])], up: [ids(['3H', '6C', '2S']), ids(['8D', '9D', 'JD'])], down: [ids(['4C', '8H', 'QC']), ids(['9S', 'JH', 'QH'])], stock: ids(['7D', 'AH', 'QS', '8C', '10H', 'JC', '4D', '5S', '6D', 'KS', 'KH']), pile: [], by: [], turn: 0, ready: [false, false], show: null, burned: 0, out: [], turns: 0, first: 0 }
        const play = (seat: number, c: string[]) => expect(shed.apply(g, seat, { kind: 'play', cards: ids(c) }, rng), `seat ${seat} ${c}`).toBe(true)
        const theirs = ['5C', '6H', 'KD', 'AH']
        walk(t, () => g.hands[0]!, (s, i) => {
            if (i === 0) {
                expect(shed.apply(g, 0, { kind: 'ready', up: ids(['10D', '6C', '2S']) }, rng)).toBe(true)
                expect(shed.apply(g, 1, { kind: 'ready', up: g.up[1]! }, rng)).toBe(true)
                expect(g.turn).toBe(0)
            } else if (s.title === 'Their turn') play(1, [theirs.shift()!])
            else if (s.title === 'Pick up the pile') expect(shed.apply(g, 0, { kind: 'take' }, rng)).toBe(true)
            else {
                play(0, s.pick!)
                if (g.phase === 'show') shed.resume!(g, rng)
            }
        })
    })

    it('500 Rummy goes out with the score it shows', () => {
        const t = TUTORIALS.rummy!
        const g: Rummy = { phase: 'draw', turn: 0, dealer: 1, hands: [ids(t.hand), ids(['7H', '8H', '9H', '9S', '3C'])], stock: ids(['7C', 'JD', '4H', '5C']), pile: ids(['QH', '8C']), melds: [], must: null, turns: 0, steps: 0, by: 1, last: null, end: null }
        const move = (seat: number, m: Parameters<typeof rummyApply>[2]) => expect(rummyApply(g, seat, m), `${seat} ${JSON.stringify(m)}`).toBe(true)
        walk(t, () => g.hands[0]!, s => {
            if (s.spot === 'Discard') move(0, { kind: 'take', card: card(s.spotCard!) })
            else if (s.title === 'Their turn') { move(1, { kind: 'draw' }); move(1, { kind: 'meld', cards: ids(['7H', '8H', '9H']) }); move(1, { kind: 'discard', card: card('9S') }) }
            else if (s.title === 'Draw again') { move(0, { kind: 'draw' }) }
            else if (s.spot) move(0, { kind: 'draw' })
            else if (s.button === 'Meld') move(0, { kind: 'meld', cards: ids(s.pick!) })
            else if (s.button === 'Lay off') move(0, { kind: 'layoff', card: card(s.pick![0]!), meld: 1 })
            else {
                move(0, { kind: 'discard', card: card(s.pick![0]!) })
                // Their quiet turn before you draw again.
                if (s.title === 'Discard the 2') { move(1, { kind: 'draw' }); move(1, { kind: 'discard', card: card('JD') }) }
            }
        })
        const mine = g.end!.melded[0]!
        expect(g.end!.out).toBe(0)
        expect(mine - total(g.hands[0]!)).toBe(79)
    })

    it('Mercy plays only cards the rules allow', () => {
        const t = TUTORIALS.mercy!
        const make = (c: string): Card => {
            const [color, what] = c.split(' ') as [Card['color'], string]
            return /^\d$/.test(what) ? { id: c, color, type: 'number', value: Number(what) } : { id: c, color, type: what as Card['type'] }
        }
        const s: EngineState = {
            players: [{ id: 'me', name: 'You', hand: t.hand.map(make), isEliminated: false }, { id: 'them', name: 'Them', hand: ['yellow 2', 'green 4', 'green draw2', 'red 9', 'blue 1'].map(make), isEliminated: false }],
            deck: [], discardPile: [make('red 5')], currentPlayerIndex: 0, direction: 1, drawStack: 0, currentColor: 'red', turnState: 'WAITING_FOR_ACTION', gameState: 'PLAYING', winnerId: null, rouletteTargetColor: null, pendingDiscardAllCards: [], swapInitiatorId: null, hasCalledUno: {}, stackingMode: 'official',
        }
        const play = (who: string, c: string) => {
            expect(playCard(s, who, c, { selectedColor: 'red', discardAllTopPickId: 'green 8', rng }).ok, `${who} ${c}`).toBe(true)
        }
        const theirs = ['yellow 2', 'green 4', 'green draw2', 'red 9']
        walk(t, () => s.players[0]!.hand.map(c => c.id), step => {
            if (step.pick) play('me', step.pick[0]!)
            else if (step.title === 'They take 8 cards') { expect(s.drawStack).toBe(8); s.drawStack = 0; s.currentPlayerIndex = 0 }
            else if (!step.button) play('them', theirs.shift()!)
        })
        expect(s.winnerId).toBe('me')
    })
})
