import { z } from 'zod'

export const BUNNY_SUCCESS_RESPONSE_SCHEMA = z.object({
  success: z.literal(true)
})

export const BUNNY_VIDEO_PLAY_DATA_SCHEMA = z.object({
  video: z.object({
    length: z.number(),
    width: z.number(),
    height: z.number()
  })
})

export const BUNNY_LIBRARY_VIDEOS_PAGE_SCHEMA = z.object({
  totalItems: z.number(),
  items: z.array(
    z.object({
      guid: z.string(),
      width: z.number(),
      height: z.number()
    })
  )
})

export const BUNNY_CREATED_VIDEO_SCHEMA = z.object({
  guid: z.string()
})
