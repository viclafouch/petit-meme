import React from 'react'

const ROOT_NAME = 'FileUpload'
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

type StoreState = {
  files: Map<File, FileState>
  dragOver: boolean
  invalid: boolean
}

type StoreAction =
  | { type: 'ADD_FILES'; files: File[] }
  | { type: 'SET_FILES'; files: File[] }
  | { type: 'SET_PROGRESS'; file: File; progress: number }
  | { type: 'SET_SUCCESS'; file: File }
  | { type: 'SET_ERROR'; file: File; error: string }
  | { type: 'REMOVE_FILE'; file: File }
  | { type: 'SET_DRAG_OVER'; dragOver: boolean }
  | { type: 'SET_INVALID'; invalid: boolean }

type CreateStoreParams = {
  listeners: Set<() => void>
  files: Map<File, FileState>
  urlCache: WeakMap<File, string>
  invalid: boolean
  onValueChange?: (files: File[]) => void
}

function createStore({
  listeners,
  files,
  urlCache,
  invalid,
  onValueChange
}: CreateStoreParams) {
  let state: StoreState = {
    files,
    dragOver: false,
    invalid
  }

  function reducer(current: StoreState, action: StoreAction): StoreState {
    switch (action.type) {
      case 'ADD_FILES': {
        for (const file of action.files) {
          files.set(file, {
            file,
            progress: 0,
            status: 'idle'
          })
        }

        if (onValueChange) {
          const fileList = [...files.values()].map((fileState) => {
            return fileState.file
          })
          onValueChange(fileList)
        }

        return { ...current, files }
      }

      case 'SET_FILES': {
        const newFileSet = new Set(action.files)

        for (const existingFile of files.keys()) {
          if (!newFileSet.has(existingFile)) {
            files.delete(existingFile)
          }
        }

        for (const file of action.files) {
          const existingState = files.get(file)

          if (!existingState) {
            files.set(file, {
              file,
              progress: 0,
              status: 'idle'
            })
          }
        }

        return { ...current, files }
      }

      case 'SET_PROGRESS': {
        const fileState = files.get(action.file)

        if (fileState) {
          files.set(action.file, {
            ...fileState,
            progress: action.progress,
            status: 'uploading'
          })
        }

        return { ...current, files }
      }

      case 'SET_SUCCESS': {
        const fileState = files.get(action.file)

        if (fileState) {
          files.set(action.file, {
            ...fileState,
            progress: 100,
            status: 'success'
          })
        }

        return { ...current, files }
      }

      case 'SET_ERROR': {
        const fileState = files.get(action.file)

        if (fileState) {
          files.set(action.file, {
            ...fileState,
            error: action.error,
            status: 'error'
          })
        }

        return { ...current, files }
      }

      case 'REMOVE_FILE': {
        if (urlCache) {
          const cachedUrl = urlCache.get(action.file)

          if (cachedUrl) {
            URL.revokeObjectURL(cachedUrl)
            urlCache.delete(action.file)
          }
        }

        files.delete(action.file)

        if (onValueChange) {
          const fileList = [...files.values()].map((fileState) => {
            return fileState.file
          })
          onValueChange(fileList)
        }

        return { ...current, files }
      }

      case 'SET_DRAG_OVER': {
        return { ...current, dragOver: action.dragOver }
      }

      case 'SET_INVALID': {
        return { ...current, invalid: action.invalid }
      }

      default:
        return current
    }
  }

  function getState() {
    return state
  }

  function dispatch(action: StoreAction) {
    state = reducer(state, action)

    for (const listener of listeners) {
      listener()
    }
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)

    return () => {
      return listeners.delete(listener)
    }
  }

  return { getState, dispatch, subscribe }
}

const StoreContext = React.createContext<ReturnType<typeof createStore> | null>(
  null
)

function useStoreContext(consumerName: string) {
  const context = React.useContext(StoreContext)

  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
  }

  return context
}

function useStore<TValue>(selector: (state: StoreState) => TValue): TValue {
  const store = useStoreContext(ROOT_NAME)

  const lastValueRef = React.useRef<{
    value: TValue
    state: StoreState
  } | null>(null)

  const getSnapshot = React.useCallback(() => {
    const state = store.getState()
    const prevValue = lastValueRef.current

    if (prevValue && prevValue.state === state) {
      return prevValue.value
    }

    const nextValue = selector(state)
    lastValueRef.current = { value: nextValue, state }

    return nextValue
  }, [store, selector, lastValueRef])

  return React.useSyncExternalStore(store.subscribe, getSnapshot, getSnapshot)
}

type FileUploadContextValue = {
  inputId: string
  dropzoneId: string
  listId: string
  labelId: string
  disabled: boolean
  dir: Direction
  inputRef: React.RefObject<HTMLInputElement | null>
  urlCache: WeakMap<File, string>
}

const FileUploadContext = React.createContext<FileUploadContextValue | null>(
  null
)

function useFileUploadContext(consumerName: string) {
  const context = React.useContext(FileUploadContext)

  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``)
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
  createStore,
  DROPZONE_NAME,
  FileUploadContext,
  FileUploadItemContext,
  ITEM_DELETE_NAME,
  ITEM_METADATA_NAME,
  ITEM_NAME,
  ITEM_PREVIEW_NAME,
  LIST_NAME,
  StoreContext,
  TRIGGER_NAME,
  useFileUploadContext,
  useFileUploadItemContext,
  useStore,
  useStoreContext,
  type Direction,
  type FileState,
  type FileUploadItemContextValue,
  type FileUploadContextValue
}
