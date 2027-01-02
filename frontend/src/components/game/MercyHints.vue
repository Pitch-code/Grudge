<script setup lang="ts">
/** Says what each special Mercy card does, as it lands. */
import { computed } from 'vue'
import TableTip from '../TableTip.vue'

const props = defineProps<{
  card?: { id: string; type: string; value?: number | null } | null
  /** It is your turn and nothing in your hand can be played. */
  mustDraw?: boolean
}>()

const WORDS: Record<string, string> = {
  skip: 'Skip: the next player misses a turn.',
  reverse: 'Reverse: play now goes the other way.',
  draw2: '+2: the next player draws 2, or stacks another draw card.',
  draw4: '+4: the next player draws 4, or stacks another draw card.',
  draw6: '+6: the next player draws 6, or stacks another draw card.',
  draw10: '+10: the next player draws 10, or stacks another draw card.',
  wildReverseDraw4: 'Reverse +4: direction changes and the next player faces 4.',
  wildColorRoulette: 'Color Roulette: the next player picks a colour and draws until it appears.',
  skipEveryone: 'Skip Everyone: the same player goes again.',
  discardAll: 'Discard All: every card of that colour is thrown away.',
}
const note = computed(() => {
  const c = props.card
  if (!c) return ''
  if (c.type === 'number' && c.value === 0) return 'A 0: every hand moves one seat along.'
  if (c.type === 'number' && c.value === 7) return 'A 7: the player may swap hands with someone.'
  return WORDS[c.type] ?? ''
})
</script>

<template>
  <TableTip inline :note="note" :note-key="card?.id ?? null" :stuck="mustDraw ? 'No card to play. Tap the deck to draw.' : ''" />
</template>
