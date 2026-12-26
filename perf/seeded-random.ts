const SEED = 20_261_220

const MULBERRY32 = {
  increment: 1_831_565_813,
  firstShift: 15,
  secondShift: 7,
  secondMultiplier: 61,
  lastShift: 14,
  range: 4_294_967_296
} as const

const createMulberry32Random = (seed: number) => {
  let state = seed

  return () => {
    state = Math.imul(state + MULBERRY32.increment, 1)
    let mixed = Math.imul(state ^ (state >>> MULBERRY32.firstShift), 1 | state)
    mixed ^=
      mixed +
      Math.imul(
        mixed ^ (mixed >>> MULBERRY32.secondShift),
        MULBERRY32.secondMultiplier | mixed
      )

    return ((mixed ^ (mixed >>> MULBERRY32.lastShift)) >>> 0) / MULBERRY32.range
  }
}

export const random = createMulberry32Random(SEED)

export const pickInteger = (min: number, max: number) => {
  return min + Math.floor(random() * (max - min + 1))
}

export const pickWeighted = (weights: readonly number[]) => {
  const total = weights.reduce((sum, weight) => {
    return sum + weight
  }, 0)
  let threshold = random() * total

  for (const [index, weight] of weights.entries()) {
    threshold -= weight

    if (threshold < 0) {
      return index
    }
  }

  return weights.length - 1
}
