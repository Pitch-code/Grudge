<template>
  <button type="button" class="dare-link" @click.stop="send">{{ won ? 'Dare them to get revenge' : 'Send a revenge challenge' }}</button>
</template>

<script setup lang="ts">
const props = defineProps<{ won: boolean }>()

async function send() {
  const url = location.pathname.startsWith('/r/') ? location.origin + location.pathname : location.origin
  const text = props.won ? 'I just beat you at MercyDeck. Come and get your revenge.' : 'I want a rematch on MercyDeck. Show no pity.'
  if (navigator.share) {
    try { await navigator.share({ text, url }) } catch { /* share sheet closed */ }
  } else {
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener')
  }
}
</script>

<style scoped>
.dare-link { width: 100%; margin-top: 10px; padding: 12px; background: transparent; color: #ffcc00; border: 1px solid #ffcc00; border-radius: 8px; font: inherit; cursor: pointer; }
</style>
