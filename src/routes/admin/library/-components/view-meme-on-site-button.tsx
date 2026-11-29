import React from 'react'
import { ExternalLink } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { Button } from '~/components/ui/button'
import { buttonVariants } from '~/components/ui/button-variants'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import { LoadingButton } from '~/components/ui/loading-button'
import { MEME_STORED_FILES } from '~/constants/bunny'
import type { MemeFullData } from '~/constants/meme'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { MemePublishTimeline } from './meme-publish-timeline'
import { FileBadge } from './meme-status-card'
import type { MemePublisher } from './use-meme-publisher'

type ViewMemeOnSiteButtonProps = {
  meme: MemeFullData
  publisher: MemePublisher
}

const ViewOnSiteLabel = () => {
  return (
    <>
      <ExternalLink data-icon="inline-start" aria-hidden />
      Voir sur le site
    </>
  )
}

type SiteLinkButtonProps = {
  memeId: MemeFullData['id']
}

const SiteLinkButton = ({ memeId }: SiteLinkButtonProps) => {
  return (
    <Link
      to="/memes/$memeId"
      params={{ memeId }}
      className={buttonVariants({ variant: 'outline', size: 'sm' })}
    >
      <ViewOnSiteLabel />
    </Link>
  )
}

export const ViewMemeOnSiteButton = ({
  meme,
  publisher
}: ViewMemeOnSiteButtonProps) => {
  const [isDialogOpen, setIsDialogOpen] = React.useState(false)
  const { run, isRunning, missingFiles, regenerate } = publisher
  const hasAllFiles = missingFiles?.length === 0

  const handleGenerate = () => {
    regenerate()
  }

  if (meme.status === MemeStatus.PUBLISHED) {
    return <SiteLinkButton memeId={meme.id} />
  }

  if (meme.status !== MemeStatus.PENDING) {
    return (
      <Button type="button" variant="outline" size="sm" disabled>
        <ViewOnSiteLabel />
      </Button>
    )
  }

  return (
    <>
      {hasAllFiles ? (
        <SiteLinkButton memeId={meme.id} />
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setIsDialogOpen(true)
          }}
        >
          <ViewOnSiteLabel />
        </Button>
      )}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Génère les fichiers du Meme</DialogTitle>
            <DialogDescription>
              L’aperçu sur le site sert à télécharger et partager le Meme avant
              sa publication. Il lui faut le MP4 watermarké, le MP3 et la
              première frame.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            {MEME_STORED_FILES.map((file) => {
              return (
                <FileBadge key={file} file={file} missingFiles={missingFiles} />
              )
            })}
          </div>
          {run?.kind === 'regenerate' ? (
            <MemePublishTimeline
              key={run.id}
              run={run}
              meme={meme}
              onRetry={handleGenerate}
            />
          ) : null}
          <DialogFooter>
            {hasAllFiles ? (
              <SiteLinkButton memeId={meme.id} />
            ) : (
              <LoadingButton
                type="button"
                isLoading={isRunning}
                loadingText="Génération..."
                disabled={!missingFiles}
                onClick={handleGenerate}
              >
                Générer les fichiers
              </LoadingButton>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
