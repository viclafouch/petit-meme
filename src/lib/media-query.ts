export const subscribeToMediaQuery = (query: string, onChange: () => void) => {
  const mediaQueryList = window.matchMedia(query)

  mediaQueryList.addEventListener('change', onChange)

  return () => {
    mediaQueryList.removeEventListener('change', onChange)
  }
}
