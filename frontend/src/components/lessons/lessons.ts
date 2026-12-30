/**
 * The practice lessons: a few steps for each game. A card is its id
 * ('H-7-0' for a classic card, 'red 5' or 'wild +10' for Mercy).
 */
export interface Step {
    say: string
    /** What is on the table. */
    top?: string[]
    hand?: string[]
    /** Buttons to answer with, when the answer is not a card. */
    choices?: string[]
    /** The hand cards, or the choices, that are right. With none, the step is only read. */
    right?: number[]
    why?: string
    /** Said after a wrong tap. */
    hint?: string
}

const c = (...ids: string[]) => ids.map(i => `${i}-0`)

export const LESSONS: Record<string, { name: string; steps: Step[] }> = {
    mercy: {
        name: 'Mercy',
        steps: [
            { say: 'Get rid of all your cards to win. Tap a card you can play on this red 5.', top: ['red 5'], hand: ['blue 9', 'red 2', 'green Skip'], right: [1], why: 'Right. Red matches red.', hint: 'Look for the same colour or the same number.' },
            { say: 'Now the colour does not match. Which card can you still play?', top: ['red 5'], hand: ['yellow 3', 'blue 5', 'green 8'], right: [1], why: 'Yes. The same number works, and the colour is now blue.', hint: 'One card has the same number.' },
            { say: 'Nothing in your hand fits. What do you do?', top: ['yellow 1'], hand: ['blue 9', 'red 4'], choices: ['Draw from the deck', 'Play any card'], right: [0], why: 'Right. You keep drawing until a card can be played.', hint: 'A card must match before you can play it.' },
            { say: 'A +2 is aimed at you. Tap the card that passes it on.', top: ['red +2'], hand: ['red 7', 'blue +4', 'red Skip'], right: [1], why: 'Stacked. The next player now faces 6 cards.', hint: 'Only a draw card can answer a draw card.' },
            { say: 'You are about to have one card left. What must you press?', choices: ['MERCY!', 'Leave'], right: [0], why: 'Yes. Forget it and you can be made to draw 10.' },
            { say: 'Last thing: if you ever hold 25 cards, you are out. You are ready to play.' },
        ],
    },
    eights: {
        name: 'Crazy Eights',
        steps: [
            { say: 'Empty your hand first. Tap a card that matches the suit or number.', top: c('H-5'), hand: c('S-9', 'H-K', 'C-2'), right: [1], why: 'Right. Hearts on hearts.', hint: 'Match the suit or the number.' },
            { say: 'No hearts this time. What can you play?', top: c('H-5'), hand: c('D-5', 'S-J', 'C-3'), right: [0], why: 'Yes. A 5 goes on a 5.', hint: 'Look at the number.' },
            { say: 'An 8 is special. Which card goes on anything?', top: c('S-4'), hand: c('D-9', 'H-8', 'C-K'), right: [1], why: 'Right. After an 8 you also choose the next suit.', hint: 'The game is named after it.' },
            { say: 'Nothing fits. What now?', top: c('S-4'), hand: c('D-9', 'H-Q'), choices: ['Draw a card', 'Give up'], right: [0], why: 'Yes. Draw until you can play.' },
            { say: 'That is it. Some tables add action cards; the RULES button explains them.' },
        ],
    },
    hearts: {
        name: 'Hearts',
        steps: [
            { say: 'Take as few points as you can. A club was led. Tap a card you may play.', top: c('C-7'), hand: c('H-4', 'C-10', 'S-Q'), right: [1], why: 'Right. You must follow the suit that was led.', hint: 'Follow the suit if you can.' },
            { say: 'You have no clubs now. Which card is best to throw away?', top: c('C-A'), hand: c('D-3', 'S-Q'), right: [1], why: 'Yes. The queen of spades is worth 13, so give it to someone else.', hint: 'Get rid of the dangerous card.' },
            { say: 'Which of these costs you points if you win it?', hand: c('D-K', 'H-2', 'C-A'), right: [1], why: 'Right. Every heart is 1 point.', hint: 'Think of the name of the game.' },
            { say: 'Before most deals you pass 3 cards to another player. Pass your high, risky ones. You are ready.' },
        ],
    },
    durak: {
        name: 'Durak',
        steps: [
            { say: 'Do not be the last one holding cards. Spades are trump. Beat this heart 8.', top: c('H-8'), hand: c('H-6', 'H-J', 'D-A'), right: [1], why: 'Right. A higher card of the same suit beats it.', hint: 'It must be a higher heart.' },
            { say: 'No higher heart. Spades are trump. What beats the king of hearts?', top: c('H-K'), hand: c('D-A', 'S-6', 'H-9'), right: [1], why: 'Yes. Any trump beats a card that is not a trump.', hint: 'Use a trump.' },
            { say: 'You cannot beat the attack. What can you do?', top: c('S-A'), hand: c('D-7', 'C-9'), choices: ['Take the cards', 'Skip it'], right: [0], why: 'Right. You pick them up and miss your attack.' },
            { say: 'When you attack, others may add cards with a rank already on the table. You are ready.' },
        ],
    },
    shed: {
        name: 'Shed',
        steps: [
            { say: 'Play a card equal to or higher than the top one. Tap one.', top: c('H-9'), hand: c('S-4', 'D-J', 'C-6'), right: [1], why: 'Right. Jack is higher than 9.', hint: 'It must be 9 or higher.' },
            { say: 'Which small card can go on this ace?', top: c('S-A'), hand: c('D-2', 'C-5', 'H-8'), right: [0], why: 'Yes. A 2 goes on anything and starts again.', hint: 'One rank is special.' },
            { say: 'Which card burns the whole pile?', top: c('C-K'), hand: c('H-10', 'D-3', 'S-7'), right: [0], why: 'Right. A 10 burns the pile and you play again.', hint: 'It has two digits.' },
            { say: 'Nothing fits. What happens?', top: c('C-A'), hand: c('D-3', 'S-4'), choices: ['Pick up the pile', 'Draw one card'], right: [0], why: 'Yes. You take the whole pile.' },
            { say: 'After your hand come your face-up cards, then your face-down cards. You are ready.' },
        ],
    },
    gin: {
        name: 'Gin Rummy',
        steps: [
            { say: 'You already hold the 7 of spades and the 7 of hearts. Which card makes a set?', hand: c('D-4', 'D-7', 'C-Q'), right: [1], why: 'Right. Three cards of one rank are a set.', hint: 'Look for another seven.' },
            { say: 'You hold the 4 and 5 of clubs. Which card makes a run with them?', hand: c('D-6', 'C-6', 'S-K'), right: [1], why: 'Yes. A run is three or more in order, one suit.', hint: 'It must be a club.' },
            { say: 'You must throw one card away. Which costs you most if you keep it?', hand: c('C-2', 'S-K', 'D-3'), right: [1], why: 'Right. Unused high cards cost the most points.', hint: 'Picture cards count 10.' },
            { say: 'Your unused cards add up to 8. What may you do?', choices: ['Knock', 'Nothing yet'], right: [0], why: 'Yes. With 10 or less you may knock. With none, it is Gin.', hint: 'The limit is 10.' },
            { say: 'Each turn: take a card from the draw or discard pile, then discard one. You are ready.' },
        ],
    },
    rummy: {
        name: '500 Rummy',
        steps: [
            { say: 'Score by putting cards down. You hold two queens already. Tap the card that completes the set.', hand: c('D-K', 'C-Q', 'S-2'), right: [1], why: 'Right. Three of one rank can be melded.', hint: 'Find the queen.' },
            { say: 'A run of hearts is on the table. Which card can you lay off on it?', top: c('H-4', 'H-5', 'H-6'), hand: c('S-7', 'H-7', 'D-3'), right: [1], why: 'Yes. Laid-off cards score for you.', hint: 'Same suit, next in order.' },
            { say: 'How do you end your turn?', choices: ['Discard a card', 'Draw again'], right: [0], why: 'Right. Draw, meld if you like, then discard.' },
            { say: 'Cards left in your hand count against you. First to 500 wins. You are ready.' },
        ],
    },
}
