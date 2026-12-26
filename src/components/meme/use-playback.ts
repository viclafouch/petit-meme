import {
  MediaActionTypes,
  useMediaDispatch,
  useMediaSelector
} from 'media-chrome/react/media-store'

export const usePlayback = () => {
  const dispatch = useMediaDispatch()
  const isPaused =
    useMediaSelector((state) => {
      return state.mediaPaused
    }) ?? true

  return {
    isPaused,
    togglePlay: () => {
      dispatch({
        type: isPaused
          ? MediaActionTypes.MEDIA_PLAY_REQUEST
          : MediaActionTypes.MEDIA_PAUSE_REQUEST
      })
    }
  }
}
