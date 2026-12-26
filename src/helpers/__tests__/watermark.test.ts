import { describe, expect, it } from 'vitest'
import { getWatermarkBox } from '~/helpers/watermark'

const FRAMES = [
  { name: 'a tall phone recording', width: 576, height: 1280 },
  { name: 'the smallest portrait', width: 202, height: 360 },
  { name: 'a 4:5 post', width: 722, height: 934 },
  { name: 'a square', width: 720, height: 720 },
  { name: 'a 4:3 clip', width: 628, height: 480 },
  { name: 'a 16:9 clip', width: 1280, height: 720 },
  { name: 'a large 16:9 clip', width: 2560, height: 1440 },
  { name: 'a cinema clip', width: 888, height: 422 },
  { name: 'the widest clip', width: 1280, height: 512 }
] as const

const READABLE_WIDTH_SHARE = 0.26
const LARGEST_WIDTH_SHARE = 0.41
const LARGEST_AREA_SHARE = 0.05

describe('getWatermarkBox', () => {
  it.each(FRAMES)(
    'should sit in the bottom right corner of $name, inside the frame',
    ({ width, height }) => {
      const box = getWatermarkBox({ width, height })

      expect(box.left).toBeGreaterThan(0)
      expect(box.top).toBeGreaterThan(height / 2)
      expect(box.left + box.width).toBeLessThan(width)
      expect(box.top + box.height).toBeLessThan(height)
    }
  )

  it.each(FRAMES)(
    'should stay readable and out of the way on $name',
    ({ width, height }) => {
      const box = getWatermarkBox({ width, height })

      expect(box.width / width).toBeGreaterThan(READABLE_WIDTH_SHARE)
      expect(box.width / width).toBeLessThan(LARGEST_WIDTH_SHARE)
      expect((box.width * box.height) / (width * height)).toBeLessThan(
        LARGEST_AREA_SHARE
      )
    }
  )
})
