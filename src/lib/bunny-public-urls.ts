import { MEME_FIRST_FRAME_FILE_NAME } from '~/constants/bunny'
import { clientEnv } from '~/env/client'

export const BUNNY_ORIGIN = clientEnv.VITE_BUNNY_ORIGIN

export const BUNNY_IMAGES_ORIGIN = clientEnv.VITE_BUNNY_IMAGES_ORIGIN

const buildPublicUrl = (origin: string, pathname: `/${string}`) => {
  return new URL(pathname, origin).toString()
}

export const buildVideoImageUrl = (videoId: string) => {
  return buildPublicUrl(BUNNY_ORIGIN, `/${videoId}/thumbnail.jpg`)
}

export const buildVideoPreviewUrl = (videoId: string) => {
  return buildPublicUrl(BUNNY_ORIGIN, `/${videoId}/preview.webp`)
}

export const buildVideoFirstFrameUrl = (videoId: string) => {
  return buildPublicUrl(
    BUNNY_IMAGES_ORIGIN,
    `/${videoId}/${MEME_FIRST_FRAME_FILE_NAME}`
  )
}
