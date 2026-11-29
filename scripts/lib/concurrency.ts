export const countResults = <TResult extends string>(results: TResult[]) => {
  const counts: Partial<Record<TResult, number>> = {}

  for (const result of results) {
    counts[result] = (counts[result] ?? 0) + 1
  }

  return counts
}
