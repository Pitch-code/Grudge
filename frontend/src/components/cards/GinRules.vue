<script setup lang="ts">
import LessonButton from '../lessons/LessonButton.vue'
import RulesSheet from './RulesSheet.vue'
defineEmits<{ close: [] }>()
</script>

<template>
  <RulesSheet title="Gin Rummy rules" @close="$emit('close')">
    <p class="lead">Put your ten cards into sets and runs before your opponent does.</p>
      <LessonButton game="gin" />
    <h3>Melds and deadwood</h3>
    <ul>
      <li>A <b>set</b> is three or four cards of one rank.</li>
      <li>A <b>run</b> is three or more cards of one suit in order. The Ace is low.</li>
      <li>Everything else is <b>deadwood</b>: Ace 1, number cards their number, J Q K 10.</li>
    </ul>
    <h3>The first card</h3>
    <p>One card is turned up. The player who did not deal may take it. If they pass, the dealer may. If both pass, play starts from the draw pile.</p>
    <h3>Your turn</h3>
    <p>Tap the <b>draw pile</b> or the <b>discard pile</b> to take a card, then pick a card and press <b>Discard</b>. A card taken from the discard pile cannot go straight back.</p>
    <h3>Knock and gin</h3>
    <ul>
      <li>With <b>10 or less</b> deadwood you may <b>Knock</b> as you discard.</li>
      <li>Your opponent may lay cards off on your melds. You score the difference.</li>
      <li>If their deadwood is not higher than yours, they score the difference plus 25. That is an <b>undercut</b>.</li>
      <li>With no deadwood it is <b>Gin</b>: you score their deadwood plus 25, and nothing can be laid off.</li>
    </ul>
    <p>If only two cards are left in the draw pile and nobody has knocked, nobody scores. A match goes to 100.</p>
    <h3>Online</h3>
    <p>You have 30 seconds for each step. Miss two in a row and a computer player takes your seat. Empty seats may be filled by computer players.</p>
  </RulesSheet>
</template>
