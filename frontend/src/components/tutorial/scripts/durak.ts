import type { Spot, Tutorial } from '../types'

const table = (...cards: string[]): Spot[] => [{ label: 'Trump', cards: ['9H'] }, { label: 'Table', cards }]

export const durak: Tutorial = {
    game: 'durak',
    name: 'Durak',
    ask: 'Learn it in 2 minutes. You will attack and then defend, one tap at a time.',
    pages: [
        {
            title: 'Your goal', say: 'Do not be the last one holding cards. That player is the durak, the fool.',
            groups: [{ kind: 'plain', label: '36 cards: 6 up to Ace', cards: ['6S', '9D', 'QC', 'AH'] }],
        },
        {
            title: 'Beating a card', say: 'Beat it with a higher card of the same suit, or with any trump.',
            groups: [
                { kind: 'run', label: 'Higher, same suit', cards: ['8S', 'JS'] },
                { kind: 'set', label: 'Trump beats Ace', cards: ['AS', '6H'] },
            ],
            foot: 'The card under the draw pile shows the trump suit. Here it is hearts.',
        },
        {
            title: 'Adding and taking', say: 'Attackers may add cards with a number already on the table. If you cannot beat them, you Take them all.',
            foot: 'Beat everything and you attack next. Everyone draws back up to six.',
        },
    ],
    hand: ['7S', '7D', '9C', 'JD', 'QC', '6H'],
    table: table(),
    steps: [
        { title: 'Attack with the 7 of spades', say: 'You hold the lowest trump, so you start.', pick: ['7S'], hand: ['7D', '9C', 'JD', 'QC', '6H'], table: table('7S') },
        { title: 'They defend', say: 'They beat it with the 10 of spades.', table: table('7S', '10S') },
        { title: 'Add your other 7', say: 'A 7 is on the table, so you may add another one.', pick: ['7D'], hand: ['9C', 'JD', 'QC', '6H'], table: table('7S', '10S', '7D') },
        { title: 'They beat that too', say: 'With the King of diamonds. You have nothing to add, so the cards are cleared away.', table: table('7S', '10S', '7D', 'KD') },
        { title: 'Draw back to six', say: 'You get two new cards. They beat your attack, so now they attack.', hand: ['9C', 'JD', 'QC', 'AS', '6H', '8H'], table: table('8D') },
        { title: 'Defend with the Jack', say: 'A higher diamond beats their 8.', pick: ['JD'], hand: ['9C', 'QC', 'AS', '6H', '8H'], table: table('8D', 'JD') },
        { title: 'They add a Jack', say: 'A Jack is on the table now, so they may add one.', table: table('8D', 'JD', 'JC') },
        { title: 'Beat it with the Queen', say: 'A higher club.', pick: ['QC'], hand: ['9C', 'AS', '6H', '8H'], table: table('8D', 'JD', 'JC', 'QC') },
        { title: 'One more Jack', say: 'The Jack of spades. Your Ace beats it, but keep the Ace for later.', table: table('8D', 'JD', 'JC', 'QC', 'JS') },
        { title: 'Use your small trump', say: 'The 6 of hearts is a trump, so it beats any spade.', pick: ['6H'], hand: ['9C', 'AS', '8H'], table: table('8D', 'JD', 'JC', 'QC', 'JS', '6H') },
    ],
    meter: hand => ({ label: 'Cards held', value: hand.length }),
    end: { burst: 'BEATEN!', title: 'Great defence!', say: 'You beat every card, so you attack next. When the draw pile is gone, empty your hand to stay safe.' },
}
