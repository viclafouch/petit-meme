import React from 'react'
import { toInstallGuideMethod } from '~/components/install/install-guide'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import {
  getInstallMethod,
  getServerInstallMethod,
  type InstallSurface,
  promptNativeInstall,
  subscribeToInstallMethod,
  trackInstallClicked,
  trackInstallPromptAnswered
} from '~/lib/install-app'
import { preloadDialog, useDialogStore } from '~/stores/dialog.store'

export const useInstallMethod = () => {
  return React.useSyncExternalStore(
    subscribeToInstallMethod,
    getInstallMethod,
    getServerInstallMethod
  )
}

export const useInstallApp = () => {
  const dialogStore = useDialogStore()
  const method = useInstallMethod()
  const isInstallable = method !== null && method !== 'installed'

  const install = async (surface: InstallSurface) => {
    if (!isInstallable) {
      return
    }

    trackInstallClicked({ surface, method })

    if (method === 'native') {
      const outcome = await promptNativeInstall()

      if (outcome !== 'unavailable') {
        trackInstallPromptAnswered({ surface, outcome })

        return
      }
    }

    dialogStore.actions.showDialog('install-app', {
      method: toInstallGuideMethod(method)
    })
  }

  const preloadGuide = async () => {
    if (isInstallable) {
      await preloadDialog('install-app')
    }
  }

  return {
    method,
    install,
    preloadGuide,
    installIntent: preloadOnIntent(preloadGuide)
  }
}
