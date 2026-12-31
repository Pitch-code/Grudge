import type { Spot, Tutorial } from '../types'

const table = (pile: string[], up = ['10D', '6C', '2S']): Spot[] => [
    { label: 'Draw', cards: ['back'] }, { label: 'Pile', cards: pile }, { label: 'Your table', cards: up },
]

export const shed: Tutorial = {
    game: 'shed',
    name: 'Shed',
    ask: 'Learn it in 2 minutes. You will swap, play, burn the pile and pick it up.',
    pages: [
        {
            title: 'Your goal', say: 'Get rid of all your cards. The last player holding cards loses.',
            foot: 'Play your hand first, then your 3 face-up cards, then your 3 face-down cards without looking.',
        },
        {
            title: 'Playing', say: 'Play a card equal to or higher than the top one. Several of one number can go together.',
            groups: [{ kind: 'plain', label: 'Then draw back to three', cards: ['5C', '5D'] }],
            foot: 'Cannot play? You pick up the whole pile.',
        },
        {
            title: 'Magic cards', say: 'These change the rules.',
            groups: [
                { kind: 'run', label: '2: goes on anything', cards: ['2H'] },
                { kind: 'set', label: '7: next is 7 or lower', cards: ['7S'] },
                { kind: 'dead', label: '10: burns the pile', cards: ['10C'] },
            ],
            foot: 'Four of one number also burns the pile. Whoever burns plays again.',
        },
    ],
    hand: ['4S', '10D', '9C'],
    table: table([], ['3H', '6C', '2S']),
    steps: [
        { title: 'Save your 10', say: 'Before play you may swap. Tap the 10 in your hand and press Swap to trade it for the 3 on your table.', pick: ['10D'], button: 'Swap with the 3', hand: ['3H', '4S', '9C'], table: table([]) },
        { title: 'Start with the 3', say: 'The lowest card in hand starts.', pick: ['3H'], hand: ['4S', '7D', '9C'], table: table(['3H']) },
        { title: 'Their turn', say: 'They played a 5. You drew back up to three cards.', table: table(['3H', '5C']) },
        { title: 'Play the 7', say: 'After a 7, the next card must be 7 or lower.', pick: ['7D'], hand: ['4S', '9C', 'QS'], table: table(['3H', '5C', '7D']) },
        { title: 'Their turn', say: 'They had to go low and played a 6.', table: table(['5C', '7D', '6H']) },
        { title: 'Play the 9', say: '9 is higher than 6.', pick: ['9C'], hand: ['4S', '10H', 'QS'], table: table(['7D', '6H', '9C']) },
        { title: 'Their turn', say: 'A King! Only a 10, a 2 or something higher can follow.', table: table(['6H', '9C', 'KD']) },
        { title: 'Burn it with the 10', say: 'A 10 removes the whole pile, and you play again.', pick: ['10H'], hand: ['4D', '4S', 'QS'], table: table([]) },
        { title: 'Play both 4s', say: 'Tap both 4s, then press Play. Several of one number go together.', pick: ['4D', '4S'], button: 'Play both', hand: ['5S', '6D', 'QS'], table: table(['4S', '4D']) },
        { title: 'Their turn', say: 'They played an Ace. You have nothing that high.', table: table(['4S', '4D', 'AH']) },
        { title: 'Pick up the pile', say: 'When you cannot play, you take it all.', button: 'Pick up', hand: ['4D', '4S', '5S', '6D', 'QS', 'AH'], table: table([]) },
    ],
    meter: hand => ({ label: 'In hand', value: hand.length }),
    end: { burst: 'READY!', title: 'You know Shed', say: 'Empty your hand, then your face-up cards, then your face-down cards. Do not be last.' },
}
