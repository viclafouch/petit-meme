import { MemeFillStatus } from '~/db/enums'

export const matchIsFillInFlight = (status: MemeFillStatus) => {
  return status === MemeFillStatus.WAITING || status === MemeFillStatus.RUNNING
}
