let openOverlayCount = 0

const syncOverlayOpen = () => {
  document.documentElement.toggleAttribute(
    'data-overlay-open',
    openOverlayCount > 0
  )
}

export const trackOpenOverlay = (overlay: Element | null) => {
  if (overlay === null) {
    return
  }

  openOverlayCount += 1
  syncOverlayOpen()

  return () => {
    openOverlayCount -= 1
    syncOverlayOpen()
  }
}
