import React from 'react'
import { Check, ExternalLink, Eye, Trash, X } from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { AlertDialogContent } from '~/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLinkItem,
  DropdownMenuSeparator
} from '~/components/ui/dropdown-menu'
import { Textarea } from '~/components/ui/textarea'
import {
  MemeProposalStatus,
  MemeProposalUrlType
} from '~/db/generated/prisma/enums'
import { useActiveDialog } from '~/hooks/use-active-dialog'
import { captureWithFeature } from '~/lib/sentry'
import { toastPromise } from '~/lib/toast'
import {
  countAdminPendingProposalsQueryOpts,
  listAdminProposalsQueryOpts
} from '~/queries/admin/proposal'
import { ConfirmAlertDialog } from '~/routes/admin/-components/confirm-alert-dialog'
import { RowActionsTrigger } from '~/routes/admin/-components/row-actions-trigger'
import { createMemeFromTweet } from '~/server/admin/import/import.functions'
import {
  type AdminProposal,
  deleteProposal,
  updateProposalStatus
} from '~/server/admin/proposal/proposal.functions'

type DialogType = 'reject' | 'delete' | 'approve-tweet'

type ProposalActionsCellProps = {
  proposal: AdminProposal
}

const handleMutationError = (error: Error) => {
  captureWithFeature(error, 'admin-submission')
}

export const ProposalActionsCell = ({ proposal }: ProposalActionsCellProps) => {
  const [adminNote, setAdminNote] = React.useState('')
  const { openDialog, closeDialog, getDialogProps } =
    useActiveDialog<DialogType>({
      onClose: () => {
        setAdminNote('')
      }
    })
  const router = useRouter()
  const queryClient = useQueryClient()

  const handleMutationSuccess = () => {
    closeDialog()

    return Promise.all([
      queryClient.invalidateQueries({
        queryKey: listAdminProposalsQueryOpts.all
      }),
      queryClient.invalidateQueries({
        queryKey: countAdminPendingProposalsQueryOpts.all
      })
    ])
  }

  const rejectMutation = useMutation({
    mutationFn: async () => {
      const trimmedAdminNote = adminNote.trim()
      return toastPromise(
        updateProposalStatus({
          data: {
            proposalId: proposal.id,
            status: MemeProposalStatus.REJECTED,
            adminNote: trimmedAdminNote === '' ? undefined : trimmedAdminNote
          }
        }),
        { loading: 'Rejet en cours...', success: 'Proposition rejetée' }
      )
    },
    onSuccess: handleMutationSuccess,
    onError: handleMutationError
  })

  const approveTweetMutation = useMutation({
    mutationFn: async () => {
      const result = await toastPromise(
        createMemeFromTweet({ data: proposal.url }),
        {
          loading: 'Création du mème depuis Twitter...',
          success: ({ isAlreadyImported }) => {
            return isAlreadyImported
              ? 'Déjà dans la librairie, proposition reliée à son Meme'
              : 'Mème créé avec succès'
          }
        }
      )

      await updateProposalStatus({
        data: {
          proposalId: proposal.id,
          status: MemeProposalStatus.APPROVED,
          memeId: result.id
        }
      })

      return result
    },
    onSuccess: (result) => {
      void router.navigate({
        to: '/admin/library/$memeId',
        params: { memeId: result.id }
      })

      return handleMutationSuccess()
    },
    onError: handleMutationError
  })

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return toastPromise(deleteProposal({ data: proposal.id }), {
        loading: 'Suppression en cours...',
        success: 'Proposition supprimée'
      })
    },
    onSuccess: handleMutationSuccess,
    onError: handleMutationError
  })

  const isPending = proposal.status === MemeProposalStatus.PENDING
  const isApproved = proposal.status === MemeProposalStatus.APPROVED
  const isTweet = proposal.urlType === MemeProposalUrlType.TWEET

  return (
    <>
      <DropdownMenu>
        <RowActionsTrigger />
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuLinkItem
            href={proposal.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Ouvrir le lien
          </DropdownMenuLinkItem>
          {isApproved && proposal.memeId !== null ? (
            <DropdownMenuLinkItem
              render={
                <Link
                  to="/admin/library/$memeId"
                  params={{ memeId: proposal.memeId }}
                />
              }
            >
              <Eye className="size-4" aria-hidden="true" />
              Voir le mème
            </DropdownMenuLinkItem>
          ) : null}
          {isPending ? (
            <>
              <DropdownMenuSeparator />
              {isTweet ? (
                <DropdownMenuItem
                  onClick={() => {
                    openDialog('approve-tweet')
                  }}
                  {...AlertDialogContent.intent}
                >
                  <Check className="size-4" aria-hidden="true" />
                  Approuver (Twitter)
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                onClick={() => {
                  openDialog('reject')
                }}
                {...AlertDialogContent.intent}
              >
                <X className="size-4" aria-hidden="true" />
                Rejeter
              </DropdownMenuItem>
            </>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              openDialog('delete')
            }}
            {...AlertDialogContent.intent}
          >
            <Trash className="size-4" aria-hidden="true" />
            Supprimer
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmAlertDialog
        {...getDialogProps('reject')}
        title={`Rejeter « ${proposal.title} »`}
        description="Note optionnelle (non visible par l'utilisateur pour l'instant)."
        actionLabel="Rejeter"
        onConfirm={() => {
          rejectMutation.mutate()
        }}
      >
        <Textarea
          value={adminNote}
          onChange={(event) => {
            setAdminNote(event.target.value)
          }}
          placeholder="Raison du rejet (optionnel)..."
          rows={3}
          maxLength={500}
        />
      </ConfirmAlertDialog>
      <ConfirmAlertDialog
        {...getDialogProps('approve-tweet')}
        title={`Approuver « ${proposal.title} »`}
        description="Le mème sera créé automatiquement depuis le tweet. Vous serez redirigé vers la page d'édition du mème."
        actionLabel="Créer le mème"
        onConfirm={() => {
          approveTweetMutation.mutate()
        }}
      />
      <ConfirmAlertDialog
        {...getDialogProps('delete')}
        title={`Supprimer « ${proposal.title} »`}
        description="Cette action est irréversible. La proposition sera définitivement supprimée."
        actionLabel="Supprimer"
        onConfirm={() => {
          deleteMutation.mutate()
        }}
      />
    </>
  )
}
