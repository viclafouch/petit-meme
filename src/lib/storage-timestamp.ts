export const writeStorageTimestamp = (storage: Storage, key: string) => {
  storage.setItem(key, String(Date.now()))
}

export const readStorageTimestamp = (storage: Storage, key: string) => {
  const value = storage.getItem(key)

  return value === null ? null : Number(value)
}
