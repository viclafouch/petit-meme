import React from 'react'
import { ArrowRight, ChevronRight, Clapperboard } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { BookmarkStar } from '~/components/bookmark/bookmark-star'
import { useBookmark } from '~/components/bookmark/use-bookmark'
import { LazyMemeExportDrawerBody } from '~/components/meme/lazy-meme-export-panel-body'
import {
  MEME_EXPORT_MODE_DISPLAY,
  SHEET_BODY_CLASS_NAME,
  SHEET_GROUP_CLASS_NAME,
  SHEET_HEADER_CLASS_NAME,
  SHEET_ROW_CLASS_NAME,
  SHEET_TITLE_CLASS_NAME
} from '~/components/meme/meme-sheet'
import { useCloseWhenDialogOpens } from '~/components/meme/use-close-when-dialog-opens'
import { useIsPremium } from '~/components/premium/use-is-premium'
import { studioSheetIntent } from '~/components/studio/lazy-studio-sheet'
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger
} from '~/components/ui/drawer'
import type { MemeDerivedFormat } from '~/constants/bunny'
import type { MemeExportMode, MemeWithVideo } from '~/constants/meme'
import { preloadOnIntent } from '~/helpers/preload-on-intent'
import { matchIsFormatLocked } from '~/helpers/premium'
import { useActionAfterClose } from '~/hooks/use-action-after-close'
import { warmExportCheckOnOpen } from '~/lib/export-check'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type MemeActionsSheetProps = {
  meme: MemeWithVideo
  render: React.ReactElement
  children: React.ReactNode
  onStudioOpen: () => void
  onExport: (mode: MemeExportMode, format: MemeDerivedFormat) => void
  queryID?: string
  authenticatedUserToken?: string
}

export const MemeActionsSheet = ({
  meme,
  render,
  children,
  onStudioOpen,
  onExport,
  queryID,
  authenticatedUserToken
}: MemeActionsSheetProps) => {
  const [isOpen, setIsOpen] = React.useState(false)
  const isPremium = useIsPremium()

  useCloseWhenDialogOpens(() => {
    setIsOpen(false)
  })
  const { runAfterClose, handleOpenChangeComplete } = useActionAfterClose()
  const bookmark = useBookmark({
    memeId: meme.id,
    queryID,
    authenticatedUserToken
  })

  return (
    <Drawer
      open={isOpen}
      onOpenChange={setIsOpen}
      showSwipeHandle
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      <DrawerTrigger render={render}>{children}</DrawerTrigger>
      <DrawerContent>
        <DrawerHeader className={SHEET_HEADER_CLASS_NAME}>
          <DrawerTitle className={cn(SHEET_TITLE_CLASS_NAME, 'line-clamp-2')}>
            {meme.title}
          </DrawerTitle>
        </DrawerHeader>
        <div className={SHEET_BODY_CLASS_NAME}>
          <div className={SHEET_GROUP_CLASS_NAME}>
            {(['share', 'download'] as const).map((mode) => {
              const { icon: ModeIcon, label } = MEME_EXPORT_MODE_DISPLAY[mode]

              return (
                <Drawer
                  key={mode}
                  showSwipeHandle
                  onOpenChange={warmExportCheckOnOpen}
                >
                  <DrawerTrigger
                    className={SHEET_ROW_CLASS_NAME}
                    {...preloadOnIntent(LazyMemeExportDrawerBody.preload)}
                  >
                    <ModeIcon />
                    {label()}
                    <ChevronRight className="ml-auto text-muted-foreground" />
                  </DrawerTrigger>
                  <DrawerContent>
                    <LazyMemeExportDrawerBody
                      mode={mode}
                      meme={meme}
                      isPending={false}
                      onSelectFormat={(format) => {
                        if (!isOpen) {
                          return
                        }

                        if (matchIsFormatLocked(format, isPremium)) {
                          runAfterClose(() => {
                            onExport(mode, format)
                          })
                        } else {
                          onExport(mode, format)
                        }

                        setIsOpen(false)
                      }}
                      onDone={() => {
                        setIsOpen(false)
                      }}
                    />
                  </DrawerContent>
                </Drawer>
              )
            })}
          </div>
          <div className={SHEET_GROUP_CLASS_NAME}>
            <button
              type="button"
              className={SHEET_ROW_CLASS_NAME}
              onClick={() => {
                if (bookmark.isSignedIn) {
                  bookmark.toggle()

                  return
                }

                runAfterClose(bookmark.toggle)
                setIsOpen(false)
              }}
              {...bookmark.toggleIntent}
            >
              <BookmarkStar
                isActive={bookmark.isBookmarked}
                className="size-5 [&_svg]:size-5"
              />
              {bookmark.label}
            </button>
            <DrawerClose
              className={SHEET_ROW_CLASS_NAME}
              onClick={() => {
                runAfterClose(onStudioOpen)
              }}
              {...studioSheetIntent}
            >
              <Clapperboard />
              {m.meme_open_studio()}
            </DrawerClose>
            <Link
              to="/memes/$memeId"
              params={{ memeId: meme.id }}
              className={SHEET_ROW_CLASS_NAME}
              onClick={() => {
                setIsOpen(false)
              }}
            >
              <ArrowRight />
              {m.meme_details()}
            </Link>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  )
}
