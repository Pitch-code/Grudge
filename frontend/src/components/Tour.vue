<script setup lang="ts">
/** A first visit's short tour of the lobby: four cards, and Skip at any point. */
import { computed, ref } from 'vue'
import Modal from './ui/Modal.vue'
import Button from './ui/Button.vue'
import LessonButton from './lessons/LessonButton.vue'
import { markTourSeen, nameAsked, tourSeen } from '../composables/useFirstVisit'
import { useAuthStore } from '../stores/authStore'

const STEPS = [
  { title: 'Seven card games', text: 'Pick a game in the row at the top. You are on Mercy now.' },
  { title: 'Practise first', text: 'Choose Play vs bot to play against the computer. Nobody is waiting for you.' },
  { title: 'Play with friends', text: 'Create a room and share the link. A friend with a code uses Join with code.' },
  { title: 'Sit at a public table', text: 'Take a seat to play straight away. Computer players fill empty seats.' },
]

const auth = useAuthStore()
const at = ref(0)
const open = computed(() => nameAsked.value && !tourSeen.value && auth.isAuthenticated && auth.isAnonymous)
const last = computed(() => at.value === STEPS.length - 1)
function next() { if (last.value) markTourSeen(); else at.value++ }
</script>

<template>
  <Modal :open="open" aria-label="A short tour" @close="markTourSeen">
    <div class="tour">
      <p class="count">{{ at + 1 }} of {{ STEPS.length }}</p>
      <h2>{{ STEPS[at]!.title }}</h2>
      <p>{{ STEPS[at]!.text }}</p>
      <LessonButton v-if="last" game="mercy" text="▶ Learn Mercy in one minute" />
      <Button variant="primary" size="md" block @click="next">{{ last ? 'Start playing' : 'Next' }}</Button>
      <button type="button" class="skip" @click="markTourSeen">Skip the tour</button>
    </div>
  </Modal>
</template>

<style scoped>
.tour { display: flex; flex-direction: column; gap: var(--spacing-3); width: min(320px, calc(100vw - 32px)); padding: var(--spacing-4); border-radius: var(--radius-lg); background: var(--bg-concrete-light); text-align: center; color: var(--text-primary); font-family: var(--font-body); }
h2 { margin: 0; font-family: var(--font-display); letter-spacing: 0.04em; }
p { margin: 0; line-height: 1.45; }
.count { font-size: var(--text-xs); color: var(--color-hazard); font-weight: 700; }
.skip { min-height: 36px; background: none; border: none; color: var(--text-secondary); text-decoration: underline; cursor: pointer; }
</style>
