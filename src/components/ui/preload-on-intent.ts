export const preloadOnIntent = (preload: () => void) => {
  return { onPointerEnter: preload, onPointerDown: preload, onFocus: preload }
}
