import React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertDialogContent } from '~/components/ui/alert-dialog'
import { DialogContent } from '~/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem
} from '~/components/ui/dropdown-menu'
import { captureWithFeature } from '~/lib/sentry'
import { toastPromise } from '~/lib/toast'
import { invalidateCategories } from '~/queries/admin/category'
import { ConfirmAlertDialog } from '~/routes/admin/-components/confirm-alert-dialog'
import { FormDialog } from '~/routes/admin/-components/form-dialog'
import { RowActionsTrigger } from '~/routes/admin/-components/row-actions-trigger'
import { CategoryForm } from '~/routes/admin/categories/-components/category-form'
import { deleteCategory } from '~/server/admin/category/category.functions'
import type { CategoryListItem } from '~/server/category/category.server'

type CategoryDropdownProps = {
  category: CategoryListItem
}

export const CategoryDropdown = ({ category }: CategoryDropdownProps) => {
  const queryClient = useQueryClient()
  const [isEditDialogOpen, setIsEditDialogOpen] = React.useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false)

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return toastPromise(deleteCategory({ data: category.id }), {
        loading: 'Suppression en cours...',
        success: 'Catégorie supprimée'
      })
    },
    onSuccess: () => {
      setIsDeleteDialogOpen(false)

      return invalidateCategories(queryClient)
    },
    onError: (error) => {
      captureWithFeature(error, 'admin-category-delete')
    }
  })

  return (
    <>
      <DropdownMenu>
        <RowActionsTrigger className="size-9 float-right" />
        <DropdownMenuContent align="end" className="w-32">
          <DropdownMenuItem
            onClick={() => {
              setIsEditDialogOpen(true)
            }}
            {...DialogContent.intent}
          >
            Modifier
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onClick={() => {
              setIsDeleteDialogOpen(true)
            }}
            {...AlertDialogContent.intent}
          >
            Supprimer
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmAlertDialog
        isOpen={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Supprimer cette catégorie ?"
        description="Cette action est irréversible."
        actionLabel="Supprimer"
        onConfirm={() => {
          deleteMutation.mutate()
        }}
      />
      <FormDialog
        isOpen={isEditDialogOpen}
        onOpenChange={setIsEditDialogOpen}
        title="Modifier une catégorie"
        description="Modifier le titre, slug et mots-clés de la catégorie"
        isDescriptionHidden
      >
        <CategoryForm
          type="edit"
          onClose={() => {
            setIsEditDialogOpen(false)
          }}
          category={category}
          onSuccess={() => {
            setIsEditDialogOpen(false)
          }}
        />
      </FormDialog>
    </>
  )
}
