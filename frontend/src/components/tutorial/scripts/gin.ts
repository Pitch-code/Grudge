import { rankOf, suitOf, type CardId } from '../../../../../shared/cards/deck'
import { arrange, isSet, order, showdown, total } from '../../../../../shared/gin/engine'
import { STEPS, THEIRS, card, stateAt } from '../ginScript'
import type { Step, Tutorial } from '../types'

const name = (c: CardId) => `${rankOf(c)}${suitOf(c)}`
const SUITS = ['C', 'D', 'S', 'H']
const inOrder = (a: CardId, b: CardId) => order(a) - order(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b))

function handAt(done: number): string[] {
    const { hand, sorted } = stateAt(done)
    if (!sorted) return hand.map(name)
    const a = arrange(hand)
    return [...a.melds.flatMap(m => [...m].sort(inOrder)), ...[...a.dead].sort(inOrder)].map(name)
}
function tableAt(done: number) {
    const { pile } = stateAt(done)
    const top = pile[pile.length - 1]
    return [{ label: 'Draw', cards: ['back'] }, { label: 'Discard', cards: top ? [name(top)] : [] }]
}

const steps: Step[] = STEPS.map((s, i) => ({
    title: s.title,
    say: s.say,
    ...(s.target === 'discard' ? { spot: 'Discard' } : s.target === 'stock' ? { spot: 'Draw' } : {}),
    ...(s.target === 'sort' ? { button: 'Sort' } : {}),
    ...(s.target === 'card' ? { pick: [name(s.card!)] } : {}),
    ...(s.target === 'gin' ? { button: 'GIN!' } : {}),
    hand: handAt(i + 1),
    table: tableAt(i + 1),
}))

const end = showdown([stateAt(STEPS.length).hand, THEIRS], 0)
const groups = (seat: number) => [
    ...end.melds[seat]!.map(m => ({ kind: isSet(m) ? 'set' as const : 'run' as const, cards: [...m].sort(inOrder).map(name) })),
    ...(end.dead[seat]!.length ? [{ kind: 'dead' as const, cards: end.dead[seat]!.map(name) }] : []),
]

export const gin: Tutorial = {
    game: 'gin',
    name: 'Gin Rummy',
    ask: 'Learn it in 2 minutes. You will play a real hand, one tap at a time.',
    pages: [
        {
            title: 'Your goal', say: 'Put your 10 cards into groups before the other player does.',
            groups: [
                { kind: 'set', label: 'Set: same number', cards: ['AS', 'AH', 'AC'] },
                { kind: 'run', label: 'Run: same suit in a row', cards: ['3H', '4H', '5H'] },
                { kind: 'dead', label: 'Deadwood: left over', cards: ['7D', '9C', 'QS'] },
            ],
        },
        {
            title: 'Card points', say: 'Only your left over cards count. Fewer points is better.',
            groups: [
                { kind: 'plain', label: '10 points each', cards: ['10D', 'JC', 'QH', 'KS'] },
                { kind: 'plain', label: 'Ace: 1 point', cards: ['AH'] },
                { kind: 'plain', label: '6: 6 points', cards: ['6S'] },
            ],
        },
        {
            title: 'Knock or Gin', say: 'With 10 points or less left over you may Knock. With nothing left over it is Gin.',
            groups: [
                { kind: 'set', label: 'Knock: 3 left over', cards: ['7S', '7H', '7D'] },
                { kind: 'dead', cards: ['3C'] },
                { kind: 'run', label: 'Gin: all grouped', cards: ['AD', '2D', '3D', '4D'] },
            ],
        },
        {
            title: 'Laying off', say: 'After a Knock, the other player may add their left over cards to your groups. Not after Gin.',
            groups: [
                { kind: 'run', label: 'Your run', cards: ['5S', '6S', '7S'] },
                { kind: 'plain', label: 'They add the 8', cards: ['8S'] },
            ],
        },
        {
            title: 'Who scores', say: 'Knock: you score the difference. Gin: you score their left over points plus 25.',
            groups: [{ kind: 'plain', label: 'You knock with 4, they have 20', cards: ['4C'] }],
            foot: 'You score 16. But if they have 4 or less, that is an Undercut: they score the difference plus 25. First to 100 wins.',
        },
    ],
    hand: handAt(0),
    table: tableAt(0),
    steps,
    meter: (_hand, done) => ({ label: 'Deadwood', value: total(arrange(stateAt(done).hand).dead) }),
    kind: (c, _hand, done) => {
        const { hand, sorted } = stateAt(done)
        if (!sorted) return ''
        const meld = arrange(hand).melds.find(m => m.includes(card(c)))
        return meld ? (isSet(meld) ? 'set' : 'run') : 'dead'
    },
    end: {
        burst: 'GIN!', title: 'You won!',
        say: `They had ${total(end.dead[1]!)} points left over, plus 25 for Gin.`,
        score: `+${end.points}`,
        rows: [{ who: 'You', groups: groups(0) }, { who: 'Them', groups: groups(1) }],
    },
}
