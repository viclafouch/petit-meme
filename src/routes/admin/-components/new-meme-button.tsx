import React from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '~/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'
import { MemeStatus } from '~/db/generated/prisma/enums'
import { invalidateAdminMemesOverview } from '~/queries/admin/meme'
import { FormDialog } from '~/routes/admin/-components/form-dialog'
import {
  fileFormIntent,
  LazyFileForm
} from '~/routes/admin/-components/lazy-file-form'
import { TweetImportForm } from '~/routes/admin/-components/tweet-import-form'

type NewMemeButtonProps = Partial<React.ComponentProps<typeof Button>>

export const NewMemeButton = ({ ...restButtonProps }: NewMemeButtonProps) => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = React.useState(false)

  const handleImported = async (memeIds: string[]) => {
    await invalidateAdminMemesOverview(queryClient)

    const [memeId] = memeIds

    if (memeId !== undefined && memeIds.length === 1) {
      await navigate({ to: '/admin/library/$memeId', params: { memeId } })
    } else {
      await navigate({
        to: '/admin/library',
        search: { status: MemeStatus.PENDING }
      })
      toast.success(`${memeIds.length} Memes importés`, {
        description: 'AI Assist remplit leurs fiches dès que Bunny a fini.'
      })
    }

    setIsOpen(false)
  }

  return (
    <FormDialog
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      trigger={<Button {...restButtonProps} />}
      title="Importer un Meme"
      description="Depuis un tweet ou un fichier. Tu le publies ensuite depuis sa page."
    >
      <Tabs defaultValue="tweet" className="w-full gap-4">
        <TabsList className="w-full">
          <TabsTrigger value="tweet">Lien X</TabsTrigger>
          <TabsTrigger value="file" {...fileFormIntent}>
            Fichier
          </TabsTrigger>
        </TabsList>
        <TabsContent value="tweet">
          <TweetImportForm onImported={handleImported} />
        </TabsContent>
        <TabsContent value="file">
          <React.Suspense fallback={null}>
            <LazyFileForm onImported={handleImported} />
          </React.Suspense>
        </TabsContent>
      </Tabs>
    </FormDialog>
  )
}
