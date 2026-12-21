const CARD_RADIUS = 24
const FLOOR_RADIUS = 24
const FILLET_RADIUS = 16

const CARD_LEFT = 'var(--plan-floor-extension)'
const FLOOR_TOP = '(100% - var(--plan-floor-depth))'

const shift = (base: string, pixels: number) => {
  if (pixels === 0) {
    return `calc(${base})`
  }

  return `calc(${base} ${pixels < 0 ? '-' : '+'} ${Math.abs(pixels)}px)`
}

const toPixels = (pixels: number) => {
  return `${pixels}px`
}

const traceCardStandingOnFloor = (offset: number) => {
  const cardRadius = toPixels(CARD_RADIUS + offset)
  const floorRadius = toPixels(FLOOR_RADIUS + offset)
  const filletRadius = toPixels(FILLET_RADIUS - offset)
  const top = toPixels(-offset)

  return [
    `from ${shift(CARD_LEFT, CARD_RADIUS)} ${top}`,
    `hline to ${shift('100%', -CARD_RADIUS)}`,
    `arc to ${shift('100%', offset)} ${toPixels(CARD_RADIUS)} of ${cardRadius} cw`,
    `vline to ${shift('100%', -CARD_RADIUS)}`,
    `arc to ${shift('100%', -CARD_RADIUS)} ${shift('100%', offset)} of ${cardRadius} cw`,
    `hline to ${toPixels(FLOOR_RADIUS)}`,
    `arc to ${toPixels(-offset)} ${shift('100%', -FLOOR_RADIUS)} of ${floorRadius} cw`,
    `vline to ${shift(FLOOR_TOP, FLOOR_RADIUS)}`,
    `arc to ${toPixels(FLOOR_RADIUS)} ${shift(FLOOR_TOP, -offset)} of ${floorRadius} cw`,
    `hline to ${shift(CARD_LEFT, -FILLET_RADIUS)}`,
    `arc to ${shift(CARD_LEFT, -offset)} ${shift(FLOOR_TOP, -FILLET_RADIUS)} of ${filletRadius} ccw`,
    `vline to ${toPixels(CARD_RADIUS)}`,
    `arc to ${shift(CARD_LEFT, CARD_RADIUS)} ${top} of ${cardRadius} cw`,
    'close'
  ].join(', ')
}

const SURROUNDINGS = [
  'from -100% -100%',
  'hline to 200%',
  'vline to 200%',
  'hline to -100%',
  'close'
].join(', ')

export const buildFloorShape = (offset: number) => {
  return `shape(${traceCardStandingOnFloor(offset)})`
}

export const buildFloorRingShape = (width: number) => {
  return `shape(evenodd ${traceCardStandingOnFloor(0)}, ${traceCardStandingOnFloor(-width).replace('from', 'move to')})`
}

export const buildFloorSurroundingsShape = () => {
  return `shape(evenodd ${SURROUNDINGS}, ${traceCardStandingOnFloor(0).replace('from', 'move to')})`
}
