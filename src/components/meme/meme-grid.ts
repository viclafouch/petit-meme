import React from 'react'
import { useRouteContext } from '@tanstack/react-router'
import { sendViewEvent } from '~/lib/algolia-insights'

const MEME_IDS_KEY_SEPARATOR = ','

type MemeWithId = {
  id: string
}

export const useMemesViewEvent = (memes: MemeWithId[]) => {
  const { user } = useRouteContext({ from: '__root__' })
  const authenticatedUserToken = user?.id
  const memeIdsKey = memes
    .map((meme) => {
      return meme.id
    })
    .join(MEME_IDS_KEY_SEPARATOR)

  React.useEffect(() => {
    if (memeIdsKey === '') {
      return
    }

    sendViewEvent({
      objectIDs: memeIdsKey.split(MEME_IDS_KEY_SEPARATOR),
      authenticatedUserToken
    })
  }, [memeIdsKey, authenticatedUserToken])

  return authenticatedUserToken
}
