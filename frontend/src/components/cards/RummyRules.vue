<script setup lang="ts">
import LessonButton from '../lessons/LessonButton.vue'
import RulesSheet from './RulesSheet.vue'
defineEmits<{ close: [] }>()
</script>

<template>
  <RulesSheet title="500 Rummy rules" @close="$emit('close')">
    <p class="lead">Put down more points than you are left holding. First to 500 wins the match.</p>
      <LessonButton game="rummy" />
    <h3>Melds</h3>
    <ul>
      <li>A <b>set</b> is three or four cards of one rank.</li>
      <li>A <b>run</b> is three or more cards of one suit in order. The Ace goes low or high, not round the corner.</li>
      <li>You may <b>lay off</b> single cards on anyone's meld. They score for you.</li>
    </ul>
    <h3>Your turn</h3>
    <ul>
      <li>Tap the <b>draw pile</b>, or tap a card in the <b>discards</b>. You take it with every card above it, and must use that card at once.</li>
      <li>Pick cards and press <b>Meld</b>. Pick one card and press <b>Lay off</b>, or tap a glowing meld.</li>
      <li>Finish by picking a card and pressing <b>Discard</b>.</li>
    </ul>
    <h3>Scoring</h3>
    <p>2 to 10 count their number, J Q K count 10, an Ace counts 15 (1 under a two). The deal ends when someone has no cards left, or the draw pile is used up and the next player takes nothing. Cards still in your hand count against you.</p>
    <h3>Online</h3>
    <p>You have 30 seconds for each step. Miss two in a row and a computer player takes your seat. Empty seats may be filled by computer players.</p>
  </RulesSheet>
</template>
