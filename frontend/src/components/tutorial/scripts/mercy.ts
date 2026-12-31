import type { Spot, Tutorial } from '../types'

const table = (top: string, label = 'Pile'): Spot[] => [{ label: 'Draw', cards: ['back'] }, { label, cards: [top] }]

export const mercy: Tutorial = {
    game: 'mercy',
    name: 'Mercy',
    ask: 'Learn it in 2 minutes. You will play a real hand, one tap at a time.',
    pages: [
        {
            title: 'Your goal', say: 'Get rid of all your cards. Match the colour, or the number or symbol, of the top card.',
            foot: 'Nothing fits? Draw from the deck. Hold 25 cards and you are out.',
        },
        {
            title: 'Draw cards', say: 'They stack. Answer with a draw card of the same size or bigger, or take the whole pile.',
            groups: [{ kind: 'dead', label: '+2 then +6 makes 8', cards: ['red draw2', 'wild draw6'] }],
        },
        {
            title: 'Special numbers', say: '7 lets you swap hands with a player you choose. 0 passes every hand to the next player.',
            groups: [{ kind: 'plain', cards: ['blue 7', 'green 0'] }],
        },
        {
            title: 'More special cards', say: 'Skip everyone lets you play again. Discard all throws every card of that colour.',
            groups: [{ kind: 'plain', cards: ['yellow skipEveryone', 'green discardAll'] }],
            foot: 'With one card left, press MERCY! or you are penalised.',
        },
    ],
    hand: ['red 2', 'yellow 4', 'green skip', 'green discardAll', 'green 8', 'green 1', 'wild draw6', 'red 3', 'red 1'],
    table: table('red 5'),
    steps: [
        { title: 'Play the red 2', say: 'Red matches red.', pick: ['red 2'], hand: ['yellow 4', 'green skip', 'green discardAll', 'green 8', 'green 1', 'wild draw6', 'red 3', 'red 1'], table: table('red 2') },
        { title: 'Their turn', say: 'They played a yellow 2: same number. The colour is now yellow.', table: table('yellow 2') },
        { title: 'Play the yellow 4', say: 'Yellow matches yellow.', pick: ['yellow 4'], hand: ['green skip', 'green discardAll', 'green 8', 'green 1', 'wild draw6', 'red 3', 'red 1'], table: table('yellow 4') },
        { title: 'Their turn', say: 'They played a green 4. Now your green cards can go.', table: table('green 4') },
        { title: 'Skip them', say: 'With two players, Skip means you play again.', pick: ['green skip'], hand: ['green discardAll', 'green 8', 'green 1', 'wild draw6', 'red 3', 'red 1'], table: table('green skip') },
        { title: 'Discard all green', say: 'One card throws all your green cards away.', pick: ['green discardAll'], hand: ['wild draw6', 'red 3', 'red 1'], table: table('green 8') },
        { title: 'They hit you with +2', say: 'Do not take it yet. You can answer.', table: table('green draw2') },
        { title: 'Stack your +6', say: 'Tap it, then choose red, the colour you hold.', pick: ['wild draw6'], button: 'Red', hand: ['red 3', 'red 1'], table: table('wild draw6', 'Colour: red') },
        { title: 'They take 8 cards', say: 'They had no draw card, so the whole pile of 8 is theirs.', table: table('wild draw6', 'Colour: red') },
        { title: 'Play the red 3', say: 'This leaves you with one card.', pick: ['red 3'], hand: ['red 1'], table: table('red 3') },
        { title: 'Shout MERCY!', say: 'Press it now, before someone catches you.', button: 'MERCY!' },
        { title: 'Their turn', say: 'They played a red 9.', table: table('red 9') },
        { title: 'Play your last card', say: 'Red on red. Finish it!', pick: ['red 1'], hand: [], table: table('red 1') },
    ],
    meter: hand => ({ label: 'Your cards', value: hand.length }),
    end: { burst: 'MERCY!', title: 'You won!', say: 'You emptied your hand. Remember: 25 cards and you are out.' },
}
