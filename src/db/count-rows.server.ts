import type { AggregateSelector } from '@prisma/orm-postgres/orm-client'

type SelectTotal = (aggregate: { count: () => AggregateSelector<number> }) => {
  total: AggregateSelector<number>
}

type Countable<Rows> = Rows & {
  aggregate: (
    this: Rows,
    selectTotal: SelectTotal
  ) => Promise<{
    total: number
  }>
}

export const countRows = async <Rows>(rows: Countable<Rows>) => {
  const { total } = await rows.aggregate((aggregate) => {
    return { total: aggregate.count() }
  })

  return total
}
