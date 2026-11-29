export const preloadOnIntent = <TModule>(load: () => Promise<TModule>) => {
  const preload = () => {
    void load()
  }

  return { onPointerEnter: preload, onPointerDown: preload, onFocus: preload }
}
