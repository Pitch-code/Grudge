// First-time tips. Storage can be blocked, so a failure just shows the tip again.
export type Tip = 'seven' | 'zero'
const key = (tip: Tip) => `mercy-tip-${tip}`

export function tipSeen(tip: Tip): boolean {
  try { return localStorage.getItem(key(tip)) === '1' } catch { return false }
}

export function markTipSeen(tip: Tip): void {
  try { localStorage.setItem(key(tip), '1') } catch { /* not saved */ }
}
