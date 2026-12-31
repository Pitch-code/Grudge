import type { Spot, Tutorial } from '../types'

const trick = (...cards: string[]): Spot[] => [{ label: 'Trick', cards }]
const POINTS = [0, 0, 0, 0, 0, 0, 0]

export const hearts: Tutorial = {
    game: 'hearts',
    name: 'Hearts',
    ask: 'Learn it in 2 minutes. You will pass cards and play five tricks.',
    pages: [
        {
            title: 'Your goal', say: 'Take as few points as you can. The lowest score wins.',
            groups: [
                { kind: 'dead', label: 'Each heart: 1 point', cards: ['2H', '9H', 'KH'] },
                { kind: 'dead', label: 'Queen of spades: 13', cards: ['QS'] },
            ],
        },
        {
            title: 'Tricks', say: 'Each player plays one card. You must follow the first suit if you can. The highest card of that suit takes the trick.',
            groups: [{ kind: 'plain', label: 'The King takes this trick', cards: ['4C', 'KC', '9C', '2D'] }],
            foot: 'No points on the first trick. Hearts cannot be led until one has been played.',
        },
        {
            title: 'Shoot the moon', say: 'Take every heart and the Queen of spades, and everyone else gets 26 points instead of you.',
            foot: 'A match ends when someone reaches 100.',
        },
    ],
    hand: ['2C', '9C', '4D', 'KS', 'QS', 'AH', '7H', '3S'],
    table: trick(),
    steps: [
        { title: 'Pass 3 cards', say: 'Get rid of dangerous high cards. Tap the Queen of spades, King of spades and Ace of hearts.', pick: ['QS', 'KS', 'AH'], button: 'Pass 3 cards', hand: ['2C', '5C', '9C', '4D', '8D', '3S', '2H', '7H'] },
        { title: 'Lead the 2 of clubs', say: 'You got three cards back. Whoever holds the 2 of clubs starts.', pick: ['2C'], hand: ['5C', '9C', '4D', '8D', '3S', '2H', '7H'], table: trick('2C@You') },
        { title: 'They follow', say: 'Across played the King of clubs, the highest club. They take the trick.', table: trick('2C@You', '6C@Left', 'KC@Across', '10C@Right') },
        { title: 'Follow with the 9', say: 'Across led the Jack of clubs. Your 9 is under it, so you will not win.', pick: ['9C'], hand: ['5C', '4D', '8D', '3S', '2H', '7H'], table: trick('JC@Across', '4C@Right', '9C@You') },
        { title: 'Left takes it', say: 'The Queen of clubs was highest.', table: trick('JC@Across', '4C@Right', '9C@You', 'QC@Left') },
        { title: 'Follow with the 5', say: 'Left led the Ace of clubs. You must play a club.', pick: ['5C'], hand: ['4D', '8D', '3S', '2H', '7H'], table: trick('AC@Left', '7C@Across', '3C@Right', '5C@You') },
        { title: 'Clubs again', say: 'Left leads another club, but you have none left.', table: trick('8C@Left', 'JD@Across', '3H@Right') },
        { title: 'Throw the 7 of hearts', say: 'With no clubs you may play anything. Give your high heart to the trick someone else wins.', pick: ['7H'], hand: ['4D', '8D', '3S', '2H'], table: trick('8C@Left', 'JD@Across', '3H@Right', '7H@You') },
        { title: 'A heart is led', say: 'Hearts are now open. Left leads the 5 of hearts.', table: trick('5H@Left', '9H@Across', '10H@Right') },
        { title: 'Duck with the 2', say: 'Your 2 is the lowest heart, so you cannot win these points.', pick: ['2H'], hand: ['4D', '8D', '3S'], table: trick('5H@Left', '9H@Across', '10H@Right', '2H@You') },
    ],
    meter: (_hand, done) => ({ label: 'Your points', value: POINTS[done] ?? 0 }),
    end: { burst: '0', title: 'Clean hand!', say: 'You took no points at all. That is how you win at Hearts.' },
}
