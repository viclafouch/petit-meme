import React from 'react'

export const lazyComponent = <TProps extends object>(
  loadComponent: () => Promise<React.ComponentType<TProps>>
) => {
  let loading: React.ReactPromise<React.ComponentType<TProps>> | null = null

  const trackSettlement = async (
    promise: Promise<React.ComponentType<TProps>>
  ) => {
    try {
      const value = await promise
      loading = Object.assign(promise, { status: 'fulfilled' as const, value })
    } catch (error) {
      loading = Object.assign(promise, {
        status: 'rejected' as const,
        reason: error
      })
    }
  }

  const load = () => {
    if (loading === null) {
      const promise = loadComponent()
      loading = promise
      void trackSettlement(promise)
    }

    return loading
  }

  const preload = () => {
    if (loading?.status === 'rejected') {
      loading = null
    }

    return load()
  }

  type LazyComponentProps = TProps

  const LazyComponent = (props: LazyComponentProps) => {
    const Component = React.use(load())

    return <Component {...props} />
  }

  return Object.assign(LazyComponent, { preload })
}
