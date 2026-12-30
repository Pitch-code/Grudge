/**
 * What search engines and visitors read about each classic card game. The build
 * writes it into that game's own HTML page (vite.config.ts) and GameAbout.vue
 * shows the same words on screen.
 */
export interface GamePage {
    path: string
    name: string
    title: string
    description: string
    intro: string
    how: string[]
    faqs: { q: string; a: string }[]
}

const title = (name: string) => `${name} online, free with friends or bots | MercyDeck`
const free = (name: string) => ({
    q: `Is ${name} on MercyDeck free?`,
    a: `Yes. ${name} runs in your web browser on a phone or a computer, with nothing to download and nothing to pay.`,
})

export const GAME_PAGES: Record<string, GamePage> = {
    'crazy-eights': {
        path: '/crazy-eights',
        name: 'Crazy Eights',
        title: title('Crazy Eights'),
        description: 'Play Crazy Eights online for free. Match the suit or number, use an 8 to change suit, and empty your hand first. Play friends or the computer.',
        intro: 'Crazy Eights is a quick shedding game: the first player with no cards left wins the round. It is easy to learn in a minute, so it works well for mixed groups and children.',
        how: [
            'Each turn, play a card that matches the top card by suit or number.',
            'An 8 can be played on anything, and you pick the next suit.',
            'If nothing fits, draw until you can play.',
            'A 2 makes the next player draw two, a Queen skips them and an Ace turns play around.',
        ],
        faqs: [
            { q: 'How many cards do you deal in Crazy Eights?', a: 'On MercyDeck, two players get seven cards each, and three or more players get five each.' },
            free('Crazy Eights'),
        ],
    },
    hearts: {
        path: '/hearts',
        name: 'Hearts',
        title: title('Hearts'),
        description: 'Play Hearts online for free. Pass three cards, dodge the hearts and the queen of spades, or shoot the moon. Four players, with friends or the computer.',
        intro: 'Hearts is a trick-taking game for four players where points are bad. The lowest score wins, so every trick is a small decision about what you can afford to take.',
        how: [
            'Each player gets 13 cards and passes three of them before play.',
            'Follow the suit that was led if you can. The highest card of that suit takes the trick.',
            'Each heart is worth 1 point and the queen of spades is worth 13.',
            'Take every heart and the queen to shoot the moon: everyone else gets 26 points instead.',
        ],
        faqs: [
            { q: 'When does a game of Hearts end?', a: 'A match ends when someone reaches 100 points. The player with the lowest score wins.' },
            free('Hearts'),
        ],
    },
    durak: {
        path: '/durak',
        name: 'Durak',
        title: title('Durak'),
        description: 'Play Durak online for free, the popular attack and defence card game with trumps. Two to six players, with friends or the computer. No download.',
        intro: 'Durak is an attack and defence game with a trump suit. There is no single winner: the last player left holding cards is the durak, the fool.',
        how: [
            'Play uses 36 cards, from 6 to Ace, and everyone starts with six.',
            'The defender beats each attack with a higher card of the same suit, or with a trump.',
            'Other players can add cards of a rank already on the table.',
            'A defender who cannot or will not beat the cards picks them all up.',
        ],
        faqs: [
            { q: 'What does Durak mean?', a: 'Durak is the Russian word for fool. It is the name given to the player who is left with cards at the end.' },
            free('Durak'),
        ],
    },
    shed: {
        path: '/shed',
        name: 'Shed',
        title: title('Shed (Shithead)'),
        description: 'Play Shed, also called Shithead, online for free. Clear your hand, then your face-up cards, then flip the hidden ones. Friends or computer.',
        intro: 'Shed, known to many people as Shithead, is a shedding game with three layers: your hand, your face-up cards and your face-down cards. The last player holding cards loses.',
        how: [
            'Play a card equal to or higher than the top of the pile, or pick up the whole pile.',
            'A 2 goes on anything, and a 7 forces the next card to be 7 or lower.',
            'A 10, or four of a rank in a row, burns the pile and you play again.',
            'When the draw pile and your hand are gone, play your face-up cards, then your hidden ones blind.',
        ],
        faqs: [
            { q: 'Can you swap cards before the game starts?', a: 'Yes. You can swap cards in your hand with your face-up cards, so your strongest cards are kept for the end.' },
            free('Shed'),
        ],
    },
    gin: {
        path: '/gin',
        name: 'Gin Rummy',
        title: title('Gin Rummy'),
        description: 'Play Gin Rummy online for free. Build sets and runs, knock with 10 or less, or go gin for a bonus. Two players, with a friend or the computer.',
        intro: 'Gin Rummy is a two-player game of sets and runs. You try to arrange your ten cards before your opponent does, while watching what they pick up.',
        how: [
            'Draw from the draw pile or the discard pile, then discard one card.',
            'A set is three or four cards of one rank. A run is three or more cards of one suit in order.',
            'Knock when your unmatched cards add up to 10 or less.',
            'Go gin with no unmatched cards for a 25 point bonus.',
        ],
        faqs: [
            { q: 'What is an undercut in Gin Rummy?', a: 'If your opponent has the same or fewer unmatched points when you knock, they score the difference plus 25.' },
            free('Gin Rummy'),
        ],
    },
    rummy: {
        path: '/rummy',
        name: '500 Rummy',
        title: title('500 Rummy'),
        description: 'Play 500 Rummy online for free. Meld sets and runs, pick cards back up from the discards, and race to 500 points. With friends or the computer.',
        intro: '500 Rummy rewards building as much as you can. You score the cards you put down and lose points for the cards still in your hand.',
        how: [
            'Draw from the draw pile, or take a card from the discards together with every card above it.',
            'Put down sets and runs, and add cards to any meld on the table.',
            'Cards 2 to 10 count their number, picture cards count 10 and an Ace counts 15.',
            'The first player to reach 500 points wins the match.',
        ],
        faqs: [
            { q: 'Can you take more than one card from the discard pile?', a: 'Yes. You can take any card in the discards along with all the cards above it, as long as you use that card right away.' },
            free('500 Rummy'),
        ],
    },
}
