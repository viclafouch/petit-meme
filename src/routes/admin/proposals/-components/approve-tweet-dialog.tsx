import { toast } from 'sonner'
import { useNavigate } from '@tanstack/react-router'
import { MemeProposalStatus } from '~/db/generated/prisma/enums'
import { DialogCancelButton } from '~/routes/admin/-components/dialog-cancel-button'
import { FormDialog } from '~/routes/admin/-components/form-dialog'
import { TweetImportPicker } from '~/routes/admin/-components/tweet-import-picker'
import { TweetLinkForm } from '~/routes/admin/-components/tweet-link-form'
import type { TweetLookup } from '~/routes/admin/-components/use-tweet-lookup'
import {
  type AdminProposal,
  updateProposalStatus
} from '~/server/admin/proposal/proposal.functions'

type ApproveTweetDialogProps = {
  proposal: AdminProposal
  lookup: TweetLookup
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  onApproved: () => Promise<void>
}

export const ApproveTweetDialog = ({
  proposal,
  lookup,
  isOpen,
  onOpenChange,
  onApproved
}: ApproveTweetDialogProps) => {
  const navigate = useNavigate()

  const handleImported = async ([memeId]: string[]) => {
    if (memeId === undefined) {
      return
    }

    await updateProposalStatus({
      data: {
        proposalId: proposal.id,
        status: MemeProposalStatus.APPROVED,
        memeId
      }
    })
    toast.success('Proposition approuvée')
    await onApproved()
    await navigate({ to: '/admin/library/$memeId', params: { memeId } })
  }

  return (
    <FormDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={`Approuver « ${proposal.title} »`}
      description="La proposition est reliée à la première vidéo choisie, et sa page s’ouvre."
    >
      {lookup.tweet === null ? (
        <TweetLinkForm
          lookup={lookup}
          defaultUrl={proposal.url}
          cancelAction={<DialogCancelButton />}
        />
      ) : (
        <TweetImportPicker
          tweet={lookup.tweet}
          setTweet={lookup.setTweet}
          areImportedSelectable
          cancelAction={<DialogCancelButton />}
          onImported={handleImported}
        />
      )}
    </FormDialog>
  )
}
