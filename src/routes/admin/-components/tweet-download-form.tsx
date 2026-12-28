import { useMutation } from '@tanstack/react-query'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { getErrorMessage } from '~/helpers/error'
import { pickFrenchPlural } from '~/helpers/number'
import { extractTweetIdFromUrl } from '~/helpers/tweet-url'
import { downloadBlob } from '~/lib/download'
import { captureWithFeature } from '~/lib/sentry'
import { LazyTweetVideoPicker } from '~/routes/admin/-components/lazy-tweet-video-picker'
import { TweetLinkForm } from '~/routes/admin/-components/tweet-link-form'
import { useTweetLookup } from '~/routes/admin/-components/use-tweet-lookup'
import {
  getTweetVideoFile,
  type TweetVideos
} from '~/server/admin/import/import.functions'

const getDownloadLabel = (count: number) => {
  return count === 0
    ? 'Télécharger'
    : `Télécharger ${count} ${pickFrenchPlural(count, 'vidéo', 'vidéos')}`
}

type DownloadVideosParams = {
  tweet: TweetVideos
  videoUrls: string[]
}

const downloadVideos = async ({ tweet, videoUrls }: DownloadVideosParams) => {
  const tweetId = extractTweetIdFromUrl(tweet.tweetUrl)

  await Promise.all(
    videoUrls.map(async (videoUrl) => {
      const videoNumber =
        tweet.videos.findIndex(({ url }) => {
          return url === videoUrl
        }) + 1
      const response = await getTweetVideoFile({
        data: { tweetUrl: tweet.tweetUrl, videoUrl }
      })
      downloadBlob(await response.blob(), `${tweetId}-${videoNumber}.mp4`)
    })
  )
}

export const TweetDownloadForm = () => {
  const lookup = useTweetLookup()
  const { tweet, setTweet } = lookup

  const downloadMutation = useMutation({
    mutationKey: ['download-tweet-videos'],
    mutationFn: downloadVideos,
    onError: (error) => {
      captureWithFeature(error, 'admin-downloader')
    }
  })

  return (
    <Card className="md:max-w-lg">
      <CardHeader>
        <CardTitle>Télécharger les vidéos d&apos;un tweet</CardTitle>
        <CardDescription>
          Les fichiers arrivent sur cet appareil, rien n&apos;entre dans la
          librairie.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {tweet === null ? (
          <TweetLinkForm lookup={lookup} />
        ) : (
          <LazyTweetVideoPicker
            tweet={tweet}
            areImportedSelectable
            getSubmitLabel={getDownloadLabel}
            loadingText="Téléchargement..."
            isSubmitting={downloadMutation.isPending}
            error={
              downloadMutation.error
                ? getErrorMessage(downloadMutation.error)
                : null
            }
            errorTitle="Téléchargement impossible"
            onSubmit={(videoUrls) => {
              downloadMutation.mutate({ tweet, videoUrls })
            }}
            onChangeLink={() => {
              setTweet(null)
              downloadMutation.reset()
            }}
          />
        )}
      </CardContent>
    </Card>
  )
}
