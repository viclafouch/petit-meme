import React from 'react'
import { preinit } from 'react-dom'
import { SparklesIcon } from 'lucide-react'
import { AnimatePresence, type TargetAndTransition } from 'motion/react'
import * as motion from 'motion/react-m'
import { toast } from 'sonner'
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  type Mutation
} from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import { useAppForm } from '~/components/form/use-app-form'
import memeCardCss from '~/components/meme/meme-card.css?url'
import { MemesList } from '~/components/meme/memes-list'
import { Button } from '~/components/ui/button'
import { Separator } from '~/components/ui/separator'
import { Textarea } from '~/components/ui/textarea'
import {
  AI_SEARCH_PROMPT_STORAGE_KEY,
  MAX_PROMPT_LENGTH
} from '~/constants/ai-search'
import { getAppErrorCode } from '~/constants/error'
import { EASE_OUT } from '~/constants/motion'
import { buildReachedCapState } from '~/helpers/cap'
import { getErrorMessage } from '~/helpers/error'
import { snoozePremiumReminder } from '~/lib/premium-reminder'
import { captureWithFeature } from '~/lib/sentry'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'
import { getAiSearchQuotaQueryOpts } from '~/queries/ai-search'
import {
  PageContainer,
  PageDescription,
  PageHeader,
  PageHeading
} from '~/routes/_public__root/-components/page-headers'
import { AiSearchStages } from '~/routes/_public__root/_default/memes/-components/ai-search-stages'
import { useActiveAiSearchStage } from '~/routes/_public__root/_default/memes/-components/use-active-ai-search-stage'
import { searchMemesWithAi } from '~/server/ai-search/ai-search.functions'
import {
  dialogIntent,
  resolveGateDialog,
  useDialogStore
} from '~/stores/dialog.store'

type AiSearchResult = Awaited<ReturnType<typeof searchMemesWithAi>>

type AiSearchVariables = { prompt: string }

const AI_SEARCH_MUTATION_KEY = ['ai-search'] as const

const FADE_OUT = {
  opacity: 0,
  transition: { duration: 0.15 }
} as const satisfies TargetAndTransition

const insertStylesheetOfResults = () => {
  preinit(memeCardCss, { as: 'style', precedence: 'default' })
}

const getResultSummary = (result: AiSearchResult) => {
  return result.memes.length === 0
    ? m.ai_search_no_results()
    : m.ai_search_result_count({ count: result.memes.length })
}

export const AiSearchPage = () => {
  const dialogStore = useDialogStore()
  const { user } = useRouteContext({ from: '__root__' })
  const queryClient = useQueryClient()

  const quotaQueryOpts = getAiSearchQuotaQueryOpts()
  const quotaQuery = useQuery({
    ...quotaQueryOpts,
    enabled: Boolean(user)
  })

  const searchMutation = useMutation({
    mutationKey: AI_SEARCH_MUTATION_KEY,
    mutationFn: (data: AiSearchVariables) => {
      return searchMemesWithAi({ data })
    },
    onMutate: insertStylesheetOfResults,
    onSuccess: (result) => {
      queryClient.setQueryData(quotaQueryOpts.queryKey, result.quota)
    },
    onError: (error) => {
      const errorCode = getAppErrorCode(error)

      if (errorCode === 'AI_SEARCH_QUOTA_EXCEEDED') {
        queryClient.setQueryData(
          quotaQueryOpts.queryKey,
          buildReachedCapState('aiSearch')
        )
        snoozePremiumReminder()
        dialogStore.actions.showDialog('ai-search-upsell')

        return
      }

      if (errorCode === 'UNAUTHORIZED') {
        dialogStore.actions.showDialog('auth')

        return
      }

      if (errorCode === 'RATE_LIMITED') {
        toast.error(m.ai_search_error_rate_limit())

        return
      }

      if (errorCode !== undefined) {
        toast.error(getErrorMessage(error))

        return
      }

      captureWithFeature(error, 'ai-search')
      toast.error(m.ai_search_error_generic())
    }
  })

  const latestSearch = useMutationState({
    filters: { mutationKey: AI_SEARCH_MUTATION_KEY, status: 'success' },
    select: (mutation: Mutation<AiSearchResult, Error, AiSearchVariables>) => {
      return mutation.state
    }
  }).at(-1)

  const activeStageIndex = useActiveAiSearchStage(searchMutation.isPending)
  const hasSearched = !searchMutation.isIdle || latestSearch !== undefined

  const blockingDialog = resolveGateDialog({
    isSignedIn: Boolean(user),
    isCapReached: quotaQuery.data?.isReached === true,
    upsellDialog: 'ai-search-upsell'
  })

  const form = useAppForm({
    defaultValues: { prompt: latestSearch?.variables?.prompt ?? '' },
    onSubmit: ({ value }) => {
      const trimmed = value.prompt.trim()

      if (trimmed.length === 0) {
        return
      }

      if (blockingDialog === 'auth') {
        sessionStorage.setItem(AI_SEARCH_PROMPT_STORAGE_KEY, trimmed)
        dialogStore.actions.showDialog('auth')

        return
      }

      if (blockingDialog === 'ai-search-upsell') {
        snoozePremiumReminder()
        dialogStore.actions.showDialog('ai-search-upsell')

        return
      }

      searchMutation.mutate({ prompt: trimmed })
    }
  })

  React.useEffect(() => {
    const handedOverPrompt = sessionStorage.getItem(
      AI_SEARCH_PROMPT_STORAGE_KEY
    )

    if (handedOverPrompt) {
      sessionStorage.removeItem(AI_SEARCH_PROMPT_STORAGE_KEY)
      form.setFieldValue('prompt', handedOverPrompt)
    }
  }, [form])

  return (
    <PageContainer as="main">
      <PageHeader>
        <PageHeading>{m.ai_search_title()}</PageHeading>
        <PageDescription>{m.ai_search_description()}</PageDescription>
      </PageHeader>
      <section className="flex flex-col gap-y-8">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
          {...dialogIntent(blockingDialog)}
          className="mx-auto flex w-full max-w-2xl flex-col gap-y-2"
        >
          <form.Field
            name="prompt"
            children={(field) => {
              return (
                <div className="relative">
                  <Textarea
                    name={field.name}
                    value={field.state.value}
                    onChange={(event) => {
                      field.handleChange(event.target.value)
                    }}
                    onBlur={field.handleBlur}
                    placeholder={m.ai_search_placeholder()}
                    maxLength={MAX_PROMPT_LENGTH}
                    className="min-h-28 resize-y text-base supports-[field-sizing:content]:resize-none"
                    aria-label={m.ai_search_title()}
                  />
                  <span
                    className="text-muted-foreground pointer-events-none absolute right-3 bottom-3 text-xs"
                    aria-hidden="true"
                  >
                    {field.state.value.length}/{MAX_PROMPT_LENGTH}
                  </span>
                </div>
              )
            }}
          />
          <div className="flex items-start justify-between">
            <div>
              {quotaQuery.data && !quotaQuery.data.isPremium ? (
                <RemainingSearches
                  remainingSearches={quotaQuery.data.remaining}
                />
              ) : null}
            </div>
            <Button
              type="submit"
              size="lg"
              disabled={
                searchMutation.isPending ||
                (Boolean(user) && quotaQuery.isPending)
              }
              aria-busy={searchMutation.isPending}
            >
              <SparklesIcon aria-hidden="true" />
              {m.ai_search_submit()}
            </Button>
          </div>
        </form>
        <section
          aria-label={m.ai_search_title()}
          className={cn(
            'grid grid-cols-1 content-start *:col-start-1 *:row-start-1',
            hasSearched && 'min-h-svh'
          )}
        >
          <output className="sr-only">
            {activeStageIndex === null ? null : m.ai_search_analyzing()}
            {searchMutation.data ? getResultSummary(searchMutation.data) : null}
          </output>
          <AnimatePresence initial={false}>
            {activeStageIndex === null ? null : (
              <motion.div
                key="stages"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={FADE_OUT}
                transition={{ duration: 0.3 }}
              >
                <AiSearchStages activeStageIndex={activeStageIndex} />
              </motion.div>
            )}
            {activeStageIndex === null && latestSearch?.data ? (
              <AiSearchResultsAnimated
                key={latestSearch.submittedAt}
                result={latestSearch.data}
              />
            ) : null}
          </AnimatePresence>
        </section>
      </section>
    </PageContainer>
  )
}

type RemainingSearchesProps = {
  remainingSearches: number
}

const RemainingSearches = ({ remainingSearches }: RemainingSearchesProps) => {
  return (
    <output className="block text-muted-foreground text-sm">
      {m.ai_search_remaining_searches({ count: remainingSearches })}
    </output>
  )
}

type AiSearchResultsProps = {
  result: AiSearchResult
}

type AiSearchResultsAnimatedProps = AiSearchResultsProps

const AiSearchResultsAnimated = ({ result }: AiSearchResultsAnimatedProps) => {
  const resultsRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    resultsRef.current?.focus({ preventScroll: true })
  }, [])

  return (
    <motion.div
      ref={resultsRef}
      tabIndex={-1}
      className="outline-none"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={FADE_OUT}
      transition={{ duration: 0.24, ease: EASE_OUT }}
    >
      <AiSearchResults result={result} />
    </motion.div>
  )
}

const AiSearchResults = ({ result }: AiSearchResultsProps) => {
  if (result.memes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed p-12">
        <p className="text-muted-foreground text-center text-sm">
          {getResultSummary(result)}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-y-8">
      <div className="flex flex-col gap-y-4">
        <Separator />
        <p className="text-muted-foreground text-sm">
          {getResultSummary(result)}
        </p>
      </div>
      <MemesList memes={result.memes} queryID={result.queryID} titleTag="h2" />
    </div>
  )
}
