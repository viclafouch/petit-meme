import React from 'react'

const makeOutsideInert = (element: HTMLElement, keepInteractive: string) => {
  const madeInert: Element[] = []
  let node = element

  while (node.parentElement !== null && node !== document.body) {
    const parent: HTMLElement = node.parentElement

    for (const sibling of parent.children) {
      if (
        sibling !== node &&
        !sibling.hasAttribute('inert') &&
        !sibling.matches(keepInteractive)
      ) {
        sibling.setAttribute('inert', '')
        madeInert.push(sibling)
      }
    }

    node = parent
  }

  return () => {
    for (const inertElement of madeInert) {
      inertElement.removeAttribute('inert')
    }
  }
}

type UseInertOutsideParams = {
  keepInteractive: string
}

export const useInertOutside = (
  element: HTMLElement | null,
  { keepInteractive }: UseInertOutsideParams
) => {
  React.useEffect(() => {
    if (element === null) {
      return () => {}
    }

    return makeOutsideInert(element, keepInteractive)
  }, [element, keepInteractive])
}
