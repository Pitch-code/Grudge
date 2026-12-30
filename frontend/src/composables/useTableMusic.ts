/** Background music while a classic card game is on screen. Follows the music settings. */
import { onMounted, onUnmounted, watch } from 'vue'
import { music } from './useMusic'

export function useTableMusic(over: () => boolean): void {
  // A reload lands on a table with no tap yet, so the browser refuses to play. The first tap tries again.
  const wake = () => { if (!music.isPlaying.value) music.start() }
  onMounted(() => {
    music.start()
    window.addEventListener('pointerdown', wake)
  })
  onUnmounted(() => {
    window.removeEventListener('pointerdown', wake)
    music.stop()
  })
  watch(() => music.isMuted.value, muted => { if (!muted) music.start() })
  watch(over, done => { if (done) music.duck(); else music.unduck() })
}
