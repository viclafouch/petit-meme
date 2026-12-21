import { describe, expect, it } from 'vitest'
import {
  buildFloorRingShape,
  buildFloorShape,
  buildFloorSurroundingsShape
} from '~/routes/_public__root/_default/pricing/-lib/plan-floor'

const FLOOR_OUTLINE =
  'from calc(var(--plan-floor-extension) + 24px) 0px, hline to calc(100% - 24px), arc to calc(100%) 24px of 24px cw, vline to calc(100% - 24px), arc to calc(100% - 24px) calc(100%) of 24px cw, hline to 24px, arc to 0px calc(100% - 24px) of 24px cw, vline to calc((100% - var(--plan-floor-depth)) + 24px), arc to 24px calc((100% - var(--plan-floor-depth))) of 24px cw, hline to calc(var(--plan-floor-extension) - 16px), arc to calc(var(--plan-floor-extension)) calc((100% - var(--plan-floor-depth)) - 16px) of 16px ccw, vline to 24px, arc to calc(var(--plan-floor-extension) + 24px) 0px of 24px cw, close'

describe('buildFloorShape', () => {
  it('should trace the card, then step out to the floor under its last rows', () => {
    expect(buildFloorShape(0)).toBe(`shape(${FLOOR_OUTLINE})`)
  })

  it('should grow every convex corner and tighten the fillet as the outline grows', () => {
    expect(buildFloorShape(1)).toBe(
      'shape(from calc(var(--plan-floor-extension) + 24px) -1px, hline to calc(100% - 24px), arc to calc(100% + 1px) 24px of 25px cw, vline to calc(100% - 24px), arc to calc(100% - 24px) calc(100% + 1px) of 25px cw, hline to 24px, arc to -1px calc(100% - 24px) of 25px cw, vline to calc((100% - var(--plan-floor-depth)) + 24px), arc to 24px calc((100% - var(--plan-floor-depth)) - 1px) of 25px cw, hline to calc(var(--plan-floor-extension) - 16px), arc to calc(var(--plan-floor-extension) - 1px) calc((100% - var(--plan-floor-depth)) - 16px) of 15px ccw, vline to 24px, arc to calc(var(--plan-floor-extension) + 24px) -1px of 25px cw, close)'
    )
  })
})

describe('buildFloorRingShape', () => {
  it('should keep a ring inside the edge of the floor, the way a border sits', () => {
    expect(buildFloorRingShape(1)).toBe(
      `shape(evenodd ${FLOOR_OUTLINE}, move to calc(var(--plan-floor-extension) + 24px) 1px, hline to calc(100% - 24px), arc to calc(100% - 1px) 24px of 23px cw, vline to calc(100% - 24px), arc to calc(100% - 24px) calc(100% - 1px) of 23px cw, hline to 24px, arc to 1px calc(100% - 24px) of 23px cw, vline to calc((100% - var(--plan-floor-depth)) + 24px), arc to 24px calc((100% - var(--plan-floor-depth)) + 1px) of 23px cw, hline to calc(var(--plan-floor-extension) - 16px), arc to calc(var(--plan-floor-extension) + 1px) calc((100% - var(--plan-floor-depth)) - 16px) of 17px ccw, vline to 24px, arc to calc(var(--plan-floor-extension) + 24px) 1px of 23px cw, close)`
    )
  })
})

describe('buildFloorSurroundingsShape', () => {
  it('should keep everything around the floor and nothing under it', () => {
    expect(buildFloorSurroundingsShape()).toBe(
      `shape(evenodd from -100% -100%, hline to 200%, vline to 200%, hline to -100%, close, ${FLOOR_OUTLINE.replace('from', 'move to')})`
    )
  })
})
