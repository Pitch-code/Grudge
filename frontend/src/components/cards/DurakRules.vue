<script setup lang="ts">
import LessonButton from '../lessons/LessonButton.vue'
import RulesSheet from './RulesSheet.vue'
defineEmits<{ close: [] }>()
</script>

<template>
  <RulesSheet title="Durak rules" @close="$emit('close')">
    <p class="lead">Get rid of your cards. The last one holding any is the durak, the fool.</p>
      <LessonButton game="durak" />
    <h3>The deal</h3>
    <p>Two to six players, 36 cards (6 up to Ace), six cards each. The face-up card under the pile shows the <b>trump</b> suit. The lowest trump attacks first; after that, the durak is attacked.</p>
    <h3>A bout</h3>
    <ul>
      <li>The attacker plays any card.</li>
      <li>The defender <b>beats</b> it with a higher card of the same suit, or with any trump. A trump is only beaten by a higher trump.</li>
      <li>Then the others may <b>add</b> a card whose rank is already on the table, in turn, or press Done.</li>
      <li>At most six attack cards, and never more than the defender held at the start.</li>
      <li>The defender can <b>take</b> instead. Others may still pile on, and the defender picks up everything and misses a turn.</li>
      <li>Beat everything and the cards are cleared away. Now you attack.</li>
    </ul>
    <h3>After each bout</h3>
    <p>Everyone draws back up to six, attacker first and defender last. When the pile is empty, players who run out are safe.</p>
    <h3>3 strikes</h3>
    <p>In a match, play goes on until someone has been the durak three times. Fewest strikes wins.</p>
    <h3>Online</h3>
    <p>You have 30 seconds to act. Miss two turns in a row and a computer player takes your seat. Empty seats may be filled by computer players.</p>
  </RulesSheet>
</template>
