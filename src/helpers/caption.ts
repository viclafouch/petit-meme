import {
  CAPTION_LOOKS,
  CAPTION_MAX_LINE_BREAKS,
  CAPTION_MIN_STROKE,
  CAPTION_SLOTS,
  CAPTION_STROKE_RATIO,
  type Caption,
  type CaptionLook,
  type CaptionLookId,
  type CaptionSlot
} from '~/constants/studio'

const NO_BREAK_SPACE = '\u00A0'

export const getCaptionLook = (lookId: CaptionLookId): CaptionLook => {
  return (
    CAPTION_LOOKS.find((look) => {
      return look.id === lookId
    }) ?? CAPTION_LOOKS[0]
  )
}

export const getOtherCaptionSlot = (slot: CaptionSlot): CaptionSlot => {
  return slot === 'top' ? 'bottom' : 'top'
}

export const matchHasSlotText = (caption: Caption, slot: CaptionSlot) => {
  return caption[slot].trim() !== ''
}

export const listFilledCaptionSlots = (caption: Caption) => {
  return CAPTION_SLOTS.filter((slot) => {
    return matchHasSlotText(caption, slot)
  })
}

export const matchHasCaptionText = (caption: Caption) => {
  return listFilledCaptionSlots(caption).length > 0
}

export const buildCaptionKey = (caption: Caption) => {
  return JSON.stringify([
    caption.look,
    caption.top.trim(),
    caption.bottom.trim()
  ])
}

export const buildCaptionFont = (fontSize: number, fontFamily: string) => {
  return `${fontSize}px "${fontFamily}"`
}

export const getCaptionStrokeWidth = (fontSize: number) => {
  return Math.max(CAPTION_MIN_STROKE, fontSize * CAPTION_STROKE_RATIO)
}

export const roundToEven = (value: number) => {
  return Math.max(2, Math.round(value / 2) * 2)
}

const limitLineBreaks = (text: string) => {
  let breaks = 0

  return text
    .replace(/^\n+/u, '')
    .replaceAll(/\n{2,}/gu, '\n')
    .replaceAll('\n', () => {
      breaks += 1

      return breaks > CAPTION_MAX_LINE_BREAKS ? ' ' : '\n'
    })
}

export const bindFrenchPunctuation = (text: string) => {
  return limitLineBreaks(text)
    .replaceAll(/«[ \t]+/gu, `«${NO_BREAK_SPACE}`)
    .replaceAll(/[ \t]+([»?!:;])/gu, `${NO_BREAK_SPACE}$1`)
    .replaceAll(
      /(\d)[ \t]+(h|min|s|€|%|km|kg|ans?)(?=$|[\s.,!?;:)])/gu,
      `$1${NO_BREAK_SPACE}$2`
    )
}

export const moveCaptionToLook = (
  caption: Caption,
  lookId: CaptionLookId
): Caption => {
  const { defaultSlot } = getCaptionLook(lookId)
  const otherSlot = getOtherCaptionSlot(defaultSlot)
  const isOnlyInOtherSlot =
    !matchHasSlotText(caption, defaultSlot) &&
    matchHasSlotText(caption, otherSlot)

  if (!isOnlyInOtherSlot) {
    return { ...caption, look: lookId }
  }

  return {
    ...caption,
    look: lookId,
    [defaultSlot]: caption[otherSlot],
    [otherSlot]: ''
  }
}
