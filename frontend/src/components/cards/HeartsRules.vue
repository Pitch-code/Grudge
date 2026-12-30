<script setup lang="ts">
import LessonButton from '../lessons/LessonButton.vue'
import RulesSheet from './RulesSheet.vue'
defineEmits<{ close: [] }>()
</script>

<template>
  <RulesSheet title="Hearts rules" @close="$emit('close')">
    <p class="lead">Take as few points as you can. Lowest score wins.</p>
      <LessonButton game="hearts" />
    <h3>The deal</h3>
    <p>Four players, 13 cards each. Before play, you pass three cards: to the left, then the right, then across, then nobody, and round again.</p>
    <h3>Playing</h3>
    <ul>
      <li>The <b>two of clubs</b> starts.</li>
      <li><b>Follow the suit</b> led if you can. If you cannot, play anything.</li>
      <li>The highest card of the suit led takes the trick and leads the next.</li>
      <li>No hearts and no queen of spades on the first trick, unless you hold nothing else.</li>
      <li>You cannot lead a heart until one has been played, unless you hold only hearts.</li>
    </ul>
    <h3>Points</h3>
    <ul>
      <li>Each <b>heart</b> you take: 1 point.</li>
      <li>The <b>queen of spades</b>: 13 points.</li>
      <li><b>Shoot the moon</b>: take all the hearts and the queen, and you get 0 while everyone else gets 26.</li>
    </ul>
    <p>A match ends when someone reaches 100 and one player alone has the lowest score.</p>
    <h3>Online</h3>
    <p>You have 30 seconds to play. Miss two turns in a row and a computer player takes your seat. Empty seats may be filled by computer players.</p>
  </RulesSheet>
</template>
