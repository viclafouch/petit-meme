import { SITE_NAME } from '~/constants/branding'
import type { MemeWithVideo } from '~/constants/meme'
import { useMediaSession } from '~/hooks/use-media-session'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'

type UseMemeMediaSessionParams = {
  video: HTMLVideoElement | null
  isActive: boolean
  meme: Pick<MemeWithVideo, 'title' | 'video'>
  onNextTrack?: () => void
  onPreviousTrack?: () => void
}

export const useMemeMediaSession = ({
  video,
  meme,
  ...params
}: UseMemeMediaSessionParams) => {
  useMediaSession({
    ...params,
    media: video,
    title: meme.title,
    artist: SITE_NAME,
    artworkUrl: buildVideoImageUrl(meme.video.bunnyId)
  })
}
