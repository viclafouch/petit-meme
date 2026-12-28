import type React from 'react'
import { getErrorMessage } from '~/helpers/error'
import { pickFrenchPlural } from '~/helpers/number'
import { LazyTweetVideoPicker } from '~/routes/admin/-components/lazy-tweet-video-picker'
import { useTweetImport } from '~/routes/admin/-components/use-tweet-import'
import type { TweetLookup } from '~/routes/admin/-components/use-tweet-lookup'
import type { TweetVideos } from '~/server/admin/import/import.functions'
import type { TweetVideoImport } from '~/server/admin/import/tweet-import.server'

const getImportLabel = (count: number) => {
  return count === 0
    ? 'Importer'
    : `Importer ${count} ${pickFrenchPlural(count, 'vidéo', 'vidéos')}`
}

type ImportFailuresProps = {
  tweet: TweetVideos
  imports: readonly TweetVideoImport[]
}

const ImportFailures = ({ tweet, imports }: ImportFailuresProps) => {
  return (
    <ul>
      {imports.map(({ url, error }) => {
        const videoNumber =
          tweet.videos.findIndex((video) => {
            return video.url === url
          }) + 1

        return error === null ? null : (
          <li key={url}>
            Vidéo {videoNumber} : {error}
          </li>
        )
      })}
    </ul>
  )
}

type TweetImportPickerProps = {
  tweet: TweetVideos
  setTweet: TweetLookup['setTweet']
  onImported: (memeIds: string[]) => Promise<void>
  cancelAction?: React.ReactNode
  onChangeLink?: () => void
  areImportedSelectable?: boolean
}

export const TweetImportPicker = ({
  tweet,
  setTweet,
  areImportedSelectable,
  onImported,
  cancelAction,
  onChangeLink
}: TweetImportPickerProps) => {
  const importMutation = useTweetImport({ tweet, setTweet, onImported })
  const imports = importMutation.data ?? []
  const failedCount = imports.filter(({ error }) => {
    return error !== null
  }).length

  const renderError = () => {
    if (importMutation.error) {
      return getErrorMessage(importMutation.error)
    }

    return failedCount > 0 ? (
      <ImportFailures tweet={tweet} imports={imports} />
    ) : null
  }

  return (
    <LazyTweetVideoPicker
      tweet={tweet}
      areImportedSelectable={areImportedSelectable}
      getSubmitLabel={getImportLabel}
      loadingText="Import en cours..."
      isSubmitting={importMutation.isPending}
      error={renderError()}
      errorTitle={
        failedCount > 0
          ? `${imports.length - failedCount} sur ${imports.length} importées`
          : undefined
      }
      onSubmit={(videoUrls) => {
        importMutation.mutate(videoUrls)
      }}
      cancelAction={cancelAction}
      onChangeLink={onChangeLink}
    />
  )
}
