// Gerador pseudoaleatório determinístico (mulberry32), usado apenas para gerar os dados
// demonstrativos. Com a mesma semente, os dados gerados são sempre os mesmos.

export type Rng = () => number

export function createRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

export function weightedPick<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  const weights = items.map(weight)
  const total = weights.reduce((sum, value) => sum + value, 0)
  let threshold = rng() * total
  for (let index = 0; index < items.length; index++) {
    threshold -= weights[index]
    if (threshold <= 0) return items[index]
  }
  return items[items.length - 1]
}
