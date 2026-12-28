import { describe, expect, it } from 'vitest'
import {
  findOnlyOrLinkedVideo,
  mapMemeIdsByVideoUrl
} from '~/helpers/tweet-videos'

const TWEET_URL = 'https://x.com/meme_ancient/status/100'

const FIRST_VIDEO = {
  url: `${TWEET_URL}/video/2`,
  tweetId: '100',
  position: 2,
  sourceTweetId: null
}
const SECOND_VIDEO = {
  url: `${TWEET_URL}/video/3`,
  tweetId: '100',
  position: 3,
  sourceTweetId: null
}
const VIDEOS_AFTER_A_PHOTO = [FIRST_VIDEO, SECOND_VIDEO]

const ONLY_VIDEO = {
  url: TWEET_URL,
  tweetId: '100',
  position: 1,
  sourceTweetId: '50'
}

describe('findOnlyOrLinkedVideo', () => {
  it('should pick the only video', () => {
    expect(findOnlyOrLinkedVideo([ONLY_VIDEO], TWEET_URL)).toBe(ONLY_VIDEO)
  })

  it('should pick the video the link names', () => {
    expect(
      findOnlyOrLinkedVideo(VIDEOS_AFTER_A_PHOTO, `${TWEET_URL}/video/3`)
    ).toBe(SECOND_VIDEO)
  })

  it.each([TWEET_URL, `${TWEET_URL}/photo/1`])(
    'should pick nothing among several videos for %s',
    (tweetUrl) => {
      expect(
        findOnlyOrLinkedVideo(VIDEOS_AFTER_A_PHOTO, tweetUrl)
      ).toBeUndefined()
    }
  )
})

describe('mapMemeIdsByVideoUrl', () => {
  it('should tell the Memes of one tweet apart', () => {
    const memeIds = mapMemeIdsByVideoUrl(VIDEOS_AFTER_A_PHOTO, [
      { id: 'meme-3', tweetUrl: `${TWEET_URL}/video/3` }
    ])

    expect(memeIds).toStrictEqual(new Map([[SECOND_VIDEO.url, 'meme-3']]))
  })

  it.each([
    'https://twitter.com/renamed/status/100',
    'https://x.com/meme_ancient/status/100?t=abc&s=19'
  ])('should give the first video to a Meme that kept %s', (tweetUrl) => {
    const memeIds = mapMemeIdsByVideoUrl(VIDEOS_AFTER_A_PHOTO, [
      { id: 'meme-1', tweetUrl }
    ])

    expect(memeIds).toStrictEqual(new Map([[FIRST_VIDEO.url, 'meme-1']]))
  })

  it('should recognize a video already imported from its first tweet', () => {
    const memeIds = mapMemeIdsByVideoUrl(
      [ONLY_VIDEO],
      [{ id: 'meme-source', tweetUrl: 'https://x.com/author/status/50' }]
    )

    expect(memeIds).toStrictEqual(new Map([[TWEET_URL, 'meme-source']]))
  })

  it('should not guess which of several videos was reused', () => {
    const memeIds = mapMemeIdsByVideoUrl(
      [ONLY_VIDEO],
      [{ id: 'meme-other', tweetUrl: 'https://x.com/author/status/50/video/2' }]
    )

    expect(memeIds).toStrictEqual(new Map())
  })
})
