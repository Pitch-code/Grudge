<script setup lang="ts">
/** A practice lesson: read a step, tap the right card, move on. Nothing is at stake. */
import { computed, ref } from 'vue'
import { X } from 'lucide-vue-next'
import Modal from '../ui/Modal.vue'
import Button from '../ui/Button.vue'
import PlayingCard from '../eights/PlayingCard.vue'
import { LESSONS } from './lessons'

const props = defineProps<{ game: string }>()
const emit = defineEmits<{ close: [] }>()

const lesson = LESSONS[props.game]!
const at = ref(0)
const picked = ref<number | null>(null)
const step = computed(() => lesson.steps[at.value]!)
const asks = computed(() => !!step.value.right)
const solved = computed(() => picked.value !== null && !!step.value.right?.includes(picked.value))
const last = computed(() => at.value === lesson.steps.length - 1)

const mercy = props.game === 'mercy'
const colour = (id: string) => id.split(' ')[0]
const face = (id: string) => id.slice(id.indexOf(' ') + 1)

function pick(i: number) { if (asks.value && !solved.value) picked.value = i }
function next() {
  if (last.value) { emit('close'); return }
  at.value++
  picked.value = null
}
</script>

<template>
  <Modal :open="true" :aria-label="`${lesson.name} practice lesson`" @close="emit('close')">
    <div class="ls">
      <header>
        <p>{{ lesson.name }} lesson · {{ at + 1 }} of {{ lesson.steps.length }}</p>
        <button v-focus-ring type="button" aria-label="Close lesson" @click="emit('close')"><X :size="20" :stroke-width="2" aria-hidden="true" /></button>
      </header>
      <p class="say">{{ step.say }}</p>

      <template v-if="step.top">
        <p class="label">On the table</p>
        <div class="row">
          <template v-for="id in step.top" :key="`${at}-${id}`">
            <span v-if="mercy" class="m-card" :class="colour(id)">{{ face(id) }}</span>
            <PlayingCard v-else :card="id" />
          </template>
        </div>
      </template>

      <template v-if="step.hand">
        <p class="label">Your cards</p>
        <div class="row">
          <button
            v-for="(id, i) in step.hand" :key="`${at}-${id}`" v-focus-ring type="button" class="pick"
            :class="{ good: solved && step.right?.includes(i), bad: picked === i && !solved }"
            :aria-label="id" @click="pick(i)"
          >
            <span v-if="mercy" class="m-card" :class="colour(id)">{{ face(id) }}</span>
            <PlayingCard v-else :card="id" />
          </button>
        </div>
      </template>

      <div v-if="step.choices" class="choices">
        <button
          v-for="(text, i) in step.choices" :key="`${at}-${text}`" v-focus-ring type="button"
          :class="{ good: solved && step.right?.includes(i), bad: picked === i && !solved }" @click="pick(i)"
        >{{ text }}</button>
      </div>

      <p class="answer" :class="{ good: solved }" role="status">
        <template v-if="solved">{{ step.why }}</template>
        <template v-else-if="picked !== null">Not that one. {{ step.hint ?? 'Try again.' }}</template>
      </p>

      <Button variant="primary" size="md" block :disabled="asks && !solved" @click="next">{{ last ? 'Finish' : 'Next' }}</Button>
    </div>
  </Modal>
</template>

<style scoped>
.ls { --card-w: 52px; width: min(420px, calc(100vw - 24px)); max-height: calc(100vh - 32px); overflow: auto; display: flex; flex-direction: column; gap: var(--spacing-3); padding: var(--spacing-4); border-radius: var(--radius-lg); background: var(--bg-concrete-light); color: var(--text-primary); font-family: var(--font-body); }
header { display: flex; justify-content: space-between; align-items: center; }
header p { margin: 0; font-size: var(--text-xs); font-weight: 700; color: var(--color-hazard); }
header button { display: grid; place-items: center; width: 44px; height: 44px; background: none; border: none; color: var(--text-secondary); cursor: pointer; }
.say { margin: 0; font-size: var(--text-lg); line-height: 1.4; }
.label { margin: 0; font-size: var(--text-xs); color: var(--text-secondary); text-align: center; }
.row { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px; }
.pick { padding: 3px; background: none; border: 2px solid transparent; border-radius: 10px; cursor: pointer; }
.pick.good, .choices .good { border-color: #00ff66; }
.pick.bad, .choices .bad { border-color: #ff4d5e; }
.m-card { display: grid; place-items: center; width: var(--card-w); height: calc(var(--card-w) * 1.42); padding: 2px; border: 2px solid #fff; border-radius: 8px; font-weight: 800; font-size: var(--text-base); text-align: center; color: #fff; }
.m-card.red { background: #c92a3a; }
.m-card.blue { background: #1c6fc4; }
.m-card.green { background: #1f8a4c; }
.m-card.yellow { background: #e0a800; color: #1a1200; }
.m-card.wild { background: #222; }
.choices { display: flex; flex-direction: column; gap: 8px; }
.choices button { min-height: 44px; border: 2px solid #444; border-radius: var(--radius-md); background: none; color: var(--text-primary); font: inherit; font-weight: 700; cursor: pointer; }
.answer { min-height: 2.8em; margin: 0; text-align: center; font-size: var(--text-sm); color: #ff8a93; }
.answer.good { color: #00ff66; }
</style>
