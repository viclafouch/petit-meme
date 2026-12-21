import {
  buildFloorRingShape,
  buildFloorShape,
  buildFloorSurroundingsShape
} from '~/routes/_public__root/_default/pricing/-lib/plan-floor'

const OUTLINE_WIDTH = 1
const SHADOW_INSET = -16

const FILL_SHAPE = buildFloorShape(0)
const OUTLINE_SHAPE = buildFloorRingShape(OUTLINE_WIDTH)
const SHADOW_SHAPE = buildFloorShape(SHADOW_INSET)
const SURROUNDINGS_SHAPE = buildFloorSurroundingsShape()

export const PlanFloor = () => {
  return (
    <div aria-hidden="true" className="plan-floor">
      <div
        className="plan-floor-shadow"
        style={{ clipPath: SURROUNDINGS_SHAPE }}
      >
        <div
          className="plan-floor-layer translate-y-4.5 bg-shade-strong"
          style={{ clipPath: SHADOW_SHAPE }}
        />
      </div>
      <div
        className="plan-floor-layer bg-background/85"
        style={{ clipPath: FILL_SHAPE }}
      />
      <div
        className="plan-floor-layer bg-veil"
        style={{ clipPath: OUTLINE_SHAPE }}
      />
      <div className="plan-floor-seam bg-border" />
    </div>
  )
}
