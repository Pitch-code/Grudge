/** Where everyone sits round the Mercy table, and how much room is left for the piles. */
export interface SeatSpot { x: number; y: number }
export interface MercyLayout {
  spots: SeatSpot[]
  /** How many opponent places fit; beyond this the table shows +N. */
  capacity: number
  seatW: number
  pit: { top: number; right: number; bottom: number; left: number }
  compact: boolean
  /** A short, narrow phone: everyone sits along the top, a little smaller. */
  small: boolean
  /** So short (a sideways phone) that players sit only left and right of the piles. */
  tiny: boolean
}

export function mercyLayout(w: number, h: number, players: number, railW: number): MercyLayout {
  // Short and wide is a phone held sideways; short and narrow is a small phone.
  if (h < 220) return sideways(w, h, players, railW)
  const compact = h < 400 && w >= 560
  const small = h < 400 && w < 560
  const wide = w - railW >= 760 && !compact
  const seatW = compact ? 112 : small ? 70 : wide ? 124 : 82
  const seatH = compact ? 54 : small ? 106 : wide ? 158 : 132
  const youH = compact || small ? 42 : 58
  const room = w - railW
  const topMax = Math.max(1, Math.min(7, Math.floor(room / (seatW + 8))))
  const sidesMax = small ? 0 : compact ? 1 : h - youH >= seatH * 3.2 ? 2 : 1
  const capacity = topMax + sidesMax * 2
  const k = Math.min(players, capacity)

  let sides = k <= 2 ? 0 : Math.min(sidesMax, k >= 6 ? 2 : 1)
  if (k - sides * 2 > topMax) sides = Math.min(sidesMax, Math.ceil((k - topMax) / 2))
  const top = k - sides * 2

  const topFraction = (i: number) => (top === 1 ? 0.5 : top === 2 ? [0.24, 0.76][i]! : (i + 0.5) / top)
  const topDrop = !compact && top >= 3 ? 16 : 0
  // Where the end of the top row hangs over a side column, that column starts below it.
  const clash = top > 0 && room * topFraction(0) - (seatW / 2 + 6) < seatW
  const sideY = (i: number) => {
    if (compact) return Math.min(h - youH - seatH / 2, seatH * 1.7)
    return clash ? seatH / 2 + 8 + topDrop + seatH * (0.98 + i) : seatH * (1.4 + i * 1.04)
  }
  const spots: SeatSpot[] = []
  // Left side from the bottom up, along the top, then down the right: clockwise from you.
  for (let i = sides - 1; i >= 0; i--) spots.push({ x: railW + seatW / 2 + 6, y: sideY(i) })
  for (let i = 0; i < top; i++) {
    const drop = i === 0 || i === top - 1 ? topDrop : 0
    spots.push({ x: railW + room * topFraction(i), y: seatH / 2 + 8 + drop })
  }
  for (let i = 0; i < sides; i++) spots.push({ x: w - seatW / 2 - 6, y: sideY(i) })

  const lowest = spots.reduce((m, s) => Math.max(m, s.y + seatH / 2), 0)
  // With height to spare the piles sit below everyone; otherwise between the side seats.
  const below = h - youH - lowest >= (compact ? 130 : 250)
  const inset = !below && sides ? seatW + 10 : 0
  return {
    spots,
    capacity,
    seatW,
    compact,
    small,
    tiny: false,
    pit: { top: below ? lowest : top ? seatH : 8, right: inset, bottom: youH, left: railW + inset },
  }
}

function sideways(w: number, h: number, players: number, railW: number): MercyLayout {
  const seatW = 112
  const k = Math.min(players, 4)
  const left = Math.ceil(k / 2)
  const column = (x: number, n: number) => Array.from({ length: n }, (_, i) => ({ x, y: h / 2 + (i - (n - 1) / 2) * 60 }))
  // Left side from the bottom up, then down the right: clockwise from you.
  const spots = [...column(railW + seatW / 2 + 6, left).reverse(), ...column(w - seatW / 2 - 6, k - left)]
  return {
    spots,
    capacity: 4,
    seatW,
    compact: true,
    small: false,
    tiny: true,
    pit: { top: 0, right: seatW + 10, bottom: 0, left: railW + seatW + 10 },
  }
}

/** Who to show when not everyone fits: the players just before and after you, with +N between. */
export function seatedIds(ids: string[], capacity: number): { shown: (string | null)[]; hidden: string[] } {
  if (ids.length <= capacity) return { shown: ids, hidden: [] }
  const keep = Math.max(1, capacity - 1)
  const first = Math.ceil(keep / 2)
  const last = keep - first
  return {
    shown: [...ids.slice(0, first), null, ...ids.slice(ids.length - last)],
    hidden: ids.slice(first, ids.length - last),
  }
}
