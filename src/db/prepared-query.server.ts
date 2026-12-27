export const prepareOnFirstRun = <Query>(prepare: () => Promise<Query>) => {
  let preparing: Promise<Query> | null = null

  return async () => {
    preparing ??= prepare()

    try {
      return await preparing
    } catch (error) {
      preparing = null
      throw error
    }
  }
}
