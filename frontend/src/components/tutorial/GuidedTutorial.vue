<script setup lang="ts">
/** A guided first game: picture pages, then a hand played one tap at a time. */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Pointer, X } from 'lucide-vue-next'
import TutorialCard from './TutorialCard.vue'
import { TUTORIALS } from './index'

const props = defineProps<{ game: string }>()
const emit = defineEmits<{ close: [] }>()
const t = TUTORIALS[props.game]!

/** ask, pages, play, end */
const stage = ref<'ask' | 'pages' | 'play' | 'end'>('ask')
const page = ref(0)
const done = ref(0)
const picked = ref<string[]>([])
const step = computed(() => t.steps[done.value]!)

/** The hand and table are the latest ones any finished step set. */
const latest = <K extends 'hand' | 'table'>(key: K) => {
  for (let i = done.value - 1; i >= 0; i--) if (t.steps[i]![key]) return t.steps[i]![key]!
  return t[key]
}
const hand = computed(() => latest('hand') as string[])
const table = computed(() => latest('table') as typeof t.table)
const meter = computed(() => t.meter(hand.value, done.value))
const kindOf = (c: string) => t.kind?.(c, hand.value, done.value) ?? ''

const waiting = computed(() => (step.value.pick ?? []).filter(c => !picked.value.includes(c)))
const picking = computed(() => !!step.value.pick && waiting.value.length > 0)
const ready = computed(() => !!step.value.button && !picking.value)
const reading = computed(() => !step.value.pick && !step.value.button && !step.value.spot)

function advance() {
  picked.value = []
  if (done.value + 1 < t.steps.length) done.value++
  else stage.value = 'end'
}
function pick(c: string) {
  if (!waiting.value.includes(c)) return
  picked.value = [...picked.value, c]
  if (!waiting.value.length && !step.value.button) advance()
}
function tapSpot(label: string) { if (step.value.spot === label) advance() }
function play() { done.value = 0; picked.value = []; stage.value = 'play' }

const split = (s: string) => { const [card, name] = s.split('@'); return { card: card!, name } }
const lit = (label: string, card: string) => step.value.spot === label && step.value.spotCard === card

// A new page starts at its top, however far the last one was scrolled.
const box = ref<HTMLElement>()
watch([stage, page, done], () => { if (box.value) box.value.scrollTop = 0 }, { flush: 'post' })

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); emit('close') } }
onMounted(() => window.addEventListener('keydown', onKey, true))
onUnmounted(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <Teleport to="body">
    <div ref="box" class="gt" role="dialog" aria-modal="true" :aria-label="`${t.name} tutorial`" @click.stop>
      <header>
        <span class="brand">{{ t.name }}</span>
        <button v-focus-ring type="button" class="skip" @click="emit('close')">Skip tutorial <X :size="18" /></button>
      </header>

      <section v-if="stage === 'ask'" class="panel">
        <h2>New to {{ t.name }}?</h2>
        <p>{{ t.ask }}</p>
        <button v-focus-ring type="button" class="gold" @click="stage = 'pages'">Teach me</button>
        <button v-focus-ring type="button" class="quiet" @click="play">I know the rules, let me practise</button>
      </section>

      <section v-else-if="stage === 'pages'" class="panel">
        <small>{{ page + 1 }} of {{ t.pages.length }}</small>
        <h2>{{ t.pages[page]!.title }}</h2>
        <p>{{ t.pages[page]!.say }}</p>
        <div v-if="t.pages[page]!.groups" class="groups">
          <figure v-for="(g, k) in t.pages[page]!.groups" :key="`${page}-${k}`" :class="g.kind">
            <div class="fan"><span v-for="c in g.cards" :key="c"><TutorialCard :card="c" /></span></div>
            <figcaption v-if="g.label">{{ g.label }}</figcaption>
          </figure>
        </div>
        <p v-if="t.pages[page]!.foot" class="foot">{{ t.pages[page]!.foot }}</p>
        <button v-focus-ring type="button" class="gold" @click="page + 1 < t.pages.length ? page++ : play()">{{ page + 1 < t.pages.length ? 'Next' : 'Play a practice hand' }}</button>
        <button v-if="page" v-focus-ring type="button" class="quiet" @click="page--">Back</button>
      </section>

      <section v-else-if="stage === 'play'" class="felt">
        <div class="coach" aria-live="polite">
          <small>Step {{ done + 1 }} of {{ t.steps.length }}</small>
          <h2>{{ step.title }}</h2>
          <p>{{ step.say }}</p>
          <button v-if="reading" v-focus-ring type="button" class="gold glow next" @click="advance">Continue</button>
        </div>

        <div class="piles" :class="{ many: table.some(s => s.cards.length > 3) || table.length > 2 }">
          <button
            v-for="s in table" :key="s.label" v-focus-ring type="button" class="pile" :class="{ glow: step.spot === s.label }"
            :disabled="step.spot !== s.label" :aria-label="`${s.label}: ${s.cards.join(', ') || 'empty'}`" @click="tapSpot(s.label)"
          >
            <span class="cards">
              <span v-for="(c, i) in s.cards" :key="`${c}-${i}`" class="one drop" :class="{ named: split(c).name, lit: lit(s.label, split(c).card) }">
                <TutorialCard :card="split(c).card" /><em v-if="split(c).name">{{ split(c).name }}</em>
              </span>
              <i v-if="!s.cards.length" class="empty" />
            </span>
            <span>{{ s.label }}</span>
            <Pointer v-if="step.spot === s.label" class="hand-tip" :size="46" />
          </button>
        </div>

        <div class="actions">
          <div class="count">{{ meter.label }} <b :key="meter.value">{{ meter.value }}</b></div>
          <button v-if="ready" v-focus-ring type="button" class="gold act glow" @click="advance">
            {{ step.button }}<Pointer class="hand-tip" :size="46" />
          </button>
        </div>

        <div class="hand">
          <button
            v-for="c in hand" :key="c" v-focus-ring type="button" class="hc"
            :class="[kindOf(c), { glow: waiting.includes(c), picked: picked.includes(c), dim: picking && !waiting.includes(c) && !picked.includes(c) }]"
            :aria-label="c" @click="pick(c)"
          >
            <TutorialCard :card="c" />
            <Pointer v-if="waiting[0] === c" class="hand-tip" :size="46" />
          </button>
        </div>
      </section>

      <section v-else class="panel">
        <div class="burst">{{ t.end.burst }}</div>
        <h2>{{ t.end.title }}</h2>
        <p>{{ t.end.say }}</p>
        <div v-if="t.end.score" class="score">{{ t.end.score }}</div>
        <div v-for="r in t.end.rows ?? []" :key="r.who" class="row">
          <b>{{ r.who }}</b>
          <div class="groups">
            <figure v-for="(g, k) in r.groups" :key="k" :class="g.kind"><div class="fan"><span v-for="c in g.cards" :key="c"><TutorialCard :card="c" /></span></div></figure>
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

.gold { border: none; border-radius: 999px; background: linear-gradient(180deg, #ffe7a6, #e2ad45 55%, #b8862f); color: #2a1a00; font: inherit; font-weight: 700; cursor: pointer; box-shadow: 0 4px 0 #6e4c12, 0 8px 22px rgba(0, 0, 0, 0.45); }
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
.piles { display: flex; flex-wrap: wrap; justify-content: center; align-items: flex-start; gap: 10px 22px; padding: 6px 0; }
.pile .cards { display: flex; justify-content: center; }
.pile .one { position: relative; display: flex; flex-direction: column; align-items: center; }
.pile .one + .one { margin-left: calc(var(--card-w) * -0.48); }
.pile .one.named + .one.named { margin-left: -6px; }
.pile .one em { font-style: normal; font-size: 0.85rem; color: var(--gold); margin-top: 3px; }
.pile .one.lit :deep(.pc) { box-shadow: 0 0 0 3px var(--gold), 0 0 18px 5px var(--gold); }
.pile { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 6px; border: 2px solid transparent; border-radius: 14px; background: none; color: var(--ivory); font: inherit; font-size: 1.05rem; font-weight: 700; }
.pile:not(:disabled), .hc.glow, .act:not(:disabled) { cursor: pointer; }
.empty { display: block; width: var(--card-w); height: calc(var(--card-w) * 1.42); border: 2px dashed rgba(255, 255, 255, 0.3); border-radius: 8px; }
.drop { animation: drop 0.35s ease-out; }
@keyframes drop { from { transform: translateY(-30px) rotate(-8deg); opacity: 0; } }

.actions { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 14px; min-height: 52px; }
.act { position: relative; min-height: 50px; min-width: 150px; padding: 0 22px; font-size: 1.3rem; }
.gold.act { width: auto; margin: 0; }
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
.hc.picked { transform: translateY(-18px); }
.hc.picked :deep(.pc), .hc.picked :deep(.card-wrapper) { box-shadow: 0 0 0 3px var(--gold); }
.hc.glow :deep(.card-wrapper) { box-shadow: 0 0 0 3px var(--gold), 0 0 22px 6px var(--gold); }
/* Mercy cards are pictures; fit them to the same size as the others. */
.gt :deep(.card-wrapper) { width: var(--card-w) !important; height: calc(var(--card-w) * 1.42) !important; pointer-events: none; }
.gt :deep(.card-image) { width: 100%; height: 100%; }
.gt .fan span + span:has(.card-wrapper) { margin-left: 10px; }
.gt :deep(.draw-label) { font-size: calc(var(--card-w) * 0.15) !important; }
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

/* Several piles on the table (melds, your table cards) are drawn smaller so they fit. */
.felt .piles.many { --card-w: 48px; gap: 6px 8px; }
.felt .piles.many .one + .one { margin-left: calc(var(--card-w) * -0.62); }
.felt .piles.many .one.named + .one.named { margin-left: -4px; }
.piles.many .pile { font-size: 0.9rem; padding: 3px; }
@media (max-height: 640px) {
  .felt { --card-w: 52px; gap: 4px; }
  p { font-size: 1.05rem; margin: 4px 0; }
  h2 { font-size: 1.4rem; margin: 2px 0; }
  .felt .piles { padding: 0; }
  .felt .piles.many { --card-w: 34px; }
  .coach { padding: 8px 10px 10px; }
  .coach .gold { min-height: 44px; font-size: 1.15rem; }
  .actions { min-height: 46px; }
  .act { min-height: 44px; }
  .hand { padding: 14px 0 0; }
  header { padding: 6px 0; }
}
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
@media (min-width: 900px) { .felt .piles.many { --card-w: 58px; gap: 8px 20px; } }
@media (min-width: 900px) and (max-height: 779px) { .felt { gap: 4px; } .coach { padding: 8px 14px 10px; } .coach h2 { font-size: 2.1rem; } .coach p { font-size: 1.35rem; margin: 4px 0; } .piles { padding: 0; } .hand { padding: 14px 0 0; } }
@media (prefers-reduced-motion: reduce) { .gt * { animation: none !important; transition: none !important; } }
</style>
