const TWEET_STATUS_URL_REGEX =
  /^https:\/\/(?:(?:www|mobile)\.)?(?:twitter|x)\.com\/[A-Za-z0-9_]+(?:\/web)?\/(?:status|article)\/(?<tweetId>\d+)(?:\/(?:video|photo)\/(?<mediaPosition>\d+))?\/?(?:[?#].*)?$/u

const TWEET_BOOKMARK_URL_REGEX =
  /^https:\/\/(?:(?:www|mobile)\.)?(?:twitter|x)\.com\/i\/bookmarks\/?\?(?:[^#]*&)?post_id=(?<tweetId>\d+)(?:[&#].*)?$/u

export const extractTweetIdFromUrl = (tweetUrl: string) => {
  const match =
    TWEET_STATUS_URL_REGEX.exec(tweetUrl) ??
    TWEET_BOOKMARK_URL_REGEX.exec(tweetUrl)

  return match?.groups?.tweetId ?? null
}

export const extractTweetMediaPosition = (tweetUrl: string) => {
  const position = TWEET_STATUS_URL_REGEX.exec(tweetUrl)?.groups?.mediaPosition

  return position === undefined ? null : Number(position)
}

export const buildAccountlessTweetUrl = (tweetId: string) => {
  return `https://x.com/i/status/${tweetId}`
}
