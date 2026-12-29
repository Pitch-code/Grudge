<template>
  <Modal sheet :close-on-esc="false" aria-label="Select a player to swap hands with">
    <div class="select-card">
      <header class="select-header">
        <Shuffle class="select-icon" :size="20" :stroke-width="2" aria-hidden="true" />
        <h3 class="select-title">SWAP HANDS</h3>
      </header>

      <p class="select-desc">
        You have <strong>{{ cardsText(myCardCount) }}</strong>. Swapping is optional.
      </p>
      <p v-if="firstTime" class="select-tip">
        <strong>New to this?</strong> A 7 lets you trade your whole hand with one player.
        You win by running out of cards, so trading for a bigger hand usually hurts you.
      </p>

      <ul class="players-list">
        <li v-for="player in eligiblePlayers" :key="player.id">
          <button
            v-focus-ring
            class="player-btn"
            :class="{ 'player-btn--armed': armed === player.id }"
            @click="pick(player)"
          >
            <span class="player-name">{{ player.name }}</span>
            <span class="player-cards">{{ cardsText(player.hand.length) }}</span>
          </button>
          <p v-if="armed === player.id" class="swap-warning" role="alert">
            You would get {{ cardsText(player.hand.length) }} and give {{ player.name }} your
            {{ cardsText(myCardCount) }}. Tap again to swap anyway.
          </p>
        </li>
      </ul>

      <Button variant="hazard" size="md" block @click="$emit('skip')">
        KEEP MY HAND
      </Button>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Shuffle } from 'lucide-vue-next'
import type { Player } from '../../types/card'
import { vFocusRing } from '../../directives/focusRing'
import Modal from '../ui/Modal.vue'
import Button from '../ui/Button.vue'
import { markTipSeen, tipSeen } from './mercyTips'

const props = defineProps<{
  eligiblePlayers: Player[]
  myCardCount: number
}>()

const emit = defineEmits<{
  (e: 'select', playerId: string): void
  (e: 'skip'): void
}>()

const firstTime = !tipSeen('seven')
onMounted(() => markTipSeen('seven'))

const cardsText = (n: number) => `${n} ${n === 1 ? 'card' : 'cards'}`

// A trade for a bigger hand takes a second tap on the same player.
const armed = ref<string | null>(null)
function pick(player: Player) {
  if (player.hand.length > props.myCardCount && armed.value !== player.id) armed.value = player.id
  else emit('select', player.id)
}
</script>

<style scoped>
.select-card {
  background: linear-gradient(180deg, #18191b 0%, #0a0a0b 100%);
  border: 1px solid rgba(255, 204, 0, 0.2);
  border-radius: var(--radius-md);
  padding: var(--spacing-6);
  width: 100%;
  max-width: 420px;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
  max-height: 85dvh;
  overflow-y: auto;
  box-shadow: 0 0 40px rgba(255, 204, 0, 0.1);
}

.select-header {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
}

.select-icon {
  color: var(--color-hazard);
  flex-shrink: 0;
}

.select-title {
  font-family: var(--font-display);
  font-size: var(--text-lg);
  color: var(--color-hazard);
  letter-spacing: 0.15em;
  margin: 0;
}

.select-desc {
  font-family: var(--font-body);
  font-size: var(--text-sm);
  color: var(--text-secondary);
  margin: 0;
}

.select-tip {
  font-family: var(--font-body);
  font-size: var(--text-sm);
  color: var(--text-primary);
  margin: 0;
  padding: var(--spacing-3);
  border-left: 3px solid var(--color-hazard);
  background: rgba(255, 204, 0, 0.08);
}

.player-btn--armed {
  border-color: #ff5a4d;
}

.swap-warning {
  font-family: var(--font-body);
  font-size: var(--text-sm);
  color: #ff8a80;
  margin: var(--spacing-1) 0 0;
}

.players-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.player-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-3);
  padding: var(--spacing-3) var(--spacing-4);
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
  font-family: var(--font-body);
  font-size: var(--text-base);
  cursor: pointer;
  border-radius: var(--radius-sm);
  min-height: 44px;
  transition:
    border-color var(--duration-snap) var(--ease-snap),
    background var(--duration-snap) var(--ease-snap),
    transform var(--duration-snap) var(--ease-snap);
}

.player-btn:hover {
  border-color: var(--color-hazard);
  background: rgba(255, 204, 0, 0.06);
  transform: translateX(4px);
}

.player-name {
  font-weight: bold;
}

.player-cards {
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  color: var(--text-muted);
  letter-spacing: 0.1em;
}

.player-btn:hover .player-cards {
  color: var(--color-hazard);
}

@media (max-width: 480px) {
  .select-card {
    padding: var(--spacing-4);
  }
}
</style>
