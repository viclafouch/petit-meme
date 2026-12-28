import React from 'react'
import { useAppForm } from '~/components/form/use-app-form'
import { Button } from '~/components/ui/button'
import { pickFrenchPlural } from '~/helpers/number'
import type { TweetVideoOrigin } from '~/helpers/tweet-videos'
import { ImportFormFooter } from '~/routes/admin/-components/import-form-footer'
import { TweetVideoTile } from '~/routes/admin/-components/tweet-video-tile'
import type { TweetVideos } from '~/server/admin/import/import.functions'
import tweetVideoPickerCss from './tweet-video-picker.css?url'

const ORIGIN_LABELS = {
  own: null,
  quoted: 'Tweet cité',
  parent: 'Tweet d’origine'
} as const satisfies Record<TweetVideoOrigin, string | null>

type TweetVideoPickerProps = {
  tweet: TweetVideos
  getSubmitLabel: (count: number) => string
  loadingText: string
  isSubmitting: boolean
  error: React.ReactNode
  onSubmit: (videoUrls: string[]) => void
  errorTitle?: string
  cancelAction?: React.ReactNode
  onChangeLink?: () => void
  areImportedSelectable?: boolean
}

export const TweetVideoPicker = ({
  tweet,
  areImportedSelectable = false,
  getSubmitLabel,
  loadingText,
  isSubmitting,
  error,
  errorTitle,
  onSubmit,
  cancelAction,
  onChangeLink
}: TweetVideoPickerProps) => {
  const headingId = React.useId()
  const videosCount = tweet.videos.length

  const selectableUrls = tweet.videos.flatMap(({ url, memeId }) => {
    return memeId === null || areImportedSelectable ? [url] : []
  })

  const keepSelectable = (urls: readonly string[]) => {
    return selectableUrls.filter((url) => {
      return urls.includes(url)
    })
  }

  const form = useAppForm({
    defaultValues: {
      videoUrls: tweet.videos.flatMap(({ url }) => {
        return url === tweet.meantVideoUrl ? [url] : []
      })
    },
    onSubmit: ({ value }) => {
      onSubmit(keepSelectable(value.videoUrls))
    }
  })

  return (
    <form.AppForm>
      <form.Form className="flex flex-col gap-6">
        <link
          rel="stylesheet"
          href={tweetVideoPickerCss}
          precedence="default"
        />
        <form.Field
          name="videoUrls"
          children={(field) => {
            const selectedUrls = keepSelectable(field.state.value)
            const isEverythingSelected =
              selectedUrls.length === selectableUrls.length

            return (
              <>
                <div className="flex flex-col gap-3">
                  <div className="flex min-h-8 items-center justify-between gap-2">
                    <p id={headingId} className="font-medium">
                      {videosCount}{' '}
                      {pickFrenchPlural(
                        videosCount,
                        'vidéo trouvée',
                        'vidéos trouvées'
                      )}
                    </p>
                    {selectableUrls.length > 1 ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => {
                          field.handleChange(
                            isEverythingSelected ? [] : selectableUrls
                          )
                        }}
                      >
                        {isEverythingSelected
                          ? 'Tout désélectionner'
                          : 'Tout choisir'}
                      </Button>
                    ) : null}
                  </div>
                  <ul
                    aria-labelledby={headingId}
                    className="tweet-videos relative -m-1 grid grid-cols-2 gap-3 p-1 sm:grid-cols-3"
                  >
                    {tweet.videos.map((video, index) => {
                      return (
                        <li key={video.url} className="flex flex-col gap-1">
                          <TweetVideoTile
                            video={video}
                            label={`Vidéo ${index + 1}`}
                            originLabel={ORIGIN_LABELS[video.origin]}
                            isSelected={selectedUrls.includes(video.url)}
                            isDisabled={
                              isSubmitting ||
                              !selectableUrls.includes(video.url)
                            }
                            onSelectedChange={(isSelected) => {
                              field.handleChange(
                                isSelected
                                  ? [...selectedUrls, video.url]
                                  : selectedUrls.filter((url) => {
                                      return url !== video.url
                                    })
                              )
                            }}
                          />
                        </li>
                      )
                    })}
                  </ul>
                </div>
                <ImportFormFooter
                  error={error}
                  errorTitle={errorTitle}
                  isSubmitting={isSubmitting}
                  isDisabled={selectedUrls.length === 0}
                  submitLabel={getSubmitLabel(selectedUrls.length)}
                  loadingText={loadingText}
                  cancelAction={
                    onChangeLink ? (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={onChangeLink}
                      >
                        Changer de lien
                      </Button>
                    ) : (
                      cancelAction
                    )
                  }
                />
              </>
            )
          }}
        />
      </form.Form>
    </form.AppForm>
  )
}
