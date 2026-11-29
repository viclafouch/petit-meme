export type IntentHandlers = {
  onPointerEnter: () => void
  onPointerDown: () => void
  onFocus: () => void
}

export const preloadOnIntent = <TValue>(
  preload: () => PromiseLike<TValue>
): IntentHandlers => {
  const handleIntent = () => {
    void preload()
  }

  return {
    onPointerEnter: handleIntent,
    onPointerDown: handleIntent,
    onFocus: handleIntent
  }
}
