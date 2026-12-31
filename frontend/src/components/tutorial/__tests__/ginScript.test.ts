import { describe, expect, it } from 'vitest'
import { deadwood, gin, type Gin } from '../../../../../shared/gin/engine'
import { FIRST, START, STEPS, THEIRS, card, stateAt } from '../ginScript'

describe('the guided Gin hand', () => {
  it('uses every card only once', () => {
    const seen = [...START, FIRST, ...THEIRS, card('5D'), card('KC')]
    expect(new Set(seen).size).toBe(seen.length)
    expect(START).toHaveLength(10)
  })

  it('is a legal game that ends in gin', () => {
    const s: Gin = { phase: 'first', hands: [[...START], [...THEIRS]], stock: [card('KC'), card('4S'), card('6S'), card('7C')], pile: [FIRST], turn: 0, dealer: 1, passes: 0, taken: null, by: 1, last: null, end: null, turns: 0 }
    for (const step of STEPS) {
      if (step.theirs) {
        s.pile.push(step.theirs)
        s.turn = 0
        s.phase = 'draw'
      } else if (step.target === 'discard' || step.target === 'stock') {
        expect(gin.apply(s, 0, { kind: 'draw', from: step.target }, Math.random)).toBe(true)
      } else if (step.target === 'card' || step.target === 'gin') {
        expect(gin.apply(s, 0, { kind: 'discard', card: step.card!, knock: step.target === 'gin' }, Math.random)).toBe(true)
      }
    }
    expect(s.end?.gin).toBe(true)
    expect(s.end?.winner).toBe(0)
    expect(s.end!.points).toBeGreaterThan(25)
    expect(deadwood(stateAt(STEPS.length).hand)).toBe(0)
  })

  it('lowers the deadwood as it goes', () => {
    expect(deadwood(stateAt(STEPS.length - 1).hand)).toBeLessThan(deadwood(START))
  })
})
