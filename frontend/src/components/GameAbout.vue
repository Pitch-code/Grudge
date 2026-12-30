<script setup lang="ts">
/** The game explained on its own page, in the same words search engines get. */
import { computed } from 'vue'
import { GAME_PAGES } from '../data/gamePages'

const props = defineProps<{ game: string }>()
const page = computed(() => GAME_PAGES[props.game])
</script>

<template>
  <section v-if="page" class="about" :aria-label="`About ${page.name}`">
    <h2>About {{ page.name }} online</h2>
    <p>{{ page.intro }}</p>
    <h3>How to play</h3>
    <ul>
      <li v-for="line in page.how" :key="line">{{ line }}</li>
    </ul>
    <template v-for="f in page.faqs" :key="f.q">
      <h3>{{ f.q }}</h3>
      <p>{{ f.a }}</p>
    </template>
  </section>
</template>

<style scoped>
.about { margin-top: var(--spacing-6); color: var(--text-secondary); font-size: var(--text-sm); line-height: 1.55; }
h2 { font-size: var(--text-xl); color: var(--text-primary); }
h3 { margin: var(--spacing-4) 0 var(--spacing-1); font-size: var(--text-base); color: var(--text-primary); }
ul { padding-left: var(--spacing-4); list-style: disc; }
li { margin-bottom: var(--spacing-1); }
</style>
