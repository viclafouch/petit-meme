import type React from 'react'
import { useCreateStore } from '@tanstack/react-store'
import { useBroadcastChannel } from '~/hooks/use-broadcast-channel'
import { matchIsTheme, type Theme } from '~/lib/theme'
import {
  createThemeActions,
  THEME_CHANNEL_NAME,
  ThemeStoreProvider
} from '~/stores/theme.store'

type ThemeProviderProps = {
  children: React.ReactNode
  initialTheme: Theme
}

export const ThemeProvider = ({
  children,
  initialTheme
}: ThemeProviderProps) => {
  const themeStore = useCreateStore(
    { theme: initialTheme, isForced: false },
    createThemeActions
  )

  useBroadcastChannel(THEME_CHANNEL_NAME, (data) => {
    if (matchIsTheme(data)) {
      themeStore.actions.syncTheme(data)
    }
  })

  return <ThemeStoreProvider value={themeStore}>{children}</ThemeStoreProvider>
}
