<script setup lang="ts">
/** Asks a new guest what to be called, once, so they can find themselves on the boards. */
import { computed, ref, watch } from 'vue'
import Modal from './ui/Modal.vue'
import Button from './ui/Button.vue'
import { useAuthStore } from '../stores/authStore'

const KEY = 'nameAsked'
const asked = () => { try { return localStorage.getItem(KEY) === '1' } catch { return true } }
const done = ref(asked())
const auth = useAuthStore()
const open = computed(() => !done.value && auth.isAuthenticated && auth.isAnonymous && auth.username !== 'Player')

const name = ref('')
const problem = ref('')
const saving = ref(false)
watch(open, on => { if (on) name.value = auth.username }, { immediate: true })

function close() {
  done.value = true
  try { localStorage.setItem(KEY, '1') } catch { /* Asked again next visit. */ }
}
async function save() {
  const wanted = name.value.trim()
  if (!wanted || wanted === auth.username) { close(); return }
  saving.value = true
  problem.value = ''
  const res = await auth.updateUsername(wanted)
  saving.value = false
  if (res.success) close()
  else problem.value = res.error ?? 'Could not save that name'
}
</script>

<template>
  <Modal :open="open" aria-label="Choose your name" @close="close">
    <form class="name-ask" @submit.prevent="save">
      <h2>Choose your name</h2>
      <p>Other players see it, and you can find yourself on the leaderboard.</p>
      <input v-model="name" maxlength="20" autocomplete="off" aria-label="Your name" />
      <p v-if="problem" class="bad" role="alert">{{ problem }}</p>
      <Button type="submit" variant="primary" size="md" block :disabled="saving">{{ saving ? 'One moment' : 'Use this name' }}</Button>
      <button type="button" class="later" @click="close">Keep {{ auth.username }}</button>
    </form>
  </Modal>
</template>

<style scoped>
.name-ask { display: flex; flex-direction: column; gap: var(--spacing-3); width: min(320px, 100%); padding: var(--spacing-4); text-align: center; color: var(--text-primary); font-family: var(--font-body); }
h2 { margin: 0; font-family: var(--font-display); letter-spacing: 0.06em; }
p { margin: 0; font-size: var(--text-sm); color: var(--text-secondary); }
input { height: 44px; padding: 0 12px; font-size: 16px; text-align: center; color: var(--text-primary); background: #0b0b0d; border: 1px solid #444; border-radius: var(--radius-sm); }
.bad { color: #ff6b76; }
.later { min-height: 36px; background: none; border: none; color: var(--text-secondary); text-decoration: underline; cursor: pointer; }
</style>
