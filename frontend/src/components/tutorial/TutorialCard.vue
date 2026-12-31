<script setup lang="ts">
/** One card in a tutorial: a classic card, a Mercy card or a card back. */
import { computed } from 'vue'
import PlayingCard from '../eights/PlayingCard.vue'
import MercyCard from '../game/Card.vue'
import type { Card, CardColor, CardType } from '../../types/card'
import { card as classic } from './ginScript'

const props = defineProps<{ card: string }>()
const mercy = computed<Card | null>(() => {
  const [color, what] = props.card.split(' ')
  if (!what) return null
  const digit = /^\d$/.test(what)
  return { id: props.card, color: color as CardColor, type: (digit ? 'number' : what) as CardType, value: digit ? Number(what) : undefined }
})
</script>

<template>
  <MercyCard v-if="mercy" :card="mercy" :size="{ width: 90, height: 128 }" />
  <PlayingCard v-else-if="card === 'back'" back />
  <PlayingCard v-else :card="classic(card)" plain />
</template>
