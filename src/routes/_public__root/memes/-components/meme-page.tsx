import React from 'react'
import { Search } from 'lucide-react'
import { useDebouncer } from '@tanstack/react-pacer'
import { useSuspenseQuery } from '@tanstack/react-query'
import {
  getRouteApi,
  Link,
  linkOptions,
  Outlet,
  useMatch,
  useNavigate,
  useRouter
} from '@tanstack/react-router'
import { MemeLanguageBadge } from '~/components/meme/meme-language-badge'
import { MemePlayer } from '~/components/meme/meme-player'
import { useMemeExports } from '~/components/meme/use-meme-export'
import { useMemeHls } from '~/components/meme/use-meme-hls'
import { useMemeMediaSession } from '~/components/meme/use-meme-media-session'
import { useRegisterMemeView } from '~/components/meme/use-register-meme-view'
import type { MemeDerivedFormat } from '~/constants/bunny'
import { ALL_CATEGORY_SLUG, type MemeExportMode } from '~/constants/meme'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { formatDate, formatRelativeTime } from '~/helpers/date'
import { formatCount } from '~/helpers/number'
import { buildCategoryPathname } from '~/helpers/pathname'
import { buildVideoFirstFrameUrl } from '~/lib/bunny-public-urls'
import { setVideoBuffering } from '~/lib/video'
import { m } from '~/paraglide/messages'
import { getLocale, localizeHref } from '~/paraglide/runtime'
import { getMemeQueryOpts } from '~/queries/meme'
import {
  applyBreakUiMeme,
  useBreakUiDataset
} from '~/routes/_public__root/memes/-lib/break-ui-fixtures'
import { getCategoryHue } from '~/routes/_public__root/memes/-lib/category-hue'
import { getVideoAspectRatio } from '~/routes/_public__root/memes/-lib/video-aspect-ratio'
import type { getMeme } from '~/server/meme/meme.functions'
import { MemeActions } from './meme-actions'
import { MemePendingBanner } from './meme-pending-banner'
import { RelatedMemesRail } from './related-memes-rail'

const memeRouteApi = getRouteApi('/_public__root/memes/$memeId')

const LONG_DATE_OPTIONS: Intl.DateTimeFormatOptions = { dateStyle: 'long' }

const CRAWLER_WORD_BREAK = ' '

type WatchedMeme = Awaited<ReturnType<typeof getMeme>>

type MemeMetaProps = {
  meme: WatchedMeme
  now: number
}

const MemeMeta = ({ meme, now }: MemeMetaProps) => {
  const locale = getLocale()
  const publishedAt = meme.publishedAt ? new Date(meme.publishedAt) : null

  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <span>
        {m.meme_views({
          count: meme.viewCount,
          formattedCount: formatCount(meme.viewCount, locale, 'standard')
        })}
      </span>
      {publishedAt ? (
        <time
          dateTime={publishedAt.toISOString()}
          title={formatDate(publishedAt, locale, LONG_DATE_OPTIONS)}
        >
          {formatRelativeTime(publishedAt, locale, now)}
        </time>
      ) : null}
      {meme.contentLocale === 'UNIVERSAL' ? null : (
        <MemeLanguageBadge contentLocale={meme.contentLocale} showLabel />
      )}
    </p>
  )
}

type MemeTitleProps = {
  title: string
}

const MemeTitle = ({ title }: MemeTitleProps) => {
  const [isExpanded, setIsExpanded] = React.useState(false)

  const handleToggle = () => {
    setIsExpanded((wasExpanded) => {
      return !wasExpanded
    })
  }

  return (
    <h1 className="font-bricolage text-xl leading-heading font-semibold text-balance lg:text-2xl">
      <button
        type="button"
        className="meme-title-toggle"
        aria-expanded={isExpanded}
        onClick={handleToggle}
      >
        <span className={isExpanded ? undefined : 'max-lg:line-clamp-2'}>
          {title}
        </span>
      </button>
    </h1>
  )
}

const buildKeywordResultsLink = (keyword: string) => {
  return linkOptions({
    to: '/memes/category/$slug',
    params: { slug: ALL_CATEGORY_SLUG },
    search: { query: keyword }
  })
}

type MemeKeywordsProps = {
  keywords: readonly string[]
}

const MemeKeywords = ({ keywords }: MemeKeywordsProps) => {
  const router = useRouter()
  const navigate = useNavigate()

  const preloadResults = (keyword: string) => {
    void router.preloadRoute(buildKeywordResultsLink(keyword))
  }

  const preloadDebouncer = useDebouncer(preloadResults, {
    wait: router.options.defaultPreloadDelay ?? 0
  })

  const cancelPreload = () => {
    preloadDebouncer.cancel()
  }

  const handleSubmit = (event: React.SubmitEvent<HTMLFormElement>) => {
    const { submitter } = event.nativeEvent

    if (submitter instanceof HTMLButtonElement) {
      event.preventDefault()
      cancelPreload()
      void navigate(buildKeywordResultsLink(submitter.value))
    }
  }

  return (
    <form
      method="get"
      action={localizeHref(buildCategoryPathname(ALL_CATEGORY_SLUG))}
      onSubmit={handleSubmit}
    >
      <ul className="meme-tags" aria-label={m.meme_related_searches()}>
        {keywords.map((keyword) => {
          const preloadOnceSettled = () => {
            preloadDebouncer.maybeExecute(keyword)
          }

          return (
            <li key={keyword}>
              {CRAWLER_WORD_BREAK}
              <button
                type="submit"
                name="query"
                value={keyword}
                className="pill pill-sm pill-outline meme-keyword"
                title={keyword}
                onMouseEnter={preloadOnceSettled}
                onMouseLeave={cancelPreload}
                onFocus={preloadOnceSettled}
                onBlur={cancelPreload}
                onTouchStart={() => {
                  preloadResults(keyword)
                }}
              >
                <Search aria-hidden="true" />
                <span className="truncate">{keyword}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </form>
  )
}

type MemeDetailsProps = {
  meme: WatchedMeme
}

const MemeDetails = ({ meme }: MemeDetailsProps) => {
  const categoryTitles = new Set(
    meme.categories.map(({ category }) => {
      return category.title.toLowerCase()
    })
  )
  const keywords = [
    ...new Set(
      meme.keywords.map((keyword) => {
        return keyword.toLowerCase()
      })
    )
  ].filter((keyword) => {
    return !categoryTitles.has(keyword)
  })

  return (
    <>
      {meme.description === '' ? null : (
        <p className="max-w-measure text-sm text-pretty text-muted-foreground">
          {meme.description}
        </p>
      )}
      {meme.categories.length > 0 ? (
        <ul className="meme-tags" aria-label={m.meme_categories_label()}>
          {meme.categories.map(({ category }) => {
            return (
              <li key={category.id}>
                {CRAWLER_WORD_BREAK}
                <Link
                  to="/memes/category/$slug"
                  params={{ slug: category.slug }}
                  className="pill pill-sm pill-hue"
                  style={{ '--hue': getCategoryHue(category.slug) }}
                >
                  {category.title}
                </Link>
              </li>
            )
          })}
        </ul>
      ) : null}
      {keywords.length > 0 ? <MemeKeywords keywords={keywords} /> : null}
    </>
  )
}

export const MemePage = () => {
  const { memeId } = memeRouteApi.useParams()
  const memeQuery = useSuspenseQuery(getMemeQueryOpts(memeId))
  const meme = applyBreakUiMeme(memeQuery.data, useBreakUiDataset())
  const studioMatch = useMatch({
    from: '/_public__root/memes/$memeId/studio',
    shouldThrow: false
  })
  const isStudioOpen = studioMatch !== undefined
  const [isPlaybackWanted, setIsPlaybackWanted] = React.useState(!isStudioOpen)
  const [memeIdPausedByStudio, setMemeIdPausedByStudio] = React.useState(
    isStudioOpen ? meme.id : null
  )

  if (!isStudioOpen && !isPlaybackWanted) {
    setIsPlaybackWanted(true)
  }

  if (isStudioOpen && memeIdPausedByStudio !== meme.id) {
    setMemeIdPausedByStudio(meme.id)
  }

  const { video, videoCallbackRef, playbackFailure } = useMemeHls({
    memeId: meme.id,
    isEnabled: isPlaybackWanted
  })
  const memeExports = useMemeExports()

  useMemeMediaSession({ video, isActive: true, meme })
  useRegisterMemeView({
    memeId: meme.id,
    video,
    ratio: 0.3,
    minMs: 2500,
    maxMs: 12_000
  })

  const handlePause = () => {
    video?.pause()
  }

  React.useEffect(() => {
    if (video) {
      setVideoBuffering(video, isStudioOpen ? 'preload' : 'play')
    }
  }, [isStudioOpen, video])

  const handleExport = (mode: MemeExportMode, format: MemeDerivedFormat) => {
    handlePause()
    memeExports.trigger(mode, meme, format)
  }

  return (
    <div className="meme-page">
      <div className="meme-page-layout">
        <div className="relative isolate min-w-0">
          <div aria-hidden="true" className="meme-glow" />
          {meme.status === MemeStatus.PUBLISHED ? null : (
            <div className="px-4 pb-4 lg:px-0">
              <MemePendingBanner memeId={meme.id} />
            </div>
          )}
          <div
            data-testid="meme-stage"
            className="meme-stage"
            style={{
              '--meme-video-ratio': getVideoAspectRatio(meme.video)
            }}
          >
            <div aria-hidden="true" className="meme-stage-fill">
              <img
                src={buildVideoFirstFrameUrl(meme.video.bunnyId)}
                alt=""
                decoding="async"
              />
            </div>
            <MemePlayer
              bunnyId={meme.video.bunnyId}
              title={meme.title}
              autoPlay={memeIdPausedByStudio !== meme.id}
              onVideoChange={videoCallbackRef}
              playbackFailure={playbackFailure}
              className="absolute inset-0 size-full"
            />
          </div>
          <div className="relative flex flex-col gap-4 px-4 pt-4 lg:px-0 lg:pt-5">
            <div className="meme-heading-row">
              <div className="meme-heading">
                <div className="flex min-w-0 flex-col gap-1">
                  <MemeTitle key={meme.id} title={meme.title} />
                  <MemeMeta meme={meme} now={memeQuery.dataUpdatedAt} />
                </div>
                <MemeActions
                  meme={meme}
                  isSharing={memeExports.share.isPending}
                  isDownloading={memeExports.download.isPending}
                  onPause={handlePause}
                  onExport={handleExport}
                />
              </div>
            </div>
            <MemeDetails meme={meme} />
          </div>
        </div>
        <RelatedMemesRail memeId={meme.id} />
      </div>
      <Outlet />
    </div>
  )
}
