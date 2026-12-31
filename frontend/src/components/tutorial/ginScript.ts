/** The guided Gin Rummy hand: fixed cards, one move at a time. */
import type { CardId } from '../../../../shared/cards/deck'

/** 'QH' is the Queen of hearts. */
export const card = (s: string): CardId => `${s.slice(-1)}-${s.slice(0, -1)}-0`
const cards = (s: string) => s.split(' ').map(card)

export const START = cards('9S 4H QC 2C 7H JC 8S 5H KD 9D')
export const FIRST = card('6H')
/** What the other player holds after their turns. */
export const THEIRS = cards('AS 2S 3S 8H 8D 8C QH QD 5C 3D')

export type Target = 'discard' | 'stock' | 'sort' | 'card' | 'gin' | 'next'
export interface Step {
  target: Target
  /** The card to tap, when the target is a card. */
  card?: CardId
  title: string
  say: string
  /** The other player throws this card. */
  theirs?: CardId
  /** What comes off the draw pile. */
  draws?: CardId
}

export const STEPS: Step[] = [
  { target: 'discard', title: 'Take the 6 of hearts', say: 'With your 4, 5 and 7 of hearts it makes a run: 3 or more cards of one suit in a row.' },
  { target: 'sort', title: 'Tap Sort', say: 'Sort puts your groups together. Green sets and blue runs are finished. Red cards are deadwood.' },
  { target: 'card', card: card('KD'), title: 'Throw the King', say: 'It fits nothing and costs 10 points. Tap it to throw it away.' },
  { target: 'next', title: 'Their turn', say: 'They threw a 9 of clubs. You hold two 9s already!', theirs: card('9C') },
  { target: 'discard', title: 'Take the 9 of clubs', say: 'Three cards with the same number make a set.' },
  { target: 'card', card: card('8S'), title: 'Throw the 8', say: 'It is loose. Throwing it lowers your deadwood.' },
  { target: 'next', title: 'Their turn', say: 'They threw a 5 of diamonds. It does not help you.', theirs: card('5D') },
  { target: 'stock', title: 'Draw from the pile', say: 'When the thrown card does not help, take a hidden one.', draws: card('KC') },
  { target: 'gin', card: card('2C'), title: 'Press GIN!', say: 'The King finishes your Jack, Queen, King run. Throwing the 2 leaves no deadwood at all.' },
]

export interface State {
  hand: CardId[]
  pile: CardId[]
  sorted: boolean
}

/** The table after the first `done` steps. */
export function stateAt(done: number): State {
  let hand = [...START]
  let pile: CardId[] = [FIRST]
  let sorted = false
  for (const s of STEPS.slice(0, done)) {
    if (s.theirs) pile = [...pile, s.theirs]
    else if (s.target === 'discard') { hand = [...hand, pile[pile.length - 1]!]; pile = pile.slice(0, -1) }
    else if (s.target === 'stock') hand = [...hand, s.draws!]
    else if (s.target === 'sort') sorted = true
    else if (s.target === 'card' || s.target === 'gin') { hand = hand.filter(c => c !== s.card); pile = [...pile, s.card!] }
  }
  return { hand, pile, sorted }
}
