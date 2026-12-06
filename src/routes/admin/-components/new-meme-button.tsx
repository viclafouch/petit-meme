import React from 'react'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '~/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs'
import { invalidateAdminMemesOverview } from '~/queries/admin/meme'
import { FileForm } from '~/routes/admin/-components/file-form'
import { FormDialog } from '~/routes/admin/-components/form-dialog'
import { TwitterForm } from '~/routes/admin/-components/twitter-form'
import type { ImportedMeme } from '~/server/admin/import/import.functions'

type NewMemeButtonProps = Partial<React.ComponentProps<typeof Button>>

export const NewMemeButton = ({ ...restButtonProps }: NewMemeButtonProps) => {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = React.useState(false)

  const handleImported = async ({ id, isAlreadyImported }: ImportedMeme) => {
    await invalidateAdminMemesOverview(queryClient)
    await navigate({ to: '/admin/library/$memeId', params: { memeId: id } })
    setIsOpen(false)

    if (isAlreadyImported) {
      toast.info('Ce tweet est déjà dans la librairie', {
        description: 'Voici son Meme.'
      })
    }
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
          <TabsTrigger value="file">Fichier</TabsTrigger>
        </TabsList>
        <TabsContent value="tweet">
          <TwitterForm onImported={handleImported} />
        </TabsContent>
        <TabsContent value="file">
          <FileForm onImported={handleImported} />
        </TabsContent>
      </Tabs>
    </FormDialog>
  )
}
