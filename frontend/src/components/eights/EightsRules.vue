<script setup lang="ts">
import LessonButton from '../lessons/LessonButton.vue'
import { X } from 'lucide-vue-next'
import Modal from '../ui/Modal.vue'
import RulesTabs from '../RulesTabs.vue'
defineEmits<{ close: [] }>()
</script>

<template>
  <Modal close-on-backdrop aria-label="Crazy Eights rules" @close="$emit('close')">
    <div class="er">
      <header><h2>How to play</h2><button v-focus-ring aria-label="Close" @click="$emit('close')"><X :size="20" :stroke-width="2" aria-hidden="true" /></button></header>
      <RulesTabs />
      <p class="lead">Be the first to get rid of all your cards.</p>
      <LessonButton game="eights" />
      <h3>Your turn</h3>
      <ul>
        <li>Play a card that matches the top card's <b>suit</b> or <b>number</b>.</li>
        <li>An <b>8</b> goes on anything. You choose the next suit.</li>
        <li>Nothing fits? Draw until you can play. When no cards are left to draw, you pass.</li>
        <li>You may also draw one card when you could play, for example to save an 8.</li>
      </ul>
      <h3>The deal</h3>
      <p>Two players get 7 cards each. Three or more get 5. A second deck is added for six players. When the pile runs out, the played cards are shuffled back in, up to three times a round.</p>
      <h3>Scoring</h3>
      <p>The winner takes points for every card left in the other hands: 50 for an 8, 10 for a 10, jack, queen or king, 1 for an ace, and face value for the rest. If nobody can play, the lowest hand wins the difference.</p>
      <p>In a match, rounds go on until someone reaches 100 points, or 150 with three players, 200 with four, and so on.</p>
      <h3>Action rules</h3>
      <ul>
        <li><b>2</b>: the next player draws two, unless they play another 2. They add up.</li>
        <li><b>Queen</b>: the next player is skipped.</li>
        <li><b>Ace</b>: play changes direction. With two players you go again.</li>
      </ul>
      <h3>Online</h3>
      <p>You have 30 seconds a turn. Miss two turns in a row and a computer player takes your seat. Empty seats may be filled by computer players.</p>
    </div>
  </Modal>
</template>

<style scoped>
.er { width: min(520px, calc(100vw - 32px)); padding: var(--spacing-6); border-radius: var(--radius-lg); background: var(--bg-concrete-light); color: var(--text-secondary); }
header { display: flex; justify-content: space-between; align-items: center; }
header button { display: grid; place-items: center; width: 44px; height: 44px; margin-right: calc(var(--spacing-3) * -1); background: none; border: none; color: var(--text-secondary); cursor: pointer; }
h2 { font-size: var(--text-2xl); color: var(--text-primary); }
h3 { margin: var(--spacing-4) 0 var(--spacing-1); font-size: var(--text-base); color: var(--text-primary); }
.lead { font-size: var(--text-lg); color: var(--text-primary); }
ul { padding-left: var(--spacing-4); }
li { margin-bottom: var(--spacing-1); }
b { color: var(--text-primary); }
p + p { margin-top: var(--spacing-2); }
</style>
