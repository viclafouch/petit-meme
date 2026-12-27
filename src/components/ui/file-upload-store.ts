import React from 'react'
import { createStoreContext, type Store } from '@tanstack/react-store'

const DROPZONE_NAME = 'FileUploadDropzone'
const TRIGGER_NAME = 'FileUploadTrigger'
const LIST_NAME = 'FileUploadList'
const ITEM_NAME = 'FileUploadItem'
const ITEM_PREVIEW_NAME = 'FileUploadItemPreview'
const ITEM_METADATA_NAME = 'FileUploadItemMetadata'
const ITEM_DELETE_NAME = 'FileUploadItemDelete'

type Direction = 'ltr' | 'rtl'

type FileState = {
  file: File
  progress: number
  error?: string
  status: 'idle' | 'uploading' | 'error' | 'success'
}

type FileUploadState = {
  files: ReadonlyMap<File, FileState>
  isDraggedOver: boolean
  hasRejectedFile: boolean
}

const INITIAL_FILE_UPLOAD_STATE: FileUploadState = {
  files: new Map(),
  isDraggedOver: false,
  hasRejectedFile: false
}

const COMPLETE_PROGRESS = 100

const createFileUploadActions = ({
  setState
}: Pick<Store<FileUploadState>, 'setState'>) => {
  const updateFile = (file: File, changes: Partial<FileState>) => {
    setState((prev) => {
      const fileState = prev.files.get(file)

      if (!fileState) {
        return prev
      }

      return {
        ...prev,
        files: new Map(prev.files).set(file, { ...fileState, ...changes })
      }
    })
  }

  return {
    setFiles: (files: readonly File[]) => {
      setState((prev) => {
        return {
          ...prev,
          files: new Map(
            files.map((file) => {
              return [
                file,
                prev.files.get(file) ?? { file, progress: 0, status: 'idle' }
              ]
            })
          )
        }
      })
    },
    setProgress: (file: File, progress: number) => {
      updateFile(file, { progress, status: 'uploading' })
    },
    setSuccess: (file: File) => {
      updateFile(file, { progress: COMPLETE_PROGRESS, status: 'success' })
    },
    setError: (file: File, error: string) => {
      updateFile(file, { error, status: 'error' })
    },
    setIsDraggedOver: (isDraggedOver: boolean) => {
      setState((prev) => {
        return { ...prev, isDraggedOver }
      })
    },
    setHasRejectedFile: (hasRejectedFile: boolean) => {
      setState((prev) => {
        return { ...prev, hasRejectedFile }
      })
    }
  }
}

type FileUploadStore = Store<
  FileUploadState,
  ReturnType<typeof createFileUploadActions>
>

const {
  StoreProvider: FileUploadStoreProvider,
  useStoreContext: useFileUploadStore
} = createStoreContext<FileUploadStore>()

function revokePreviewUrl(urlCache: WeakMap<File, string>, file: File) {
  const url = urlCache.get(file)

  if (url) {
    URL.revokeObjectURL(url)
    urlCache.delete(file)
  }
}

type FileUploadContextValue = {
  inputId: string
  dropzoneId: string
  listId: string
  labelId: string
  disabled: boolean
  invalid: boolean
  dir: Direction
  inputRef: React.RefObject<HTMLInputElement | null>
  urlCache: WeakMap<File, string>
  removeFile: (file: File) => void
}

const FileUploadContext = React.createContext<FileUploadContextValue | null>(
  null
)

function useFileUploadContext(consumerName: string) {
  const context = React.useContext(FileUploadContext)

  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`FileUpload\``)
  }

  return context
}

type FileUploadItemContextValue = {
  id: string
  fileState: FileState | undefined
  nameId: string
  sizeId: string
  statusId: string
  messageId: string
}

const FileUploadItemContext =
  React.createContext<FileUploadItemContextValue | null>(null)

function useFileUploadItemContext(consumerName: string) {
  const context = React.useContext(FileUploadItemContext)

  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ITEM_NAME}\``)
  }

  return context
}

export {
  COMPLETE_PROGRESS,
  createFileUploadActions,
  DROPZONE_NAME,
  FileUploadContext,
  FileUploadItemContext,
  FileUploadStoreProvider,
  INITIAL_FILE_UPLOAD_STATE,
  ITEM_DELETE_NAME,
  ITEM_METADATA_NAME,
  ITEM_NAME,
  ITEM_PREVIEW_NAME,
  LIST_NAME,
  revokePreviewUrl,
  TRIGGER_NAME,
  useFileUploadContext,
  useFileUploadItemContext,
  useFileUploadStore,
  type Direction,
  type FileUploadContextValue,
  type FileUploadItemContextValue,
  type FileUploadStore
}
