<script setup lang="ts">
import LessonButton from '../lessons/LessonButton.vue'
import RulesSheet from './RulesSheet.vue'
defineEmits<{ close: [] }>()
</script>

<template>
  <RulesSheet title="Shed rules" @close="$emit('close')">
    <p class="lead">Get rid of all your cards. The last one holding any loses.</p>
      <LessonButton game="shed" />
    <h3>The deal</h3>
    <p>Two to five players, one pack. Each gets three cards face down, three face up on top of them, and three in hand. Before play, <b>swap</b> hand cards with face-up ones: keep your best for later.</p>
    <h3>Your turn</h3>
    <ul>
      <li>The lowest card starts.</li>
      <li>Play one card, or several of the same rank, <b>equal or higher</b> than the top of the pile.</li>
      <li>Draw back up to three while the draw pile lasts.</li>
      <li>If nothing fits, you pick up the whole pile.</li>
    </ul>
    <h3>Special cards</h3>
    <ul>
      <li><b>2</b> goes on anything, and anything goes on it.</li>
      <li><b>7</b>: the next card must be 7 or lower (2 and 10 still work).</li>
      <li><b>10</b> goes on anything and <b>burns</b> the pile. So do four of a rank in a row. Whoever burns plays again.</li>
    </ul>
    <h3>The end game</h3>
    <p>With the draw pile gone and your hand empty, play your face-up cards. Then flip your face-down cards <b>blind</b>. If the card does not fit, it goes to your hand with the pile.</p>
    <h3>Online</h3>
    <p>You have 30 seconds to act. Miss two turns in a row and a computer player takes your seat. Empty seats may be filled by computer players. A very long deal is settled by who holds the most cards.</p>
  </RulesSheet>
</template>
