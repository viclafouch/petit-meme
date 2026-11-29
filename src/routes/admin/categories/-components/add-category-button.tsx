import React from 'react'
import { Button } from '~/components/ui/button'
import { FormDialog } from '~/routes/admin/-components/form-dialog'
import { CategoryForm } from '~/routes/admin/categories/-components/category-form'

type AddCategoryButtonProps = Partial<React.ComponentProps<typeof Button>>

export const AddCategoryButton = ({
  ...restButtonProps
}: AddCategoryButtonProps) => {
  const [isOpen, setIsOpen] = React.useState(false)

  return (
    <FormDialog
      isOpen={isOpen}
      onOpenChange={setIsOpen}
      trigger={<Button {...restButtonProps} />}
      title="Ajouter une catégorie"
      description="Renseigner le titre, slug et mots-clés de la catégorie"
      isDescriptionHidden
    >
      <CategoryForm
        type="add"
        onSuccess={() => {
          setIsOpen(false)
        }}
      />
    </FormDialog>
  )
}
