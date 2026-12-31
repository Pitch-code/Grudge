import type { Spot, Tutorial } from '../types'

const table = (top: string, label = 'Discard'): Spot[] => [{ label: 'Draw', cards: ['back'] }, { label, cards: [top] }]

export const eights: Tutorial = {
    game: 'eights',
    name: 'Crazy Eights',
    ask: 'Learn it in a minute. You will play a short hand, one tap at a time.',
    pages: [
        {
            title: 'Your goal', say: 'Get rid of all your cards first. Play one that matches the suit or the number of the top card.',
            groups: [
                { kind: 'plain', label: 'Top card', cards: ['5H'] },
                { kind: 'run', label: 'Same suit', cards: ['KH'] },
                { kind: 'set', label: 'Same number', cards: ['5S'] },
            ],
        },
        {
            title: 'Eights are wild', say: 'An 8 goes on anything. After it, you name the next suit.',
            groups: [{ kind: 'plain', label: 'Play them any time', cards: ['8S', '8H', '8C', '8D'] }],
            foot: 'Nothing fits? Draw until you have a card you can play.',
        },
        {
            title: 'Scoring', say: 'The winner of a round scores the cards the others still hold.',
            groups: [
                { kind: 'dead', label: '8: 50 points', cards: ['8D'] },
                { kind: 'plain', label: '10 J Q K: 10', cards: ['QS'] },
                { kind: 'plain', label: 'Ace: 1', cards: ['AC'] },
            ],
            foot: 'Some tables add action cards: Queen skips, Ace reverses, 2 makes the next player draw two.',
        },
    ],
    hand: ['KH', '5D', '8S', '3C', '9C'],
    table: table('5H'),
    steps: [
        { title: 'Play the King of hearts', say: 'The top card is a heart, so any heart fits.', pick: ['KH'], hand: ['5D', '8S', '3C', '9C'], table: table('KH') },
        { title: 'Their turn', say: 'They played the King of diamonds: same number. The suit is now diamonds.', table: table('KD') },
        { title: 'Play the 5 of diamonds', say: 'Diamonds on diamonds.', pick: ['5D'], hand: ['8S', '3C', '9C'], table: table('5D') },
        { title: 'Their turn', say: 'They played the 5 of spades. You have two clubs waiting. Change the suit!', table: table('5S') },
        { title: 'Play your 8 and call Clubs', say: 'Tap the 8, then choose clubs, because you hold two of them.', pick: ['8S'], button: 'Clubs', hand: ['3C', '9C'], table: table('8S', 'Suit: clubs') },
        { title: 'Their turn', say: 'They had to follow your suit and played the Jack of clubs.', table: table('JC') },
        { title: 'Play the 9 of clubs', say: 'One card left after this.', pick: ['9C'], hand: ['3C'], table: table('9C') },
        { title: 'Their turn', say: 'They played the 9 of hearts. Your 3 of clubs matches neither heart nor 9.', table: table('9H') },
        { title: 'Draw a card', say: 'When nothing fits, tap the draw pile.', spot: 'Draw', hand: ['3C', '3H'] },
        { title: 'Play the 3 of hearts', say: 'It is a heart, so it fits.', pick: ['3H'], hand: ['3C'], table: table('3H') },
        { title: 'Their turn', say: 'They played the 3 of diamonds. Look at your last card!', table: table('3D') },
        { title: 'Go out!', say: 'A 3 goes on a 3. Play your last card.', pick: ['3C'], hand: [], table: table('3C') },
    ],
    meter: hand => ({ label: 'Cards left', value: hand.length }),
    end: { burst: 'OUT!', title: 'You won!', say: 'You emptied your hand first.' },
}
