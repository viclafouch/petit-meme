import { useRouter } from '@tanstack/react-router'

export const SEARCH_FIELD_ID = 'search-field'

const focusSearchField = () => {
  const field = document.querySelector<HTMLInputElement>(`#${SEARCH_FIELD_ID}`)
  field?.focus({ preventScroll: true })

  return field !== null
}

export const useFocusSearchField = () => {
  const router = useRouter()

  return () => {
    if (focusSearchField()) {
      return
    }

    const unsubscribe = router.subscribe('onRendered', () => {
      unsubscribe()
      focusSearchField()
    })
  }
}
