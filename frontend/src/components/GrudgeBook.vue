<template>
  <section v-if="rows.length" class="grudge-book">
    <h3>GRUDGE BOOK</h3>
    <div v-for="r in rows" :key="r.opponent_id" class="grudge-row">
      <div>
        <strong>{{ r.username }}</strong>
        <small>{{ verdict(r) }}</small>
      </div>
      <span class="score">You {{ r.my_wins }} : {{ r.their_wins }}</span>
      <DareLink :won="r.my_wins > r.their_wins" class="small" />
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { supabase } from '../lib/supabase'
import DareLink from './DareLink.vue'

interface Row { opponent_id: string; username: string; my_wins: number; their_wins: number }
const rows = ref<Row[]>([])

function verdict(r: Row) {
  if (r.my_wins === r.their_wins) return 'All square. Settle it.'
  return r.my_wins > r.their_wins ? 'You are ahead' : 'You owe them one'
}

onMounted(async () => {
  const { data, error } = await supabase.rpc('grudge_book')
  if (!error && data) rows.value = data as Row[]
})
</script>

<style scoped>
.grudge-book { margin: 16px 0; padding: 16px; border: 1px solid #333; border-radius: 10px; text-align: left; }
.grudge-book h3 { margin: 0 0 8px; letter-spacing: 3px; font-size: 14px; }
.grudge-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding: 10px 0; border-top: 1px solid #222; }
.grudge-row small { display: block; opacity: .6; }
.score { font-weight: 700; color: #ff3b4e; }
.small { flex-basis: 100%; margin-top: 0; padding: 8px; font-size: 13px; }
</style>
