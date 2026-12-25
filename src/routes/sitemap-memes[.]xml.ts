import { createFileRoute } from '@tanstack/react-router'
import { ONE_HOUR_IN_SECONDS } from '~/constants/time'
import { db } from '~/db/client.server'
import { MemeStatus } from '~/db/enums'
import {
  CONTENT_LOCALE_TO_SITE_LOCALES,
  resolveMemeTranslation
} from '~/helpers/i18n-content'
import { buildMemePathname } from '~/helpers/pathname'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'
import { buildEmbedUrl, buildUrl } from '~/lib/seo/url'
import { MEME_TRANSLATION_FIELDS } from '~/server/meme/meme-rows.server'
import {
  buildMemeLastmod,
  buildSitemapResponse,
  buildUrlEntry,
  VIDEO_SITEMAP_NAMESPACES,
  wrapUrlset
} from '~/server/seo/sitemap.server'

export const Route = createFileRoute('/sitemap-memes.xml')({
  server: {
    handlers: {
      GET: async () => {
        const memes = await db.orm.public.Meme.where({
          status: MemeStatus.PUBLISHED
        })
          .select(
            'id',
            'title',
            'description',
            'contentLocale',
            'createdAt',
            'publishedAt'
          )
          .include('translations', (translations) => {
            return translations.select(...MEME_TRANSLATION_FIELDS, 'updatedAt')
          })
          .include('video')
          .orderBy((meme) => {
            return meme.publishedAt.desc()
          })
          .all()

        const entries = memes
          .flatMap((meme) => {
            const targetLocales =
              CONTENT_LOCALE_TO_SITE_LOCALES[meme.contentLocale]
            const { bunnyId } = meme.video
            const thumbnailUrl = buildVideoImageUrl(bunnyId)
            const memePath = buildMemePathname(meme.id)
            const lastmod = buildMemeLastmod(meme)

            return targetLocales.map((locale) => {
              const resolved = resolveMemeTranslation({
                translations: meme.translations,
                contentLocale: meme.contentLocale,
                requestedLocale: locale,
                fallback: meme
              })

              return buildUrlEntry({
                loc: buildUrl(memePath, locale),
                lastmod,
                changefreq: 'monthly',
                priority: '0.7',
                video: {
                  thumbnailLoc: thumbnailUrl,
                  title: resolved.title,
                  description:
                    resolved.description === ''
                      ? resolved.title
                      : resolved.description,
                  playerLoc: buildEmbedUrl(meme.id, locale),
                  duration: meme.video.duration
                }
              })
            })
          })
          .join('\n')

        return buildSitemapResponse({
          body: wrapUrlset(entries, VIDEO_SITEMAP_NAMESPACES),
          maxAge: ONE_HOUR_IN_SECONDS
        })
      }
    }
  }
})
