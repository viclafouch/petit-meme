import React from 'react'
import {
  FileArchiveIcon,
  FileHeadphoneIcon,
  FileCodeIcon,
  FileCogIcon,
  FileIcon,
  FileTextIcon,
  FilePlayIcon
} from 'lucide-react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { useSelector } from '@tanstack/react-store'
import {
  FileUploadItemContext,
  type FileUploadItemContextValue,
  ITEM_DELETE_NAME,
  ITEM_METADATA_NAME,
  ITEM_NAME,
  ITEM_PREVIEW_NAME,
  useFileUploadContext,
  useFileUploadItemContext,
  useFileUploadStore
} from '~/components/ui/file-upload-store'
import { cn } from '~/lib/utils'

type FileUploadItemProps = {
  value: File
} & React.ComponentPropsWithoutRef<'div'>

type ItemFileState = NonNullable<FileUploadItemContextValue['fileState']>

const toStatusText = (fileState: ItemFileState) => {
  if (fileState.error) {
    return `Error: ${fileState.error}`
  }

  if (fileState.status === 'uploading') {
    return `Uploading: ${fileState.progress}% complete`
  }

  return fileState.status === 'success' ? 'Upload complete' : 'Ready to upload'
}

const FileUploadItem = ({
  value,
  className,
  children,
  ...itemProps
}: FileUploadItemProps) => {
  const id = React.useId()
  const statusId = `${id}-status`
  const nameId = `${id}-name`
  const sizeId = `${id}-size`
  const messageId = `${id}-message`

  const context = useFileUploadContext(ITEM_NAME)
  const store = useFileUploadStore()
  const fileState = useSelector(store, (state) => {
    return state.files.get(value)
  })
  const fileCount = useSelector(store, (state) => {
    return state.files.size
  })
  const fileIndex = useSelector(store, (state) => {
    const files = [...state.files.keys()]

    return files.indexOf(value) + 1
  })

  const itemContext = React.useMemo(() => {
    return {
      id,
      fileState,
      nameId,
      sizeId,
      statusId,
      messageId
    }
  }, [id, fileState, statusId, nameId, sizeId, messageId])

  if (!fileState) {
    return null
  }

  const statusText = toStatusText(fileState)

  return (
    <FileUploadItemContext value={itemContext}>
      <div
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an `li` needs a `ul` parent, the list renders as a plain flex box
        role="listitem"
        id={id}
        aria-setsize={fileCount}
        aria-posinset={fileIndex}
        aria-describedby={`${nameId} ${sizeId} ${statusId} ${
          fileState.error ? messageId : ''
        }`}
        aria-labelledby={nameId}
        data-slot="file-upload-item"
        dir={context.dir}
        {...itemProps}
        className={cn(
          'relative flex items-center gap-2.5 rounded-md border p-3',
          className
        )}
      >
        {children}
        <span id={statusId} className="sr-only">
          {statusText}
        </span>
      </div>
    </FileUploadItemContext>
  )
}

const BYTES_PER_KILOBYTE = 1024

const FILE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB']

function formatBytes(bytes: number) {
  if (bytes === 0) {
    return '0 B'
  }

  const exponent = Math.floor(Math.log(bytes) / Math.log(BYTES_PER_KILOBYTE))
  const amount = bytes / BYTES_PER_KILOBYTE ** exponent

  return `${amount.toFixed(exponent ? 1 : 0)} ${FILE_SIZE_UNITS[exponent]}`
}

function readPreviewUrl(urlCache: WeakMap<File, string>, file: File) {
  const cachedUrl = urlCache.get(file)

  if (cachedUrl) {
    return cachedUrl
  }

  const url = URL.createObjectURL(file)
  urlCache.set(file, url)

  return url
}

function getFileIcon(file: File) {
  const { type } = file
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (type.startsWith('video/')) {
    return <FilePlayIcon />
  }

  if (type.startsWith('audio/')) {
    return <FileHeadphoneIcon />
  }

  if (
    type.startsWith('text/') ||
    ['txt', 'md', 'rtf', 'pdf'].includes(extension)
  ) {
    return <FileTextIcon />
  }

  if (
    [
      'html',
      'css',
      'js',
      'jsx',
      'ts',
      'tsx',
      'json',
      'xml',
      'php',
      'py',
      'rb',
      'java',
      'c',
      'cpp',
      'cs'
    ].includes(extension)
  ) {
    return <FileCodeIcon />
  }

  if (['zip', 'rar', '7z', 'tar', 'gz', 'bz2'].includes(extension)) {
    return <FileArchiveIcon />
  }

  if (
    ['exe', 'msi', 'app', 'apk', 'deb', 'rpm'].includes(extension) ||
    type.startsWith('application/')
  ) {
    return <FileCogIcon />
  }

  return <FileIcon />
}

type FileUploadItemPreviewProps = {
  render?: (file: File) => React.ReactNode
} & React.ComponentPropsWithoutRef<'div'>

const FileUploadItemPreview = ({
  render,
  children,
  className,
  ...previewProps
}: FileUploadItemPreviewProps) => {
  const itemContext = useFileUploadItemContext(ITEM_PREVIEW_NAME)
  const context = useFileUploadContext(ITEM_PREVIEW_NAME)

  if (!itemContext.fileState) {
    return null
  }

  const { file } = itemContext.fileState

  const renderPreview = () => {
    if (render) {
      return render(file)
    }

    if (file.type.startsWith('image/')) {
      return (
        <img
          src={readPreviewUrl(context.urlCache, file)}
          alt={file.name}
          className="size-full object-cover"
        />
      )
    }

    return getFileIcon(file)
  }

  return (
    <div
      aria-labelledby={itemContext.nameId}
      data-slot="file-upload-preview"
      {...previewProps}
      className={cn(
        'relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded border bg-accent/50 [&>svg]:size-10',
        className
      )}
    >
      {renderPreview()}
      {children}
    </div>
  )
}

type FileUploadItemMetadataProps = {
  size?: 'default' | 'sm'
} & React.ComponentPropsWithoutRef<'div'>

const FileUploadItemMetadata = ({
  size = 'default',
  children,
  className,
  ...metadataProps
}: FileUploadItemMetadataProps) => {
  const context = useFileUploadContext(ITEM_METADATA_NAME)
  const itemContext = useFileUploadItemContext(ITEM_METADATA_NAME)

  if (!itemContext.fileState) {
    return null
  }

  return (
    <div
      data-slot="file-upload-metadata"
      dir={context.dir}
      {...metadataProps}
      className={cn('flex min-w-0 flex-1 flex-col', className)}
    >
      {children ?? (
        <>
          <span
            id={itemContext.nameId}
            className={cn(
              'truncate text-sm font-medium',
              size === 'sm' && 'text-label leading-snug font-normal'
            )}
          >
            {itemContext.fileState.file.name}
          </span>
          <span
            id={itemContext.sizeId}
            className={cn(
              'truncate text-xs text-muted-foreground',
              size === 'sm' && 'text-caption leading-snug'
            )}
          >
            {formatBytes(itemContext.fileState.file.size)}
          </span>
          {itemContext.fileState.error ? (
            <span
              id={itemContext.messageId}
              className="text-xs text-destructive"
            >
              {itemContext.fileState.error}
            </span>
          ) : null}
        </>
      )}
    </div>
  )
}

type FileUploadItemDeleteProps = useRender.ComponentProps<'button'>

const FileUploadItemDelete = ({
  render,
  onClick: onClickProp,
  ...deleteProps
}: FileUploadItemDeleteProps) => {
  const context = useFileUploadContext(ITEM_DELETE_NAME)
  const itemContext = useFileUploadItemContext(ITEM_DELETE_NAME)

  const onClick = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      onClickProp?.(event)

      if (!itemContext.fileState || event.defaultPrevented) {
        return
      }

      context.removeFile(itemContext.fileState.file)
    },
    [context, itemContext.fileState, onClickProp]
  )

  return useRender({
    enabled: Boolean(itemContext.fileState),
    defaultTagName: 'button',
    render,
    props: mergeProps<'button'>(
      {
        type: 'button',
        'aria-controls': itemContext.id,
        'aria-describedby': itemContext.nameId
      },
      deleteProps,
      { onClick }
    ),
    state: {
      slot: 'file-upload-item-delete'
    }
  })
}

export {
  FileUploadItem,
  FileUploadItemDelete,
  FileUploadItemMetadata,
  FileUploadItemPreview
}
