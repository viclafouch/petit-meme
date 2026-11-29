import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { useIsPremium } from '~/components/premium/use-is-premium'
import { getAppErrorCode } from '~/constants/error'
import type { Meme } from '~/db/generated/prisma/client'
import { buildCapState } from '~/helpers/cap'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { useSyncedMutation } from '~/hooks/use-synced-mutation'
import { sendConversionEvent } from '~/lib/algolia-insights'
import { snoozePremiumReminder } from '~/lib/premium-reminder'
import { captureWithFeature } from '~/lib/sentry'
import { m } from '~/paraglide/messages'
import {
  listBookmarkIdsQueryOpts,
  listBookmarksQueryOpts
} from '~/queries/bookmark'
import { getMemeQueryOpts } from '~/queries/meme'
import { updateBookmark } from '~/server/bookmark/bookmark.functions'
import {
  preloadDialog,
  resolveGateDialog,
  useDialogStore
} from '~/stores/dialog.store'

const UPDATE_BOOKMARK_MUTATION_KEY = ['update-bookmark'] as const

type UseBookmarkParams = {
  memeId: Meme['id']
  queryID?: string
  authenticatedUserToken?: string
}

export const useBookmark = ({
  memeId,
  queryID,
  authenticatedUserToken
}: UseBookmarkParams) => {
  const { user } = useRouteContext({ from: '__root__' })
  const isSignedIn = Boolean(user)
  const queryClient = useQueryClient()
  const dialogStore = useDialogStore()
  const isPremium = useIsPremium()
  const isBookmarked =
    useQuery({
      ...listBookmarkIdsQueryOpts(),
      enabled: isSignedIn,
      select: (memeIds) => {
        return memeIds.includes(memeId)
      }
    }).data ?? false

  const openUpsell = () => {
    snoozePremiumReminder()
    dialogStore.actions.showDialog('bookmark-upsell')
  }

  const updateMutation = useSyncedMutation({
    mutationKey: UPDATE_BOOKMARK_MUTATION_KEY,
    scope: { id: `${UPDATE_BOOKMARK_MUTATION_KEY.join(':')}:${memeId}` },
    syncedQueryKeys: [listBookmarkIdsQueryOpts.all, getMemeQueryOpts.all],
    mutationFn: (nextIsBookmarked: boolean) => {
      return updateBookmark({
        data: { memeId, isBookmarked: nextIsBookmarked }
      })
    },
    onMutate: (nextIsBookmarked) => {
      queryClient.setQueryData(listBookmarkIdsQueryOpts().queryKey, (old) => {
        if (!old) {
          return old
        }

        const others = old.filter((id) => {
          return id !== memeId
        })

        return nextIsBookmarked ? [memeId, ...others] : others
      })
    },
    onSettled: () => {
      return queryClient.invalidateQueries({
        queryKey: listBookmarksQueryOpts.all,
        refetchType: 'none'
      })
    },
    onError: (error) => {
      const errorCode = getAppErrorCode(error)

      if (errorCode === 'PREMIUM_REQUIRED') {
        openUpsell()

        return
      }

      if (errorCode === 'UNAUTHORIZED') {
        dialogStore.actions.showDialog('auth')

        return
      }

      if (errorCode === undefined) {
        captureWithFeature(error, 'bookmark')
      }
    }
  })

  const resolveBlockingDialog = () => {
    const { isReached } = buildCapState({
      kind: 'bookmark',
      usedCount:
        queryClient.getQueryData(listBookmarkIdsQueryOpts().queryKey)?.length ??
        0,
      isPremium
    })

    return resolveGateDialog({
      isSignedIn,
      isCapReached: !isBookmarked && isReached,
      upsellDialog: 'bookmark-upsell'
    })
  }

  const toggle = () => {
    const blockingDialog = resolveBlockingDialog()

    if (blockingDialog === 'auth') {
      dialogStore.actions.showDialog('auth')

      return
    }

    if (blockingDialog === 'bookmark-upsell') {
      openUpsell()

      return
    }

    if (isBookmarked) {
      updateMutation.mutate(false)

      return
    }

    sendConversionEvent({
      queryID,
      objectID: memeId,
      eventName: 'Meme Bookmarked',
      authenticatedUserToken
    })
    updateMutation.mutate(true)
  }

  return {
    isSignedIn,
    isBookmarked,
    label: isBookmarked ? m.meme_remove_bookmark() : m.meme_add_bookmark(),
    toggle,
    toggleIntent: preloadOnIntent(async () => {
      const blockingDialog = resolveBlockingDialog()

      if (blockingDialog !== null) {
        await preloadDialog(blockingDialog)
      }
    })
  }
}
