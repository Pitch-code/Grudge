import type { InjectionKey, Ref } from 'vue'

/** Set by the all-games rules window, so each game's rules can offer the others. */
export const rulesPickKey: InjectionKey<{
  games: { id: string; name: string }[]
  current: Readonly<Ref<string>>
  pick: (id: string) => void
}> = Symbol('rulesPick')
