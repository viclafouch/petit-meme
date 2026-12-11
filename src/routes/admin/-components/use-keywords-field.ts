import React from 'react'
import { removeDuplicates } from '~/helpers/array'
import { matchIsImeComposing } from '~/helpers/keyboard'
import { parseKeywordsInput } from '~/helpers/keywords'
import type { Locale } from '~/paraglide/runtime'

type KeywordsUpdater = (prev: string[]) => string[]

type UseKeywordsFieldParams = {
  setKeywordsValue: (updater: KeywordsUpdater) => void
}

export function useKeywordsField({ setKeywordsValue }: UseKeywordsFieldParams) {
  const [keywordValue, setKeywordValue] = React.useState('')

  const handleAddKeyword = () => {
    if (keywordValue.trim() !== '') {
      setKeywordsValue((prevState) => {
        return removeDuplicates([
          ...prevState,
          ...parseKeywordsInput(keywordValue)
        ])
      })
    }

    setKeywordValue('')
  }

  const handleKeywordKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key !== 'Enter') {
      return
    }

    event.preventDefault()
    event.stopPropagation()

    if (!matchIsImeComposing(event)) {
      handleAddKeyword()
    }
  }

  const handleRemoveKeyword = (keywordIndex: number) => {
    setKeywordsValue((prevState) => {
      return prevState.filter((_, index) => {
        return index !== keywordIndex
      })
    })
  }

  return {
    keywordValue,
    setKeywordValue,
    handleAddKeyword,
    handleKeywordKeyDown,
    handleRemoveKeyword
  }
}

export const useLocaleKeywordsFields = (
  setLocaleKeywords: (locale: Locale, updater: KeywordsUpdater) => void
) => {
  const frKeywordsField = useKeywordsField({
    setKeywordsValue: (updater) => {
      setLocaleKeywords('fr', updater)
    }
  })

  const enKeywordsField = useKeywordsField({
    setKeywordsValue: (updater) => {
      setLocaleKeywords('en', updater)
    }
  })

  return {
    fr: frKeywordsField,
    en: enKeywordsField
  } satisfies Record<Locale, ReturnType<typeof useKeywordsField>>
}
