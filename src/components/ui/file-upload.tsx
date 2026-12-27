import React from 'react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { useCreateStore, useSelector } from '@tanstack/react-store'
import {
  COMPLETE_PROGRESS,
  createFileUploadActions,
  DROPZONE_NAME,
  FileUploadContext,
  FileUploadStoreProvider,
  INITIAL_FILE_UPLOAD_STATE,
  LIST_NAME,
  revokePreviewUrl,
  TRIGGER_NAME,
  useFileUploadContext,
  useFileUploadStore,
  type Direction,
  type FileUploadContextValue,
  type FileUploadStore
} from '~/components/ui/file-upload-store'
import { cn } from '~/lib/utils'

function setInputFiles(input: HTMLInputElement, files: File[]) {
  const dataTransfer = new DataTransfer()

  for (const file of files) {
    dataTransfer.items.add(file)
  }

  input.files = dataTransfer.files
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

type FileUploadRootProps = {
  value?: File[]
  defaultValue?: File[]
  onValueChange?: (files: File[]) => void
  onAccept?: (files: File[]) => void
  onFileAccept?: (file: File) => void
  onFileReject?: (file: File, message: string) => void
  onFileValidate?: (file: File) => string | null | undefined
  onUpload?: (
    files: File[],
    options: {
      onProgress: (file: File, progress: number) => void
      onSuccess: (file: File) => void
      onError: (file: File, error: Error) => void
    }
  ) => Promise<void> | void
  accept?: string
  maxFiles?: number
  maxSize?: number
  dir?: Direction
  label?: string
  name?: string
  disabled?: boolean
  invalid?: boolean
  multiple?: boolean
  required?: boolean
} & Omit<React.ComponentPropsWithoutRef<'div'>, 'defaultValue' | 'onChange'>

const INVALID_FEEDBACK_MS = 2000

type FileRules = Pick<
  FileUploadRootProps,
  'maxFiles' | 'maxSize' | 'onFileValidate' | 'onFileReject'
> & {
  acceptTypes: string[] | null
}

const matchIsAcceptedType = (file: File, acceptTypes: string[]) => {
  const fileExtension = `.${file.name.split('.').pop()}`

  return acceptTypes.some((type) => {
    return (
      type === file.type ||
      type === fileExtension ||
      (type.includes('/*') && file.type.startsWith(type.replace('/*', '/')))
    )
  })
}

const rejectInvalidFile = (
  file: File,
  { acceptTypes, maxSize, onFileValidate, onFileReject }: FileRules
) => {
  const validationMessage = onFileValidate?.(file)

  if (validationMessage) {
    onFileReject?.(file, validationMessage)

    return true
  }

  let isRejected = false

  if (acceptTypes && !matchIsAcceptedType(file, acceptTypes)) {
    onFileReject?.(file, 'File type not accepted')
    isRejected = true
  }

  if (maxSize && file.size > maxSize) {
    onFileReject?.(file, 'File too large')
    isRejected = true
  }

  return isRejected
}

type SortFilesParams = {
  files: File[]
  currentCount: number
  rules: FileRules
}

const sortFiles = ({ files, currentCount, rules }: SortFilesParams) => {
  const remainingSlotCount = rules.maxFiles
    ? Math.max(0, rules.maxFiles - currentCount)
    : files.length
  const overflowFiles = files.slice(remainingSlotCount)
  const candidateFiles = files.slice(0, remainingSlotCount)

  for (const file of overflowFiles) {
    rules.onFileReject?.(
      file,
      rules.onFileValidate?.(file) || `Maximum ${rules.maxFiles} files allowed`
    )
  }

  const acceptedFiles = candidateFiles.filter((file) => {
    return !rejectInvalidFile(file, rules)
  })

  return {
    acceptedFiles,
    isInvalid:
      overflowFiles.length > 0 || acceptedFiles.length < candidateFiles.length
  }
}

const buildProgressReporter = (store: FileUploadStore) => {
  let frame = 0

  return (file: File, progress: number) => {
    if (frame) {
      return
    }

    frame = requestAnimationFrame(() => {
      frame = 0
      store.actions.setProgress(
        file,
        Math.min(Math.max(0, progress), COMPLETE_PROGRESS)
      )
    })
  }
}

type UploadFilesParams = {
  store: FileUploadStore
  files: File[]
  onUpload: NonNullable<FileUploadRootProps['onUpload']>
  onProgress: (file: File, progress: number) => void
}

const uploadFiles = async ({
  store,
  files,
  onUpload,
  onProgress
}: UploadFilesParams) => {
  try {
    for (const file of files) {
      store.actions.setProgress(file, 0)
    }

    await onUpload(files, {
      onProgress,
      onSuccess: store.actions.setSuccess,
      onError: (file, error) => {
        store.actions.setError(file, error.message ?? 'Upload failed')
      }
    })
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Upload failed'

    for (const file of files) {
      store.actions.setError(file, errorMessage)
    }
  }
}

const FileUploadRoot = ({
  value,
  defaultValue,
  onValueChange,
  onAccept,
  onFileAccept,
  onFileReject,
  onFileValidate,
  onUpload,
  accept,
  maxFiles,
  maxSize,
  dir = 'ltr',
  label,
  name,
  disabled = false,
  invalid = false,
  multiple = false,
  required = false,
  children,
  className,
  ...rootProps
}: FileUploadRootProps) => {
  const inputId = React.useId()
  const dropzoneId = React.useId()
  const listId = React.useId()
  const labelId = React.useId()

  const urlCache = React.useMemo(() => {
    return new WeakMap<File, string>()
  }, [])
  const inputRef = React.useRef<HTMLInputElement>(null)
  const isControlled = value !== undefined

  const store = useCreateStore(
    INITIAL_FILE_UPLOAD_STATE,
    createFileUploadActions
  )

  const acceptTypes = React.useMemo(() => {
    return (
      accept?.split(',').map((type) => {
        return type.trim()
      }) ?? null
    )
  }, [accept])

  const onProgress = React.useMemo(() => {
    return buildProgressReporter(store)
  }, [store])

  React.useEffect(() => {
    if (isControlled) {
      store.actions.setFiles(value)
    } else if (
      defaultValue &&
      defaultValue.length > 0 &&
      store.get().files.size === 0
    ) {
      store.actions.setFiles(defaultValue)
    }
  }, [value, defaultValue, isControlled, store])

  React.useEffect(() => {
    return () => {
      for (const file of store.get().files.keys()) {
        revokePreviewUrl(urlCache, file)
      }
    }
  }, [store, urlCache])

  const changeFiles = (files: File[]) => {
    store.actions.setFiles(files)
    onValueChange?.(files)
  }

  const removeFile = (removedFile: File) => {
    revokePreviewUrl(urlCache, removedFile)
    changeFiles(
      [...store.get().files.keys()].filter((file) => {
        return file !== removedFile
      })
    )
  }

  const onFilesChange = (originalFiles: File[]) => {
    if (disabled) {
      return
    }

    const currentFiles = [...store.get().files.keys()]
    const { acceptedFiles, isInvalid } = sortFiles({
      files: originalFiles,
      currentCount: currentFiles.length,
      rules: { acceptTypes, maxFiles, maxSize, onFileValidate, onFileReject }
    })

    if (isInvalid) {
      store.actions.setHasRejectedFile(true)
      setTimeout(() => {
        store.actions.setHasRejectedFile(false)
      }, INVALID_FEEDBACK_MS)
    }

    if (acceptedFiles.length === 0) {
      return
    }

    changeFiles([...currentFiles, ...acceptedFiles])
    onAccept?.(acceptedFiles)

    for (const file of acceptedFiles) {
      onFileAccept?.(file)
    }

    if (onUpload) {
      requestAnimationFrame(() => {
        void uploadFiles({ store, files: acceptedFiles, onUpload, onProgress })
      })
    }
  }

  const onInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onFilesChange([...(event.target.files ?? [])])
    event.target.value = ''
  }

  const contextValue: FileUploadContextValue = {
    dropzoneId,
    inputId,
    listId,
    labelId,
    dir,
    disabled,
    invalid,
    inputRef,
    urlCache,
    removeFile
  }

  return (
    <FileUploadStoreProvider value={store}>
      <FileUploadContext value={contextValue}>
        <div
          data-disabled={disabled ? '' : undefined}
          data-slot="file-upload"
          dir={dir}
          {...rootProps}
          className={cn('relative flex flex-col gap-2', className)}
        >
          {children}
          {/* oxlint-disable-next-line react/forbid-elements -- the native file picker the dropzone and the trigger open, the shadcn `Input` is a text field */}
          <input
            type="file"
            id={inputId}
            aria-labelledby={labelId}
            aria-describedby={dropzoneId}
            aria-invalid={invalid}
            ref={inputRef}
            tabIndex={-1}
            accept={accept}
            name={name}
            className="sr-only"
            disabled={disabled}
            multiple={multiple}
            required={required}
            onChange={onInputChange}
          />
          <span id={labelId} className="sr-only">
            {label ?? 'File upload'}
          </span>
        </div>
      </FileUploadContext>
    </FileUploadStoreProvider>
  )
}

type FileUploadDropzoneProps = React.ComponentPropsWithoutRef<'div'>

const FileUploadDropzone = ({
  className,
  onClick: onClickProp,
  onDragOver: onDragOverProp,
  onDragEnter: onDragEnterProp,
  onDragLeave: onDragLeaveProp,
  onDrop: onDropProp,
  onPaste: onPasteProp,
  ...dropzoneProps
}: FileUploadDropzoneProps) => {
  const context = useFileUploadContext(DROPZONE_NAME)
  const store = useFileUploadStore()
  const isDraggedOver = useSelector(store, (state) => {
    return state.isDraggedOver
  })
  const hasRejectedFile = useSelector(store, (state) => {
    return state.hasRejectedFile
  })
  const isInvalid = context.invalid || hasRejectedFile

  const onClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      onClickProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      const { target } = event

      const isFromTrigger =
        target instanceof HTMLElement &&
        target.closest('[data-slot="file-upload-trigger"]')

      if (!isFromTrigger) {
        context.inputRef.current?.click()
      }
    },
    [context.inputRef, onClickProp]
  )

  const onDragOver = React.useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      onDragOverProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      event.preventDefault()
      store.actions.setIsDraggedOver(true)
    },
    [store, onDragOverProp]
  )

  const onDragEnter = React.useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      onDragEnterProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      event.preventDefault()
      store.actions.setIsDraggedOver(true)
    },
    [store, onDragEnterProp]
  )

  const onDragLeave = React.useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      onDragLeaveProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      const { relatedTarget } = event

      if (
        relatedTarget &&
        relatedTarget instanceof Node &&
        event.currentTarget.contains(relatedTarget)
      ) {
        return
      }

      event.preventDefault()
      store.actions.setIsDraggedOver(false)
    },
    [store, onDragLeaveProp]
  )

  const onDrop = React.useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      onDropProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      event.preventDefault()
      store.actions.setIsDraggedOver(false)

      const files = [...event.dataTransfer.files]
      const inputElement = context.inputRef.current

      if (!inputElement) {
        return
      }

      setInputFiles(inputElement, files)
    },
    [store, context.inputRef, onDropProp]
  )

  const onPaste = React.useCallback(
    (event: React.ClipboardEvent<HTMLDivElement>) => {
      onPasteProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      event.preventDefault()
      store.actions.setIsDraggedOver(false)

      const items = event.clipboardData?.items

      if (!items) {
        return
      }

      const files: File[] = []

      for (const item of items) {
        const file = item.kind === 'file' ? item.getAsFile() : null

        if (file) {
          files.push(file)
        }
      }

      if (files.length === 0) {
        return
      }

      const inputElement = context.inputRef.current

      if (!inputElement) {
        return
      }

      setInputFiles(inputElement, files)
    },
    [store, context.inputRef, onPasteProp]
  )

  return (
    <div
      role="presentation"
      id={context.dropzoneId}
      data-disabled={context.disabled ? '' : undefined}
      data-dragging={isDraggedOver ? '' : undefined}
      data-invalid={isInvalid ? '' : undefined}
      data-slot="file-upload-dropzone"
      dir={context.dir}
      {...dropzoneProps}
      className={cn(
        'relative flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-6 transition-colors select-none hover:bg-accent/30 data-dragging:border-primary/30 data-dragging:bg-accent/30 data-invalid:border-destructive data-invalid:ring-destructive/20 data-disabled:pointer-events-none',
        className
      )}
      onClick={onClick}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onPaste={onPaste}
    />
  )
}

type FileUploadTriggerProps = useRender.ComponentProps<'button'>

const FileUploadTrigger = ({
  render,
  onClick: onClickProp,
  ...triggerProps
}: FileUploadTriggerProps) => {
  const context = useFileUploadContext(TRIGGER_NAME)

  const onClick = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      onClickProp?.(event)

      if (event.defaultPrevented) {
        return
      }

      context.inputRef.current?.click()
    },
    [context.inputRef, onClickProp]
  )

  return useRender({
    defaultTagName: 'button',
    render,
    props: mergeProps<'button'>(
      { type: 'button', 'aria-controls': context.inputId },
      triggerProps,
      { disabled: context.disabled, onClick }
    ),
    state: {
      slot: 'file-upload-trigger',
      disabled: context.disabled
    }
  })
}

type FileUploadListProps = {
  orientation?: 'horizontal' | 'vertical'
  forceMount?: boolean
} & React.ComponentPropsWithoutRef<'div'>

const FileUploadList = ({
  className,
  orientation = 'vertical',
  forceMount,
  ...listProps
}: FileUploadListProps) => {
  const context = useFileUploadContext(LIST_NAME)
  const fileCount = useSelector(useFileUploadStore(), (state) => {
    return state.files.size
  })
  const shouldRender = forceMount || fileCount > 0

  if (!shouldRender) {
    return null
  }

  return (
    <div
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a `ul` brings list margins and padding, the file list renders as a plain flex box
      role="list"
      id={context.listId}
      // oxlint-disable-next-line jsx-a11y/role-supports-aria-props -- DiceUI exposes the list orientation to assistive tech
      aria-orientation={orientation}
      data-orientation={orientation}
      data-slot="file-upload-list"
      data-state={shouldRender ? 'active' : 'inactive'}
      dir={context.dir}
      {...listProps}
      className={cn(
        'flex flex-col gap-2 data-[state=active]:animate-in data-[state=active]:fade-in-0 data-[state=active]:slide-in-from-top-2 data-[state=inactive]:animate-out data-[state=inactive]:fade-out-0 data-[state=inactive]:slide-out-to-top-2',
        orientation === 'horizontal' && 'flex-row overflow-x-auto p-1.5',
        className
      )}
    />
  )
}

export {
  FileUploadRoot as FileUpload,
  FileUploadDropzone,
  FileUploadList,
  FileUploadTrigger
}
