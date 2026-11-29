import React from 'react'

export const useBroadcastChannel = (
  name: string,
  onMessage: (data: unknown) => void
) => {
  const handleMessage = React.useEffectEvent(onMessage)

  React.useEffect(() => {
    const channel = new BroadcastChannel(name)

    channel.addEventListener('message', (event: MessageEvent<unknown>) => {
      handleMessage(event.data)
    })

    return () => {
      channel.close()
    }
  }, [name])
}
