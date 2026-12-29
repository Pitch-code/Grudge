<script setup lang="ts">
/** How to play, for every game. It opens on the game you are on. */
import { computed, provide, shallowRef } from 'vue'
import MercyRules from './MercyRules.vue'
import EightsRules from './eights/EightsRules.vue'
import HeartsRules from './cards/HeartsRules.vue'
import DurakRules from './cards/DurakRules.vue'
import ShedRules from './cards/ShedRules.vue'
import GinRules from './cards/GinRules.vue'
import RummyRules from './cards/RummyRules.vue'
import { rulesPickKey } from './rulesPick'
import { currentRoute } from '../utils/routes'

defineEmits<{ close: [] }>()

const RULES = [
  { id: 'mercy', name: 'Mercy', view: MercyRules },
  { id: 'eights', name: 'Crazy Eights', view: EightsRules },
  { id: 'hearts', name: 'Hearts', view: HeartsRules },
  { id: 'durak', name: 'Durak', view: DurakRules },
  { id: 'shed', name: 'Shed', view: ShedRules },
  { id: 'gin', name: 'Gin', view: GinRules },
  { id: 'rummy', name: '500 Rummy', view: RummyRules },
]

function here(): string {
  const r = currentRoute.value
  if (r.name === 'eights') return 'eights'
  return r.name === 'cards' ? r.game : 'mercy'
}
const current = shallowRef(here())
const view = computed(() => (RULES.find(r => r.id === current.value) ?? RULES[0]!).view)

provide(rulesPickKey, {
  games: RULES.map(({ id, name }) => ({ id, name })),
  current,
  pick: (id: string) => { current.value = id },
})
</script>

<template>
  <component :is="view" :key="current" @close="$emit('close')" />
</template>
