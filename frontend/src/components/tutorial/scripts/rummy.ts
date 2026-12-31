import type { Spot, Tutorial } from '../types'

const table = (pile: string[], melds: string[] = [], theirs: string[] = []): Spot[] => [
    { label: 'Draw', cards: ['back'] }, { label: 'Discard', cards: pile },
    ...(melds.length ? [{ label: 'Your melds', cards: melds }] : []),
    ...(theirs.length ? [{ label: 'Their run', cards: theirs }] : []),
]
const SCORE = [0, 0, 30, 30, 30, 30, 45, 55, 55, 55, 79]
const Q = ['QS', 'QD', 'QH']
const HEARTS = ['7H', '8H', '9H']

export const rummy: Tutorial = {
    game: 'rummy',
    name: '500 Rummy',
    ask: 'Learn it in 2 minutes. You will play a short hand and go out.',
    pages: [
        {
            title: 'Your goal', say: 'Score points by putting cards down in groups. First to 500 wins.',
            groups: [
                { kind: 'set', label: 'Set: same number', cards: ['8S', '8H', '8C'] },
                { kind: 'run', label: 'Run: same suit in a row', cards: ['3D', '4D', '5D'] },
            ],
        },
        {
            title: 'Card points', say: 'Cards you put down add to your score. Cards left in your hand are taken away.',
            groups: [
                { kind: 'plain', label: 'Ace: 15', cards: ['AS'] },
                { kind: 'plain', label: 'J Q K: 10', cards: ['JH', 'QC', 'KD'] },
                { kind: 'plain', label: '6: 6', cards: ['6C'] },
            ],
            foot: 'An Ace in A-2-3 counts only 1.',
        },
        {
            title: 'The discard pile', say: 'You may take a card from deep in the pile, with every card above it. You must use the deepest one at once.',
            foot: 'You may also add cards to anyone’s group. This is called laying off.',
        },
    ],
    hand: ['QS', 'QD', '5H', '6H', '10H', '9C', 'KD', '2S'],
    table: table(['QH', '8C']),
    steps: [
        { title: 'Take the Queen', say: 'It is under the 8, so you get both. You hold two Queens already.', spot: 'Discard', spotCard: 'QH', hand: ['QS', 'QD', 'QH', '5H', '6H', '10H', '8C', '9C', 'KD', '2S'], table: table([]) },
        { title: 'Meld the Queens', say: 'Tap all three, then press Meld. You must use the Queen you took.', pick: Q, button: 'Meld', hand: ['5H', '6H', '10H', '8C', '9C', 'KD', '2S'], table: table([], Q) },
        { title: 'Discard the King', say: 'Every turn ends by throwing one card away.', pick: ['KD'], hand: ['5H', '6H', '10H', '8C', '9C', '2S'], table: table(['KD'], Q) },
        { title: 'Their turn', say: 'They put down a run of hearts and threw the 9 of spades.', table: table(['KD', '9S'], Q, HEARTS) },
        { title: 'Draw a card', say: 'This time take a hidden card.', spot: 'Draw', hand: ['4H', '5H', '6H', '10H', '8C', '9C', '2S'] },
        { title: 'Meld your run', say: 'Tap the 4, 5 and 6 of hearts, then press Meld.', pick: ['4H', '5H', '6H'], button: 'Meld', hand: ['10H', '8C', '9C', '2S'], table: table(['KD', '9S'], [...Q, '4H', '5H', '6H'], HEARTS) },
        { title: 'Lay off the 10', say: 'It follows their 9 of hearts. The 10 points go to you.', pick: ['10H'], button: 'Lay off', hand: ['8C', '9C', '2S'], table: table(['KD', '9S'], [...Q, '4H', '5H', '6H'], [...HEARTS, '10H']) },
        { title: 'Discard the 2', say: 'Keep the 8 and 9 of clubs. A 7 or a 10 would finish them.', pick: ['2S'], hand: ['8C', '9C'], table: table(['KD', '9S', '2S'], [...Q, '4H', '5H', '6H'], [...HEARTS, '10H']) },
        { title: 'Draw again', say: 'They threw nothing useful. Draw.', spot: 'Draw', hand: ['7C', '8C', '9C'] },
        { title: 'Go out!', say: 'The 7 completes your run. Tap all three, then press Meld.', pick: ['7C', '8C', '9C'], button: 'Meld', hand: [], table: table(['KD', '9S', '2S'], [...Q, '4H', '5H', '6H', '7C', '8C', '9C'], [...HEARTS, '10H']) },
    ],
    meter: (_hand, done) => ({ label: 'Your score', value: SCORE[done] ?? 0 }),
    end: { burst: 'OUT!', title: 'You scored 79!', say: 'Nothing was left in your hand, so nothing is taken away.', score: '+79' },
}
