<script setup lang="ts">
/** A guided first game of Gin Rummy: picture pages, then a hand played one tap at a time. */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Pointer, X } from 'lucide-vue-next'
import PlayingCard from '../eights/PlayingCard.vue'
import { rankOf, suitOf, type CardId } from '../../../../shared/cards/deck'
import { arrange, isSet, order, showdown, total } from '../../../../shared/gin/engine'
import { STEPS, THEIRS, card, stateAt } from './ginScript'

const emit = defineEmits<{ close: [] }>()

const cards = (s: string) => s.split(' ').map(card)
type Group = { cards: CardId[]; kind: 'set' | 'run' | 'dead' | 'plain'; label?: string }
const PAGES: { title: string; say: string; groups: Group[]; foot?: string }[] = [
  {
    title: 'Your goal', say: 'Put your 10 cards into groups before the other player does.',
    groups: [
      { kind: 'set', label: 'Set: same number', cards: cards('AS AH AC') },
      { kind: 'run', label: 'Run: same suit in a row', cards: cards('3H 4H 5H') },
      { kind: 'dead', label: 'Deadwood: left over', cards: cards('7D 9C QS') },
    ],
  },
  {
    title: 'Card points', say: 'Only your left over cards count. Fewer points is better.',
    groups: [
      { kind: 'plain', label: '10 points each', cards: cards('10D JC QH KS') },
      { kind: 'plain', label: 'Ace: 1 point', cards: cards('AH') },
      { kind: 'plain', label: '6: 6 points', cards: cards('6S') },
    ],
  },
  {
    title: 'Knock or Gin', say: 'With 10 points or less left over you may Knock. With nothing left over it is Gin.',
    groups: [
      { kind: 'set', label: 'Knock: 3 left over', cards: cards('7S 7H 7D') },
      { kind: 'dead', cards: cards('3C') },
      { kind: 'run', label: 'Gin: all grouped', cards: cards('AD 2D 3D 4D') },
    ],
  },
  {
    title: 'Laying off', say: 'After a Knock, the other player may add their left over cards to your groups. Not after Gin.',
    groups: [
      { kind: 'run', label: 'Your run', cards: cards('5S 6S 7S') },
      { kind: 'plain', label: 'They add the 8', cards: cards('8S') },
    ],
  },
  {
    title: 'Who scores', say: 'Knock: you score the difference. Gin: you score their left over points plus 25.',
    groups: [
      { kind: 'plain', label: 'You knock with 4, they have 20', cards: cards('4C') },
    ],
    foot: 'You score 16. But if they have 4 or less, that is an Undercut: they score the difference plus 25. First to 100 wins.',
  },
]

/** ask, pages, play, end */
const stage = ref<'ask' | 'pages' | 'play' | 'end'>('ask')
const page = ref(0)
const done = ref(0)
const step = computed(() => STEPS[done.value]!)
const table = computed(() => stateAt(done.value))

const SUITS = ['C', 'D', 'S', 'H']
const inOrder = (a: CardId, b: CardId) => order(a) - order(b) || SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b))
const best = computed(() => arrange(table.value.hand))
const hand = computed(() => {
  if (!table.value.sorted) return table.value.hand
  return [...best.value.melds.flatMap(m => [...m].sort(inOrder)), ...[...best.value.dead].sort(inOrder)]
})
const kindOf = (c: CardId) => {
  if (!table.value.sorted) return ''
  const m = best.value.melds.find(x => x.includes(c))
  return m ? (isSet(m) ? 'set' : 'run') : 'dead'
}
/** With 11 cards in hand, the one about to go does not count. */
const points = computed(() => total(best.value.dead))

const end = computed(() => showdown([stateAt(STEPS.length).hand, THEIRS], 0))
const result = computed(() => [
  { who: 'You', groups: end.value.melds[0]!, dead: end.value.dead[0]! },
  { who: 'Them', groups: end.value.melds[1]!, dead: end.value.dead[1]! },
])

// A new page starts at its top, however far the last one was scrolled.
const box = ref<HTMLElement>()
watch([stage, page, done], () => { if (box.value) box.value.scrollTop = 0 }, { flush: 'post' })

function advance() {
  if (done.value + 1 < STEPS.length) done.value++
  else stage.value = 'end'
}
function tap(target: string, c?: CardId) {
  const s = step.value
  if (s.target !== target || (target === 'card' && c !== s.card)) return
  advance()
}
const lit = (target: string) => step.value.target === target
const top = computed(() => table.value.pile[table.value.pile.length - 1])
function play() { done.value = 0; stage.value = 'play' }
const spoken = (c: CardId) => `${rankOf(c)} of ${({ C: 'clubs', D: 'diamonds', S: 'spades', H: 'hearts' } as Record<string, string>)[suitOf(c)]}`

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); emit('close') } }
onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div ref="box" class="gt" role="dialog" aria-modal="true" aria-label="Gin Rummy tutorial">
      <header>
        <span class="brand">Gin Rummy</span>
        <button v-focus-ring type="button" class="skip" @click="emit('close')">Skip tutorial <X :size="18" /></button>
      </header>

      <section v-if="stage === 'ask'" class="panel">
        <h2>New to Gin Rummy?</h2>
        <p>Learn it in 2 minutes. You will play a real hand, one tap at a time.</p>
        <button v-focus-ring type="button" class="gold" @click="stage = 'pages'">Teach me</button>
        <button v-focus-ring type="button" class="quiet" @click="play">I know the rules, let me practise</button>
      </section>

      <section v-else-if="stage === 'pages'" class="panel">
        <small>{{ page + 1 }} of {{ PAGES.length }}</small>
        <h2>{{ PAGES[page]!.title }}</h2>
        <p>{{ PAGES[page]!.say }}</p>
        <div class="groups">
          <figure v-for="(g, k) in PAGES[page]!.groups" :key="`${page}-${k}`" :class="g.kind">
            <div class="fan"><span v-for="c in g.cards" :key="c"><PlayingCard :card="c" plain /></span></div>
            <figcaption v-if="g.label">{{ g.label }}</figcaption>
          </figure>
        </div>
        <p v-if="PAGES[page]!.foot" class="foot">{{ PAGES[page]!.foot }}</p>
        <button v-focus-ring type="button" class="gold" @click="page + 1 < PAGES.length ? page++ : play()">{{ page + 1 < PAGES.length ? 'Next' : 'Play a practice hand' }}</button>
        <button v-if="page" v-focus-ring type="button" class="quiet" @click="page--">Back</button>
      </section>

      <section v-else-if="stage === 'play'" class="felt">
        <div class="coach" aria-live="polite">
          <small>Step {{ done + 1 }} of {{ STEPS.length }}</small>
          <h2>{{ step.title }}</h2>
          <p>{{ step.say }}</p>
          <button v-if="step.target === 'next'" v-focus-ring type="button" class="gold glow" @click="tap('next')">Continue</button>
        </div>

        <div class="piles">
          <button v-focus-ring type="button" class="pile" :class="{ glow: lit('stock') }" :disabled="!lit('stock')" aria-label="Draw pile" @click="tap('stock')">
            <PlayingCard back /><span>Draw</span>
            <Pointer v-if="lit('stock')" class="hand-tip" :size="46" />
          </button>
          <button v-focus-ring type="button" class="pile" :class="{ glow: lit('discard') }" :disabled="!lit('discard')" :aria-label="top ? `Discard pile: ${spoken(top)}` : 'Discard pile'" @click="tap('discard')">
            <PlayingCard v-if="top" :key="top" :card="top" plain class="drop" /><i v-else class="empty" />
            <span>Discard</span>
            <Pointer v-if="lit('discard')" class="hand-tip" :size="46" />
          </button>
        </div>

        <div class="actions">
          <button v-focus-ring type="button" class="sort" :class="{ glow: lit('sort') }" :disabled="!lit('sort')" @click="tap('sort')">
            Sort<Pointer v-if="lit('sort')" class="hand-tip" :size="46" />
          </button>
          <div class="count">Deadwood <b :key="points">{{ points }}</b></div>
          <button v-if="step.target === 'gin'" v-focus-ring type="button" class="gin glow" @click="tap('gin')">
            GIN!<Pointer class="hand-tip" :size="46" />
          </button>
          <span v-else class="spacer" />
        </div>

        <div class="hand" :style="{ '--n': hand.length }">
          <button
            v-for="c in hand" :key="c" v-focus-ring type="button" class="hc" :class="[kindOf(c), { glow: lit('card') && step.card === c, dim: lit('card') && step.card !== c }]"
            :aria-label="spoken(c)" @click="tap('card', c)"
          >
            <PlayingCard :card="c" plain />
            <Pointer v-if="lit('card') && step.card === c" class="hand-tip" :size="46" />
          </button>
        </div>
      </section>

      <section v-else class="panel">
        <div class="burst">GIN!</div>
        <h2>You won!</h2>
        <p>They had {{ total(end.dead[1]!) }} points left over, plus 25 for Gin.</p>
        <div class="score">+{{ end.points }}</div>
        <div v-for="r in result" :key="r.who" class="row">
          <b>{{ r.who }}</b>
          <div class="groups">
            <figure v-for="(m, k) in r.groups" :key="k" :class="isSet(m) ? 'set' : 'run'"><div class="fan"><span v-for="c in [...m].sort(inOrder)" :key="c"><PlayingCard :card="c" plain /></span></div></figure>
            <figure v-if="r.dead.length" class="dead"><div class="fan"><span v-for="c in r.dead" :key="c"><PlayingCard :card="c" plain /></span></div></figure>
          </div>
        </div>
        <button v-focus-ring type="button" class="gold" @click="emit('close')">Play a real game</button>
        <button v-focus-ring type="button" class="quiet" @click="play">Practise again</button>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.gt {
  --gold: #f2cf7e; --gold-deep: #b8862f; --ivory: #fbf5e6;
  position: fixed; inset: 0; z-index: 1200; overflow: hidden auto; display: flex; flex-direction: column; align-items: center;
  padding: 0 10px calc(16px + env(safe-area-inset-bottom));
  background: radial-gradient(120% 80% at 50% 0%, #14553a 0%, #092b1e 55%, #04130d 100%);
  color: var(--ivory); font-family: var(--font-body); text-align: center;
}
header { position: sticky; top: 0; z-index: 5; width: 100%; max-width: 760px; display: flex; justify-content: space-between; align-items: center; padding: calc(10px + env(safe-area-inset-top)) 0 10px; flex: none; }
.gt > header::before { content: ''; position: absolute; inset: 0 -100vw; z-index: -1; background: #0f4430; }
.brand, h2, .burst, .score { font-family: Georgia, 'Times New Roman', serif; }
.brand { font-size: 1.35rem; color: var(--gold); letter-spacing: 0.08em; }
.skip { display: flex; align-items: center; gap: 4px; min-height: 40px; padding: 0 14px; border: 1px solid rgba(242, 207, 126, 0.5); border-radius: 999px; background: rgba(0, 0, 0, 0.3); color: var(--ivory); font: inherit; font-size: 1rem; cursor: pointer; }
h2 { margin: 4px 0; font-size: clamp(1.7rem, 7vw, 2.3rem); line-height: 1.2; color: var(--gold); text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5); }
p { margin: 8px 0; font-size: clamp(1.15rem, 4.6vw, 1.35rem); line-height: 1.45; font-weight: 500; }
small { font-size: 0.95rem; font-weight: 700; color: #9fe3bd; text-transform: uppercase; letter-spacing: 0.1em; }

.panel, .coach { border: 1px solid var(--gold-deep); border-radius: 18px; background: linear-gradient(170deg, rgba(10, 36, 27, 0.96), rgba(5, 18, 13, 0.96)); box-shadow: inset 0 0 0 3px rgba(242, 207, 126, 0.12), 0 14px 40px rgba(0, 0, 0, 0.5); }
.panel { width: 100%; max-width: 560px; margin: auto 0; padding: 22px 16px; display: flex; flex-direction: column; align-items: center; }

.gold, .gin { border: none; border-radius: 999px; background: linear-gradient(180deg, #ffe7a6, #e2ad45 55%, #b8862f); color: #2a1a00; font: inherit; font-weight: 700; cursor: pointer; box-shadow: 0 4px 0 #6e4c12, 0 8px 22px rgba(0, 0, 0, 0.45); }
.gold { width: min(340px, 100%); min-height: 54px; margin-top: 14px; font-size: 1.3rem; flex: none; }
.quiet { margin-top: 12px; min-height: 40px; background: none; border: none; color: var(--ivory); opacity: 0.85; font: inherit; font-size: 1.05rem; text-decoration: underline; cursor: pointer; }

.groups { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; margin: 8px 0; --card-w: 52px; }
figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; }
.fan { display: flex; padding: 6px; border-radius: 10px; border: 2px solid transparent; }
.fan > span + span { margin-left: calc(var(--card-w) * -0.42); }
.set .fan { border-color: #37d67a; background: rgba(55, 214, 122, 0.22); }
.run .fan { border-color: #4db5ff; background: rgba(77, 181, 255, 0.22); }
.dead .fan { border-color: #ff6673; background: rgba(255, 102, 115, 0.2); }
figcaption { font-size: 1.1rem; font-weight: 700; }
.set figcaption { color: #6ff0a4; }
.run figcaption { color: #8fd0ff; }
.dead figcaption { color: #ff9aa3; }
.plain figcaption { color: var(--gold); }
.foot { color: var(--gold); }

.felt { width: 100%; max-width: 760px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 12px; --card-w: clamp(60px, 17vw, 88px); }
.coach { padding: 12px 14px 14px; }
.coach .gold { margin-top: 6px; }
.piles { display: flex; justify-content: center; gap: 34px; padding: 6px 0; }
.pile { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 6px; border: 2px solid transparent; border-radius: 14px; background: none; color: var(--ivory); font: inherit; font-size: 1.05rem; font-weight: 700; }
.pile:not(:disabled), .hc.glow, .sort:not(:disabled) { cursor: pointer; }
.empty { display: block; width: var(--card-w); height: calc(var(--card-w) * 1.42); border: 2px dashed rgba(255, 255, 255, 0.3); border-radius: 8px; }
.drop { animation: drop 0.35s ease-out; }
@keyframes drop { from { transform: translateY(-30px) rotate(-8deg); opacity: 0; } }

.actions { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 8px; }
.sort, .gin, .spacer { justify-self: center; position: relative; min-width: 84px; min-height: 48px; }
.sort { border: 2px solid var(--gold); border-radius: 999px; background: rgba(0, 0, 0, 0.35); color: var(--ivory); font: inherit; font-size: 1.2rem; font-weight: 700; }
.sort:disabled { opacity: 0.45; }
.gin { font-size: 1.5rem; padding: 0 18px; }
.count { padding: 8px 16px; border: 1px solid var(--gold-deep); border-radius: 999px; background: rgba(0, 0, 0, 0.45); font-size: 1.15rem; font-weight: 700; white-space: nowrap; }
.count b { display: inline-block; margin-left: 4px; font-size: 1.6rem; color: var(--gold); animation: bump 0.5s ease-out; }
@keyframes bump { 40% { transform: scale(1.5); } }

.hand { display: flex; justify-content: center; padding: 18px 0 6px; }
.hc { position: relative; flex: 0 1 calc(var(--card-w) * 0.62); min-width: 0; padding: 0; border: none; background: none; border-radius: 9px; transition: transform 0.2s, filter 0.2s; }
.hc:last-child { flex: 0 0 var(--card-w); }
.hc.set { transform: translateY(-6px); }
.hc.set :deep(.pc) { background: linear-gradient(160deg, #e2ffe9, #b4efc6); box-shadow: 0 0 0 2px #1f9d55, 0 3px 8px rgba(0, 0, 0, 0.45); }
.hc.run :deep(.pc) { background: linear-gradient(160deg, #e3f3ff, #b9ddff); box-shadow: 0 0 0 2px #1877c9, 0 3px 8px rgba(0, 0, 0, 0.45); }
.hc.run { transform: translateY(-6px); }
.hc.dead :deep(.pc) { box-shadow: 0 0 0 2px #e0424f, 0 3px 8px rgba(0, 0, 0, 0.45); }
.hc.dim { filter: brightness(0.55); }
.hc.glow { transform: translateY(-18px); z-index: 2; }
.hc.glow :deep(.pc) { box-shadow: 0 0 0 3px var(--gold), 0 0 22px 6px var(--gold); }

.glow:not(.hc) { animation: pulse 1.1s ease-in-out infinite; }
@keyframes pulse { 50% { box-shadow: 0 0 0 4px var(--gold), 0 0 26px 8px rgba(242, 207, 126, 0.75); } }
.pile.glow { border-color: var(--gold); }
.hand-tip { position: absolute; z-index: 3; left: 50%; bottom: -30px; margin-left: -18px; color: #3a2600; fill: #fff; filter: drop-shadow(0 3px 5px rgba(0, 0, 0, 0.6)); pointer-events: none; animation: tapping 0.8s ease-in-out infinite; }
@keyframes tapping { 50% { transform: translateY(-10px); } }

.burst { font-size: clamp(3.2rem, 18vw, 5rem); font-weight: 700; line-height: 1; background: linear-gradient(180deg, #fff3c4, #e2ad45 60%, #9c6b16); -webkit-background-clip: text; background-clip: text; color: transparent; animation: pop 0.6s cubic-bezier(0.2, 1.6, 0.4, 1); }
@keyframes pop { from { transform: scale(0.2); opacity: 0; } }
.score { margin: 4px 0 8px; font-size: 2.6rem; color: #6ff0a4; }
.row { width: 100%; --card-w: 40px; }
.row > b { font-size: 1.15rem; color: var(--gold); }
.row .groups { --card-w: 40px; margin-top: 4px; }

@media (max-height: 640px) { .felt { --card-w: 54px; gap: 6px; } p { font-size: 1.05rem; } h2 { font-size: 1.45rem; } }
/* A big screen gets bigger words and cards. */
@media (min-width: 900px) and (min-height: 660px) {
  .panel { max-width: 700px; padding: 30px 28px; }
  h2 { font-size: 2.6rem; }
  p { font-size: 1.5rem; }
  figcaption { font-size: 1.25rem; }
  .panel > .groups { --card-w: 68px; }
  .felt { max-width: 900px; }
  .coach { width: 100%; }
}
@media (min-width: 900px) and (min-height: 780px) { .felt { --card-w: 104px; } }
@media (min-width: 900px) and (max-height: 779px) { .felt { gap: 4px; } .coach { padding: 8px 14px 10px; } .coach h2 { font-size: 2.1rem; } .coach p { font-size: 1.35rem; margin: 4px 0; } .piles { padding: 0; } .hand { padding: 14px 0 0; } }
@media (prefers-reduced-motion: reduce) { .gt * { animation: none !important; transition: none !important; } }
</style>
