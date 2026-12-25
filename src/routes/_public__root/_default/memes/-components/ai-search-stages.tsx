import { CheckIcon } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import * as motion from 'motion/react-m'
import { LoadingSpinner } from '~/components/ui/spinner'
import { AI_SEARCH_STAGE_KEYS } from '~/constants/ai-search'
import { EASE_OUT } from '~/constants/motion'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type StageKey = (typeof AI_SEARCH_STAGE_KEYS)[number]

const STAGE_LABELS = {
  context: () => {
    return m.ai_search_stage_context()
  },
  keywords: () => {
    return m.ai_search_stage_keywords()
  },
  search: () => {
    return m.ai_search_stage_search()
  }
} as const satisfies Record<StageKey, () => string>

type AiSearchStagesProps = {
  activeStageIndex: number
}

export const AiSearchStages = ({ activeStageIndex }: AiSearchStagesProps) => {
  return (
    <div aria-hidden="true" className="flex flex-col items-center gap-y-3">
      {AI_SEARCH_STAGE_KEYS.map((stageKey, index) => {
        return (
          <StageItem
            key={stageKey}
            stageKey={stageKey}
            isReached={index <= activeStageIndex}
            isCompleted={index < activeStageIndex}
          />
        )
      })}
    </div>
  )
}

type StageItemProps = {
  stageKey: StageKey
  isReached: boolean
  isCompleted: boolean
}

const StageItem = ({ stageKey, isReached, isCompleted }: StageItemProps) => {
  return (
    <motion.div
      initial={false}
      animate={isReached ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
      transition={{ duration: 0.4, ease: EASE_OUT }}
      className={cn('flex items-center gap-2.5', !isReached && 'invisible')}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isCompleted ? (
          <motion.div
            key="check"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 20 }}
          >
            <CheckIcon className="text-amber-500 size-4" strokeWidth={3} />
          </motion.div>
        ) : (
          <motion.div
            key="spinner"
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <LoadingSpinner className="text-amber-500 size-4" />
          </motion.div>
        )}
      </AnimatePresence>
      <span
        className="text-muted-foreground text-sm transition-colors duration-300 data-[completed=true]:text-foreground"
        data-completed={isCompleted ? 'true' : undefined}
      >
        {STAGE_LABELS[stageKey]()}
      </span>
    </motion.div>
  )
}
