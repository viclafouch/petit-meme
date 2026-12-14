import { describe, expect, it } from 'vitest'
import {
  pickRenditionLevel,
  resolveRenditionResolution
} from '~/helpers/video-rendition'

const RESOLUTION_240P = 240
const RESOLUTION_360P = 360
const RESOLUTION_480P = 480
const RESOLUTION_720P = 720
const RESOLUTION_1080P = 1080

const BUNNY_LEVEL_RESOLUTIONS = [
  RESOLUTION_240P,
  RESOLUTION_360P,
  RESOLUTION_480P,
  RESOLUTION_720P,
  RESOLUTION_1080P
]
const BUNNY_LEVEL_OF_720P = 3

const SHORT_MEME_LEVEL_RESOLUTIONS = [
  RESOLUTION_240P,
  RESOLUTION_360P,
  RESOLUTION_480P
]
const SHORT_MEME_LEVEL_OF_480P = 2

const UNSORTED_LEVEL_RESOLUTIONS = [
  RESOLUTION_720P,
  RESOLUTION_360P,
  RESOLUTION_480P
]
const UNSORTED_LEVEL_OF_360P = 1

const PORTRAIT_1080P = { width: 1080, height: 1920 }
const LANDSCAPE_720P = { width: 1280, height: 720 }

describe('pickRenditionLevel', () => {
  it('should open on the level of the chosen resolution', () => {
    expect(pickRenditionLevel(BUNNY_LEVEL_RESOLUTIONS, RESOLUTION_720P)).toBe(
      BUNNY_LEVEL_OF_720P
    )
  })

  it('should open on the closest level below when the Meme lacks the chosen resolution', () => {
    expect(
      pickRenditionLevel(SHORT_MEME_LEVEL_RESOLUTIONS, RESOLUTION_720P)
    ).toBe(SHORT_MEME_LEVEL_OF_480P)
  })

  it('should open on the lowest level when every level is above the chosen resolution', () => {
    expect(
      pickRenditionLevel(UNSORTED_LEVEL_RESOLUTIONS, RESOLUTION_240P)
    ).toBe(UNSORTED_LEVEL_OF_360P)
  })
})

describe('resolveRenditionResolution', () => {
  it('should name a portrait rendition after its width', () => {
    expect(resolveRenditionResolution(PORTRAIT_1080P)).toBe(RESOLUTION_1080P)
  })

  it('should name a landscape rendition after its height', () => {
    expect(resolveRenditionResolution(LANDSCAPE_720P)).toBe(RESOLUTION_720P)
  })
})
