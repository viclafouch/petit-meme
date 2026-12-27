import { param } from '@prisma/orm-postgres/runtime'

export const toTimestampParam = (date: Date) => {
  return param(date, { codecId: 'pg/timestamp-date@1' })
}
